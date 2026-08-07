from __future__ import annotations

import logging

from fastapi import APIRouter, File, HTTPException, Query, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession, owned_candidate, owned_job
from app.core.queue import RESUME_QUEUE, get_queue
from app.core.security import create_token, decode_token
from app.models import Candidate, CandidateStatus, Evaluation
from app.schemas import (
    CandidateDetail,
    CandidateListItem,
    CandidateOut,
    EvaluationOut,
    UploadRejection,
    UploadResult,
)
from app.services import storage
from app.services.selection import scored_candidates

logger = logging.getLogger(__name__)

router = APIRouter(tags=["candidates"])


def _enqueue(candidate_id: int) -> None:
    get_queue(RESUME_QUEUE).enqueue("app.worker.tasks.process_candidate", candidate_id)


@router.post("/jobs/{job_id}/resumes", response_model=UploadResult, status_code=202)
def upload_resumes(
    job_id: int,
    user: CurrentUser,
    db: DbSession,
    files: list[UploadFile] = File(...),
) -> UploadResult:
    job = owned_job(job_id, db, user)

    accepted: list[Candidate] = []
    rejected: list[UploadRejection] = []

    for upload in files:
        filename = upload.filename or "resume.pdf"
        content = upload.file.read()

        try:
            storage.validate_pdf(filename, content)
        except storage.InvalidUpload as exc:
            rejected.append(UploadRejection(filename=filename, reason=str(exc)))
            continue

        digest = storage.content_hash(content)
        duplicate = db.scalar(
            select(Candidate).where(
                Candidate.job_id == job.id, Candidate.content_sha256 == digest
            )
        )
        if duplicate is not None:
            rejected.append(
                UploadRejection(
                    filename=filename,
                    reason=f"Already uploaded for this job as '{duplicate.original_filename}'.",
                )
            )
            continue

        stored_path = storage.save(content, job.id, digest)
        candidate = Candidate(
            job_id=job.id,
            original_filename=filename,
            stored_path=stored_path,
            file_size=len(content),
            content_sha256=digest,
            status=CandidateStatus.pending,
        )
        db.add(candidate)
        try:
            db.commit()
        except IntegrityError:
            # Same file twice inside one multi-file request.
            db.rollback()
            rejected.append(
                UploadRejection(filename=filename, reason="Duplicate file in this upload.")
            )
            continue
        db.refresh(candidate)
        accepted.append(candidate)

    for candidate in accepted:
        _enqueue(candidate.id)

    return UploadResult(
        accepted=[CandidateOut.model_validate(candidate) for candidate in accepted],
        rejected=rejected,
        queued=len(accepted),
    )


@router.post("/jobs/{job_id}/candidates/reevaluate", status_code=202)
def reevaluate_all(job_id: int, user: CurrentUser, db: DbSession) -> dict[str, int]:
    """Re-run the full pipeline for every candidate on this job that isn't already
    processing. Unlike /retag this re-scores from scratch, LLM call included."""
    job = owned_job(job_id, db, user)
    candidates = db.scalars(
        select(Candidate).where(
            Candidate.job_id == job.id, Candidate.status != CandidateStatus.processing
        )
    ).all()
    for candidate in candidates:
        candidate.status = CandidateStatus.pending
        candidate.failure_reason = None
    db.commit()
    for candidate in candidates:
        _enqueue(candidate.id)
    return {"queued": len(candidates)}


