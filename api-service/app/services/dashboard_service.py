from __future__ import annotations

from collections import Counter

from sqlalchemy.orm import Session

from app.repositories import EvaluationRepository, JobRepository, ResumeRepository


class DashboardService:
    def __init__(self, db: Session) -> None:
        self.jobs = JobRepository(db)
        self.resumes = ResumeRepository(db)
        self.evaluations = EvaluationRepository(db)

    def summary(self) -> dict[str, object]:
        evaluations = self.evaluations.list_all()
        recommendation_counts = Counter(str(item.recommendation) for item in evaluations)
        score_buckets = Counter(self._score_bucket(item.overall_score) for item in evaluations)
        skill_counts: Counter[str] = Counter()

        for item in evaluations:
            for skill in item.matching_skills or []:
                skill_counts[str(skill)] += 1

        shortlisted = sum(1 for item in evaluations if item.recommendation in {"Strong Hire", "Hire"})
        average_match_score = round(
            sum(item.overall_score for item in evaluations) / len(evaluations), 2
        ) if evaluations else 0.0

        return {
            "total_jobs": self.jobs.count(),
            "total_candidates": self.resumes.count(),
            "shortlisted_candidates": shortlisted,
            "average_match_score": average_match_score,
            "score_distribution": [
                {"label": label, "count": count} for label, count in sorted(score_buckets.items())
            ],
            "recommendation_distribution": [
                {"label": label, "count": count} for label, count in recommendation_counts.most_common()
            ],
            "top_skills": [
                {"label": label, "count": count} for label, count in skill_counts.most_common(8)
            ],
        }

    @staticmethod
    def _score_bucket(score: float) -> str:
        if score < 20:
            return "0-19"
        if score < 40:
            return "20-39"
        if score < 60:
            return "40-59"
        if score < 80:
            return "60-79"
        return "80-100"