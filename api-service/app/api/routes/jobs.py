from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, owned_job
from app.core.config import get_settings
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

    parts: list[str] = []
    if description_text and description_text.strip():
        parts.append(description_text.strip())

    jd_filename = None
    if jd_pdf is not None:
        content = jd_pdf.file.read()
        try:
            storage.validate_pdf(jd_pdf.filename or "job-description.pdf", content)
            extracted = get_ai_client().extract_text(content)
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
    db.delete(job)
    db.commit()