@router.get("/jobs/{job_id}/candidates", response_model=list[CandidateListItem])
def list_candidates(
    job_id: int,
    user: CurrentUser,
    db: DbSession,
    status: CandidateStatus | None = Query(default=None),
    min_score: float | None = Query(default=None, ge=0, le=100),
    sort: str = Query(default="score", pattern="^(score|name|uploaded)$"),
) -> list[CandidateListItem]:
    job = owned_job(job_id, db, user)

    # Completed candidates carry their current score; pending/failed ones have none
    # but must still be visible, so the recruiter can see the batch is unfinished.
    scored = {item.candidate.id: item.evaluation for item in scored_candidates(db, job.id)}

    query = select(Candidate).where(Candidate.job_id == job.id)
    if status is not None:
        query = query.where(Candidate.status == status)
    candidates = db.scalars(query).all()

    items: list[CandidateListItem] = []
    for candidate in candidates:
        evaluation = scored.get(candidate.id)
        score = evaluation.overall_score if evaluation else None
        if min_score is not None and (score is None or score < min_score):
            continue
        items.append(
            CandidateListItem(
                **CandidateOut.model_validate(candidate).model_dump(),
                overall_score=score,
                recommendation=evaluation.recommendation if evaluation else None,
                evaluated_at=evaluation.created_at if evaluation else None,
                above_threshold=score is not None and score >= job.shortlist_threshold,
                llm_available=evaluation.llm_available if evaluation else None,
            )
        )

    if sort == "score":
        items.sort(key=lambda item: (item.overall_score is None, -(item.overall_score or 0)))
    elif sort == "name":
        items.sort(key=lambda item: (item.full_name or item.original_filename).lower())
    else:
        items.sort(key=lambda item: item.created_at, reverse=True)
    return items


@router.get("/candidates/{candidate_id}", response_model=CandidateDetail)
def get_candidate(candidate_id: int, user: CurrentUser, db: DbSession) -> CandidateDetail:
    candidate = owned_candidate(candidate_id, db, user)
    latest = candidate.latest_evaluation
    return CandidateDetail(
        **CandidateOut.model_validate(candidate).model_dump(),
        job_title=candidate.job.title,
        shortlist_threshold=candidate.job.shortlist_threshold,
        latest_evaluation=EvaluationOut.model_validate(latest) if latest else None,
    )


@router.get("/candidates/{candidate_id}/evaluations", response_model=list[EvaluationOut])
def evaluation_history(
    candidate_id: int, user: CurrentUser, db: DbSession
) -> list[EvaluationOut]:
    owned_candidate(candidate_id, db, user)
    rows = db.scalars(
        select(Evaluation)
        .where(Evaluation.candidate_id == candidate_id)
        .order_by(Evaluation.created_at.desc())
    ).all()
    return [EvaluationOut.model_validate(row) for row in rows]


@router.get("/candidates/{candidate_id}/file-token")
def file_token(candidate_id: int, user: CurrentUser, db: DbSession) -> dict[str, str | int]:
    """A browser cannot attach an Authorization header to an <iframe> src, so the
    preview needs a short-lived token scoped to this one candidate."""
    owned_candidate(candidate_id, db, user)
    return {
        "token": create_token(user.id, purpose="file", candidate_id=candidate_id),
        "candidate_id": candidate_id,
    }


@router.get("/candidates/{candidate_id}/file")
def candidate_file(candidate_id: int, db: DbSession, token: str = Query(...)) -> Response:
    payload = decode_token(token, expected_purpose="file")
    if payload is None or payload.get("candidate_id") != candidate_id:
        raise HTTPException(status_code=403, detail="Invalid or expired preview token")

    candidate = db.get(Candidate, candidate_id)
    if candidate is None:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if candidate.job.user_id != int(payload["sub"]):
        raise HTTPException(status_code=404, detail="Candidate not found")

    try:
        content = storage.read(candidate.stored_path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Stored file is missing") from None

    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{candidate.original_filename}"',
            "Cache-Control": "private, max-age=300",
        },
    )


@router.post("/candidates/{candidate_id}/reevaluate", response_model=CandidateOut, status_code=202)
def reevaluate(candidate_id: int, user: CurrentUser, db: DbSession) -> CandidateOut:
    candidate = owned_candidate(candidate_id, db, user)
    if candidate.status == CandidateStatus.processing:
        raise HTTPException(status_code=409, detail="This candidate is already being processed")

    candidate.status = CandidateStatus.pending
    candidate.failure_reason = None
    db.commit()
    db.refresh(candidate)
    _enqueue(candidate.id)
    return CandidateOut.model_validate(candidate)


@router.delete("/candidates/{candidate_id}", status_code=204)
def delete_candidate(candidate_id: int, user: CurrentUser, db: DbSession) -> None:
    candidate = owned_candidate(candidate_id, db, user)
    storage.delete(candidate.stored_path)
    db.delete(candidate)
    db.commit()
