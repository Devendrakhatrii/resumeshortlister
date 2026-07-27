from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession
from app.models import (
    Candidate,
    CandidateStatus,
    DeliveryStatus,
    EmailDelivery,
    Job,
    JobStatus,
    Shortlist,
    ShortlistEntry,
)
from app.schemas import DashboardStats, ScoreBucket
from app.services.selection import scored_candidates

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

BUCKETS = [(0, 40, "0-39"), (40, 60, "40-59"), (60, 75, "60-74"), (75, 90, "75-89"), (90, 101, "90-100")]


@router.get("/stats", response_model=DashboardStats)
def stats(user: CurrentUser, db: DbSession) -> DashboardStats:
    job_ids = list(db.scalars(select(Job.id).where(Job.user_id == user.id)).all())

    total_jobs = len(job_ids)
    active_jobs = db.scalar(
        select(func.count())
        .select_from(Job)
        .where(Job.user_id == user.id, Job.status == JobStatus.active)
    ) or 0

    if not job_ids:
        return DashboardStats(
            total_jobs=0,
            active_jobs=0,
            total_candidates=0,
            evaluated_candidates=0,
            failed_candidates=0,
            shortlisted_candidates=0,
            emails_sent=0,
            average_score=None,
            score_distribution=[ScoreBucket(label=label, count=0) for _, _, label in BUCKETS],
            recent_jobs=[],
        )

    total_candidates = db.scalar(
        select(func.count()).select_from(Candidate).where(Candidate.job_id.in_(job_ids))
    ) or 0
    failed_candidates = db.scalar(
        select(func.count())
        .select_from(Candidate)
        .where(Candidate.job_id.in_(job_ids), Candidate.status == CandidateStatus.failed)
    ) or 0

    shortlist_ids = list(
        db.scalars(select(Shortlist.id).where(Shortlist.job_id.in_(job_ids))).all()
    )
    shortlisted = 0
    emails_sent = 0
    if shortlist_ids:
        shortlisted = db.scalar(
            select(func.count(func.distinct(ShortlistEntry.candidate_id))).where(
                ShortlistEntry.shortlist_id.in_(shortlist_ids)
            )
        ) or 0
        entry_ids = list(
            db.scalars(
                select(ShortlistEntry.id).where(ShortlistEntry.shortlist_id.in_(shortlist_ids))
            ).all()
        )
        if entry_ids:
            emails_sent = db.scalar(
                select(func.count())
                .select_from(EmailDelivery)
                .where(
                    EmailDelivery.shortlist_entry_id.in_(entry_ids),
                    EmailDelivery.status == DeliveryStatus.sent,
                )
            ) or 0

    scores: list[float] = []
    for job_id in job_ids:
        scores.extend(item.score for item in scored_candidates(db, job_id))

    distribution = [
        ScoreBucket(
            label=label, count=sum(1 for score in scores if low <= score < high)
        )
        for low, high, label in BUCKETS
    ]

    # Import here to avoid a circular import at module load.
    from app.api.routes.jobs import list_jobs

    recent = list_jobs(user, db)[:5]

    return DashboardStats(
        total_jobs=total_jobs,
        active_jobs=active_jobs,
        total_candidates=total_candidates,
        evaluated_candidates=len(scores),
        failed_candidates=failed_candidates,
        shortlisted_candidates=shortlisted,
        emails_sent=emails_sent,
        average_score=round(sum(scores) / len(scores), 2) if scores else None,
        score_distribution=distribution,
        recent_jobs=recent,
    )
