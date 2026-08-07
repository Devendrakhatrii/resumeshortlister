from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.core.database import session_scope
from app.models import Candidate, CandidateStatus, DeliveryStatus, EmailDelivery, Evaluation
from app.services import email as email_service
from app.services import storage
from app.services.ai_client import AIServiceError, DocumentRejected, get_ai_client
from app.services.selection import recommendation_for

logger = logging.getLogger(__name__)

PROFILE_FIELDS = (
    "full_name",
    "email",
    "phone",
    "location",
    "linkedin_url",
    "github_url",
    "current_title",
    "current_company",
    "total_experience_years",
    "highest_education",
)


def process_candidate(candidate_id: int) -> None:
    """Parse, gate, extract the profile and score one resume.

    Every exit path leaves the candidate in a terminal state, so a resume can never
    sit at 'processing' forever after a worker crash or an unexpected error.
    """
    with session_scope() as db:
        candidate = db.get(Candidate, candidate_id)
        if candidate is None:
            logger.warning("Candidate %s vanished before processing", candidate_id)
            return
        candidate.status = CandidateStatus.processing
        candidate.failure_reason = None
        job_description = candidate.job.description_text
        stored_path = candidate.stored_path
        db.commit()

        try:
            content = storage.read(stored_path)
        except FileNotFoundError:
            candidate.status = CandidateStatus.failed
            candidate.failure_reason = "The stored PDF is missing from disk."
            return

        try:
            result = get_ai_client().process_resume(content, job_description)
        except DocumentRejected as exc:
            # The gate refused it. Terminal, and the reason is shown to the recruiter.
            candidate.status = CandidateStatus.failed
            candidate.failure_reason = exc.reason
            logger.info("Candidate %s rejected: %s", candidate_id, exc.reason)
            return
        except AIServiceError as exc:
            candidate.status = CandidateStatus.failed
            candidate.failure_reason = f"Analysis service unavailable: {exc}"
            logger.error("Candidate %s failed: %s", candidate_id, exc)
            return
        except Exception as exc:  # noqa: BLE001
            candidate.status = CandidateStatus.failed
            candidate.failure_reason = f"Unexpected error during analysis: {exc}"
            logger.exception("Candidate %s failed unexpectedly", candidate_id)
            return

        profile = result.get("profile") or {}
        for field in PROFILE_FIELDS:
            value = profile.get(field)
            if value not in (None, ""):
                setattr(candidate, field, value)
        candidate.page_count = result.get("page_count")

        payload = result.get("evaluation") or {}
        overall_score = payload.get("overall_score", 0.0)
        db.add(
            Evaluation(
                candidate_id=candidate.id,
                semantic_score=payload.get("semantic_score", 0.0),
                skill_score=payload.get("skill_score", 0.0),
                gemini_score=payload.get("gemini_score", 0.0),
                overall_score=overall_score,
                # Tag is bucketed from this job's threshold, not the LLM's own
                # recommendation string, so it always matches what the recruiter set.
                recommendation=recommendation_for(overall_score, candidate.job.shortlist_threshold),
                experience_score=payload.get("experience_score", 0.0),
                education_score=payload.get("education_score", 0.0),
                skills_score=payload.get("skills_score", 0.0),
                matching_skills=payload.get("matching_skills", []),
                missing_skills=payload.get("missing_skills", []),
                strengths=payload.get("strengths", []),
                weaknesses=payload.get("weaknesses", []),
                section_scores=payload.get("section_scores", {}),
                summary=payload.get("summary", ""),
                model_version=payload.get("model_version", "unknown"),
                llm_available=payload.get("llm_available", False),
            )
        )
        candidate.status = CandidateStatus.completed
        logger.info(
            "Candidate %s scored %.1f", candidate_id, payload.get("overall_score", 0.0)
        )


def send_notification(delivery_id: int) -> None:
    """One queued job per recipient, so a single bad address cannot fail a batch."""
    with session_scope() as db:
        delivery = db.get(EmailDelivery, delivery_id)
        if delivery is None:
            logger.warning("Delivery %s vanished before sending", delivery_id)
            return
        if delivery.status == DeliveryStatus.sent:
            return

        try:
            email_service.send(delivery.to_email, delivery.subject, delivery.body)
        except Exception as exc:  # noqa: BLE001
            delivery.status = DeliveryStatus.failed
            delivery.error_message = str(exc)[:1000]
            logger.error("Delivery %s to %s failed: %s", delivery_id, delivery.to_email, exc)
            return

        delivery.status = DeliveryStatus.sent
        delivery.error_message = None
        delivery.sent_at = datetime.now(timezone.utc)
