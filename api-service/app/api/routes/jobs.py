from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, Query, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, owned_job
from app.core.config import get_settings
from app.core.security import create_token, decode_token
from app.models import Candidate, CandidateStatus, Evaluation, Job, JobStatus, Shortlist
from app.schemas import (
    JobDetail,
    JobListItem,
    JobOut,
    JobUpdate,
    PipelineCounts,
)
from app.services import storage
from app.services.ai_client import DocumentRejected, get_ai_client
from app.services.selection import recommendation_for, scored_candidates

router = APIRouter(prefix="/jobs", tags=["jobs"])


def _counts(db: Session, job_id: int) -> PipelineCounts:
    rows = db.execute(
        select(Candidate.status, func.count())
        .where(Candidate.job_id == job_id)
        .group_by(Candidate.status)
    ).all()
    counts = PipelineCounts()
    for status_value, count in rows:
        setattr(counts, status_value.value, count)
    counts.total = sum(count for _, count in rows)
    return counts


def _above_threshold(db: Session, job: Job) -> int:
    return sum(1 for item in scored_candidates(db, job.id) if item.score >= job.shortlist_threshold)


def _detail(db: Session, job: Job) -> JobDetail:
    shortlist_count = db.scalar(
        select(func.count()).select_from(Shortlist).where(Shortlist.job_id == job.id)
    )
    return JobDetail(
        **JobOut.model_validate(job).model_dump(),
        description_text=job.description_text,
        counts=_counts(db, job.id),
        above_threshold_count=_above_threshold(db, job),
        shortlist_count=shortlist_count or 0,
    )


@router.get("", response_model=list[JobListItem])
def list_jobs(user: CurrentUser, db: DbSession) -> list[JobListItem]:
    jobs = db.scalars(
        select(Job).where(Job.user_id == user.id).order_by(Job.created_at.desc())
    ).all()

    items: list[JobListItem] = []
    for job in jobs:
        counts = _counts(db, job.id)
        shortlist_count = db.scalar(
            select(func.count()).select_from(Shortlist).where(Shortlist.job_id == job.id)
        )
        items.append(
            JobListItem(
                **JobOut.model_validate(job).model_dump(),
                candidate_count=counts.total,
                completed_count=counts.completed,
                above_threshold_count=_above_threshold(db, job),
                shortlist_count=shortlist_count or 0,
            )
        )
    return items


