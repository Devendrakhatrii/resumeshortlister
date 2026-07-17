from __future__ import annotations

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import Evaluation, Job, Resume


class JobRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, job: Job) -> Job:
        self.db.add(job)
        self.db.flush()
        return job

    def list(self) -> list[Job]:
        return list(self.db.scalars(select(Job).order_by(Job.created_at.desc())))

    def count(self) -> int:
        return int(self.db.scalar(select(func.count()).select_from(Job)) or 0)

    def get(self, job_id: int) -> Job | None:
        return self.db.get(Job, job_id)

    def delete(self, job_id: int) -> bool:
        job = self.get(job_id)
        if job is None:
            return False
        self.db.delete(job)
        return True


class ResumeRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, resume: Resume) -> Resume:
        self.db.add(resume)
        self.db.flush()
        return resume

    def get(self, resume_id: int) -> Resume | None:
        return self.db.get(Resume, resume_id)

    def list_by_job(self, job_id: int) -> list[Resume]:
        statement = select(Resume).where(Resume.job_id == job_id).order_by(Resume.uploaded_at.desc())
        return list(self.db.scalars(statement))

    def count(self) -> int:
        return int(self.db.scalar(select(func.count()).select_from(Resume)) or 0)

    def delete(self, resume_id: int) -> bool:
        resume = self.get(resume_id)
        if resume is None:
            return False
        self.db.delete(resume)
        return True


class EvaluationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def upsert_for_job(self, job_id: int, evaluations: list[Evaluation]) -> list[Evaluation]:
        self.db.execute(delete(Evaluation).where(Evaluation.job_id == job_id))
        for evaluation in evaluations:
            self.db.add(evaluation)
        self.db.flush()
        return evaluations

    def list_by_job(self, job_id: int) -> list[Evaluation]:
        statement = select(Evaluation).where(Evaluation.job_id == job_id).order_by(Evaluation.overall_score.desc())
        return list(self.db.scalars(statement))

    def list_all(self) -> list[Evaluation]:
        statement = select(Evaluation).order_by(Evaluation.overall_score.desc())
        return list(self.db.scalars(statement))

    def count(self) -> int:
        return int(self.db.scalar(select(func.count()).select_from(Evaluation)) or 0)
