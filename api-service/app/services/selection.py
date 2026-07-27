from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Candidate, CandidateStatus, Evaluation


@dataclass
class ScoredCandidate:
    candidate: Candidate
    evaluation: Evaluation

    @property
    def score(self) -> float:
        return self.evaluation.overall_score


def latest_evaluation_subquery():
    """Newest evaluation per candidate. Evaluations are append-only, so 'current
    score' always means 'most recent row', never an updated one."""
    return (
        select(
            Evaluation.candidate_id.label("candidate_id"),
            func.max(Evaluation.created_at).label("latest_at"),
        )
        .group_by(Evaluation.candidate_id)
        .subquery()
    )


def scored_candidates(db: Session, job_id: int) -> list[ScoredCandidate]:
    """Every completed candidate for a job with its current evaluation, best first."""
    latest = latest_evaluation_subquery()
    rows = db.execute(
        select(Candidate, Evaluation)
        .join(Evaluation, Evaluation.candidate_id == Candidate.id)
        .join(
            latest,
            (latest.c.candidate_id == Evaluation.candidate_id)
            & (latest.c.latest_at == Evaluation.created_at),
        )
        .where(Candidate.job_id == job_id, Candidate.status == CandidateStatus.completed)
        .order_by(Evaluation.overall_score.desc(), Candidate.id)
    ).all()
    return [ScoredCandidate(candidate=candidate, evaluation=evaluation) for candidate, evaluation in rows]


@dataclass
class Selection:
    evaluated_count: int
    passed: list[ScoredCandidate]
    selected: list[ScoredCandidate]

    @property
    def excluded_by_top_n(self) -> int:
        return len(self.passed) - len(self.selected)


def select_candidates(
    db: Session, job_id: int, threshold: float, top_n: int | None
) -> Selection:
    """Threshold first (who is qualified?), then top-N (how many can we interview?).

    Applying them in this order is what makes `excluded_by_top_n` meaningful — it
    is the count of qualified people being left on the table.
    """
    ranked = scored_candidates(db, job_id)
    passed = [item for item in ranked if item.score >= threshold]
    selected = passed[:top_n] if top_n is not None else passed
    return Selection(evaluated_count=len(ranked), passed=passed, selected=selected)