@router.post("", response_model=JobDetail, status_code=201)
def create_job(
    user: CurrentUser,
    db: DbSession,
    title: str = Form(...),
    description_text: str | None = Form(default=None),
    department: str | None = Form(default=None),
    location: str | None = Form(default=None),
    employment_type: str | None = Form(default=None),
    shortlist_threshold: float | None = Form(default=None),
    jd_pdf: UploadFile | None = File(default=None),
) -> JobDetail:
    settings = get_settings()

    if description_text and description_text.strip() and jd_pdf is not None:
        raise HTTPException(
            status_code=400,
            detail="Provide a job description as text or as a PDF, not both.",
        )

    parts: list[str] = []
    if description_text and description_text.strip():
        parts.append(description_text.strip())

    jd_filename = None
    jd_content: bytes | None = None
    if jd_pdf is not None:
        jd_content = jd_pdf.file.read()
        try:
            storage.validate_pdf(jd_pdf.filename or "job-description.pdf", jd_content)
            extracted = get_ai_client().extract_text(jd_content)
        except storage.InvalidUpload as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except DocumentRejected as exc:
            raise HTTPException(status_code=422, detail=exc.reason) from exc
        text = str(extracted.get("text", "")).strip()
        if text:
            parts.append(text)
            jd_filename = jd_pdf.filename

    if not parts:
        raise HTTPException(
            status_code=400, detail="Provide a job description as text or as a PDF."
        )

    job = Job(
        user_id=user.id,
        title=title.strip(),
        department=department,
        location=location,
        employment_type=employment_type,
        description_text="\n\n".join(parts),
        jd_filename=jd_filename,
        status=JobStatus.active,
        shortlist_threshold=(
            shortlist_threshold
            if shortlist_threshold is not None
            else settings.shortlist_threshold
        ),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    if jd_filename is not None and jd_content is not None:
        job.jd_stored_path = storage.save(jd_content, job.id, storage.content_hash(jd_content))
        db.commit()
        db.refresh(job)

    return _detail(db, job)


@router.get("/{job_id}", response_model=JobDetail)
def get_job(job_id: int, user: CurrentUser, db: DbSession) -> JobDetail:
    return _detail(db, owned_job(job_id, db, user))


@router.patch("/{job_id}", response_model=JobDetail)
def update_job(job_id: int, payload: JobUpdate, user: CurrentUser, db: DbSession) -> JobDetail:
    job = owned_job(job_id, db, user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(job, field, value)
    db.commit()
    db.refresh(job)
    return _detail(db, job)


@router.put("/{job_id}/jd", response_model=JobDetail)
def update_job_description(
    job_id: int,
    user: CurrentUser,
    db: DbSession,
    description_text: str | None = Form(default=None),
    jd_pdf: UploadFile | None = File(default=None),
) -> JobDetail:
    """Replaces the job description, but only in whatever form it was originally
    captured: a PDF-based job can only be updated by uploading a new PDF, and a
    text-based job can only be updated by editing the text. Switching between the
    two isn't supported here — that's a new job."""
    job = owned_job(job_id, db, user)

    if job.jd_filename is not None:
        if jd_pdf is None:
            raise HTTPException(
                status_code=400,
                detail="This job's description is a PDF — upload a new PDF to replace it.",
            )
        if description_text is not None and description_text.strip():
            raise HTTPException(
                status_code=400,
                detail="This job's description is a PDF; it can't be edited as text here.",
            )

        content = jd_pdf.file.read()
        try:
            storage.validate_pdf(jd_pdf.filename or "job-description.pdf", content)
            extracted = get_ai_client().extract_text(content)
        except storage.InvalidUpload as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except DocumentRejected as exc:
            raise HTTPException(status_code=422, detail=exc.reason) from exc
        text = str(extracted.get("text", "")).strip()
        if not text:
            raise HTTPException(status_code=422, detail="Could not extract text from this PDF.")

        old_path = job.jd_stored_path
        job.jd_stored_path = storage.save(content, job.id, storage.content_hash(content))
        job.jd_filename = jd_pdf.filename
        job.description_text = text
        if old_path and old_path != job.jd_stored_path:
            storage.delete(old_path)
    else:
        if jd_pdf is not None:
            raise HTTPException(
                status_code=400,
                detail="This job's description is text; it can't be replaced with a PDF here.",
            )
        if description_text is None or not description_text.strip():
            raise HTTPException(status_code=400, detail="The description can't be empty.")
        job.description_text = description_text.strip()

    db.commit()
    db.refresh(job)
    return _detail(db, job)


@router.get("/{job_id}/jd-token")
def jd_file_token(job_id: int, user: CurrentUser, db: DbSession) -> dict[str, str | int]:
    """A browser cannot attach an Authorization header to an <iframe> src, so the
    preview needs a short-lived token scoped to this one job."""
    owned_job(job_id, db, user)
    return {"token": create_token(user.id, purpose="file", job_id=job_id), "job_id": job_id}


@router.get("/{job_id}/jd-file")
def jd_file(job_id: int, db: DbSession, token: str = Query(...)) -> Response:
    payload = decode_token(token, expected_purpose="file")
    if payload is None or payload.get("job_id") != job_id:
        raise HTTPException(status_code=403, detail="Invalid or expired preview token")

    job = db.get(Job, job_id)
    if job is None or job.user_id != int(payload["sub"]):
        raise HTTPException(status_code=404, detail="Job not found")
    if not job.jd_stored_path:
        raise HTTPException(status_code=404, detail="This job has no stored PDF")

    try:
        content = storage.read(job.jd_stored_path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Stored file is missing") from None

    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{job.jd_filename or "job-description.pdf"}"',
            "Cache-Control": "private, max-age=300",
        },
    )


@router.post("/{job_id}/retag", response_model=JobDetail)
def retag_candidates(job_id: int, user: CurrentUser, db: DbSession) -> JobDetail:
    """Re-bucket every completed candidate's recommendation against the job's
    current threshold. No rescoring — overall_score is untouched, so this is
    instant and free, unlike /reevaluate which re-runs the whole pipeline."""
    job = owned_job(job_id, db, user)
    for item in scored_candidates(db, job.id):
        item.evaluation.recommendation = recommendation_for(item.score, job.shortlist_threshold)
    db.commit()
    return _detail(db, job)


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: int, user: CurrentUser, db: DbSession) -> None:
    job = owned_job(job_id, db, user)
    for candidate in job.candidates:
        storage.delete(candidate.stored_path)
    if job.jd_stored_path:
        storage.delete(job.jd_stored_path)
    db.delete(job)
    db.commit()
