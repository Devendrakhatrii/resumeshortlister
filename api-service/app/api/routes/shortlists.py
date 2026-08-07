from __future__ import annotations

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession, owned_job, owned_shortlist
from app.core.queue import EMAIL_QUEUE, get_queue
from app.models import DeliveryStatus, EmailDelivery, Shortlist, ShortlistEntry
from app.schemas import (
    DeliveryOut,
    NotifyRequest,
    NotifyResult,
    ShortlistCandidate,
    ShortlistCreateRequest,
    ShortlistDetail,
    ShortlistEntryOut,
    ShortlistOut,
    ShortlistPreview,
    ShortlistPreviewRequest,
    UploadRejection,
)
from app.services import email as email_service
from app.services.selection import Selection, select_candidates

router = APIRouter(tags=["shortlists"])


def _to_preview(selection: Selection, threshold: float, top_n: int | None) -> ShortlistPreview:
    return ShortlistPreview(
        threshold=threshold,
        top_n=top_n,
        evaluated_count=selection.evaluated_count,
        passed_threshold_count=len(selection.passed),
        selected_count=len(selection.selected),
        excluded_by_top_n=selection.excluded_by_top_n,
        excluded_by_missing_email=selection.excluded_by_missing_email,
        candidates=[
            ShortlistCandidate(
                rank=index,
                candidate_id=item.candidate.id,
                full_name=item.candidate.full_name,
                email=item.candidate.email,
                current_title=item.candidate.current_title,
                overall_score=item.score,
                recommendation=item.evaluation.recommendation,
                has_email=bool(item.candidate.email),
            )
            for index, item in enumerate(selection.selected, start=1)
        ],
    )


@router.post("/jobs/{job_id}/shortlist/preview", response_model=ShortlistPreview)
def preview_shortlist(
    job_id: int, payload: ShortlistPreviewRequest, user: CurrentUser, db: DbSession
) -> ShortlistPreview:
    """Read-only. Lets the recruiter move the threshold and see the effect before
    committing to anything."""
    owned_job(job_id, db, user)
    selection = select_candidates(db, job_id, payload.threshold, payload.top_n, require_email=True)
    return _to_preview(selection, payload.threshold, payload.top_n)


@router.post("/jobs/{job_id}/shortlist", response_model=ShortlistDetail, status_code=201)
def create_shortlist(
    job_id: int, payload: ShortlistCreateRequest, user: CurrentUser, db: DbSession
) -> ShortlistDetail:
    job = owned_job(job_id, db, user)
    # A candidate with no extracted email can never be notified, so they never
    # occupy a shortlist slot — the next best contactable candidate takes it instead.
    selection = select_candidates(db, job_id, payload.threshold, payload.top_n, require_email=True)

    if not selection.selected:
        raise HTTPException(
            status_code=400,
            detail=(
                f"No candidates with an email address scored at or above {payload.threshold:.0f}. "
                f"{selection.evaluated_count} candidate(s) have been evaluated."
            ),
        )

    shortlist = Shortlist(
        job_id=job.id,
        name=payload.name.strip(),
        threshold_used=payload.threshold,
        top_n=payload.top_n,
        candidate_count=len(selection.selected),
        passed_threshold_count=len(selection.passed),
    )
    db.add(shortlist)
    db.flush()

    for rank, item in enumerate(selection.selected, start=1):
        db.add(
            ShortlistEntry(
                shortlist_id=shortlist.id,
                candidate_id=item.candidate.id,
                evaluation_id=item.evaluation.id,
                rank=rank,
                # Snapshot: a later re-evaluation must not rewrite what the
                # recruiter saw when they made this decision.
                score_at_selection=item.score,
            )
        )

    db.commit()
    db.refresh(shortlist)
    return _detail(shortlist, db)


def _detail(shortlist: Shortlist, db: DbSession) -> ShortlistDetail:
    entries: list[ShortlistEntryOut] = []
    notified = 0
    for entry in shortlist.entries:
        latest = entry.deliveries[-1] if entry.deliveries else None
        if latest and latest.status == DeliveryStatus.sent:
            notified += 1
        entries.append(
            ShortlistEntryOut(
                id=entry.id,
                rank=entry.rank,
                candidate_id=entry.candidate_id,
                full_name=entry.candidate.full_name,
                email=entry.candidate.email,
                current_title=entry.candidate.current_title,
                score_at_selection=entry.score_at_selection,
                delivery_status=latest.status if latest else None,
                delivery_error=latest.error_message if latest else None,
                sent_at=latest.sent_at if latest else None,
            )
        )

    return ShortlistDetail(
        **ShortlistOut.model_validate(shortlist).model_dump(),
        job_title=shortlist.job.title,
        entries=entries,
        notified_count=notified,
    )


@router.get("/jobs/{job_id}/shortlists", response_model=list[ShortlistOut])
def list_shortlists(job_id: int, user: CurrentUser, db: DbSession) -> list[ShortlistOut]:
    owned_job(job_id, db, user)
    rows = db.scalars(
        select(Shortlist).where(Shortlist.job_id == job_id).order_by(Shortlist.created_at.desc())
    ).all()
    return [ShortlistOut.model_validate(row) for row in rows]


@router.get("/notification-defaults")
def notification_defaults() -> dict[str, str]:
    return {"subject": email_service.DEFAULT_SUBJECT, "body_template": email_service.DEFAULT_BODY}


@router.get("/shortlists/{shortlist_id}", response_model=ShortlistDetail)
def get_shortlist(shortlist_id: int, user: CurrentUser, db: DbSession) -> ShortlistDetail:
    return _detail(owned_shortlist(shortlist_id, db, user), db)


def _context_for(job, user) -> dict[str, str]:
    return {
        "job_title": job.title,
        "company": user.company_name or "our team",
        "recruiter_name": user.full_name,
    }


def _queue_for_entry(
    db: DbSession, entry: ShortlistEntry, context_base: dict[str, str], payload: NotifyRequest
) -> tuple[int | None, UploadRejection | None]:
    """Shared by bulk and single-candidate notify, so both apply the same
    already-sent guard and template rendering."""
    candidate = entry.candidate
    label = candidate.full_name or candidate.original_filename

    if not candidate.email:
        return None, UploadRejection(
            filename=label, reason="No email address was found in this resume."
        )

    already_sent = any(delivery.status == DeliveryStatus.sent for delivery in entry.deliveries)
    if already_sent:
        return None, UploadRejection(filename=label, reason="Already notified.")

    context = {**context_base, "candidate_name": candidate.full_name or "there"}
    delivery = EmailDelivery(
        shortlist_entry_id=entry.id,
        to_email=candidate.email,
        subject=email_service.render(payload.subject, context),
        # Stored before sending, so there is a record of exactly what was sent.
        body=email_service.render(payload.body_template, context),
        status=DeliveryStatus.pending,
    )
    db.add(delivery)
    db.flush()
    return delivery.id, None


@router.post("/shortlists/{shortlist_id}/notify", response_model=NotifyResult, status_code=202)
def notify(
    shortlist_id: int, payload: NotifyRequest, user: CurrentUser, db: DbSession
) -> NotifyResult:
    shortlist = owned_shortlist(shortlist_id, db, user)
    context_base = _context_for(shortlist.job, user)

    queued: list[int] = []
    skipped: list[UploadRejection] = []
    for entry in shortlist.entries:
        delivery_id, rejection = _queue_for_entry(db, entry, context_base, payload)
        if delivery_id is not None:
            queued.append(delivery_id)
        if rejection is not None:
            skipped.append(rejection)

    db.commit()
    for delivery_id in queued:
        get_queue(EMAIL_QUEUE).enqueue("app.worker.tasks.send_notification", delivery_id)

    return NotifyResult(queued=len(queued), skipped=skipped)


@router.post(
    "/shortlists/{shortlist_id}/entries/{entry_id}/notify",
    response_model=NotifyResult,
    status_code=202,
)
def notify_entry(
    shortlist_id: int, entry_id: int, payload: NotifyRequest, user: CurrentUser, db: DbSession
) -> NotifyResult:
    """Send to exactly one shortlisted candidate, e.g. a follow-up or a retry
    after fixing a bounced address, without re-notifying everyone else."""
    shortlist = owned_shortlist(shortlist_id, db, user)
    entry = next((item for item in shortlist.entries if item.id == entry_id), None)
    if entry is None:
        raise HTTPException(status_code=404, detail="Shortlist entry not found")

    context_base = _context_for(shortlist.job, user)
    delivery_id, rejection = _queue_for_entry(db, entry, context_base, payload)
    db.commit()

    if delivery_id is not None:
        get_queue(EMAIL_QUEUE).enqueue("app.worker.tasks.send_notification", delivery_id)
        return NotifyResult(queued=1, skipped=[])
    return NotifyResult(queued=0, skipped=[rejection] if rejection else [])


@router.get("/shortlists/{shortlist_id}/deliveries", response_model=list[DeliveryOut])
def list_deliveries(shortlist_id: int, user: CurrentUser, db: DbSession) -> list[DeliveryOut]:
    shortlist = owned_shortlist(shortlist_id, db, user)
    entry_ids = [entry.id for entry in shortlist.entries]
    if not entry_ids:
        return []
    rows = db.scalars(
        select(EmailDelivery)
        .where(EmailDelivery.shortlist_entry_id.in_(entry_ids))
        .order_by(EmailDelivery.created_at.desc())
    ).all()
    return [DeliveryOut.model_validate(row) for row in rows]
