from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Job
from app.repositories import JobRepository
from app.schemas import JobCreate, JobUpdate


class JobService:
    def __init__(self, db: Session) -> None:
        self.repository = JobRepository(db)
        self.db = db

    def create_job(self, payload: JobCreate) -> Job:
        job = Job(title=payload.title, description=payload.description)
        return self.repository.create(job)

    def list_jobs(self) -> list[Job]:
        return self.repository.list()

    def get_job(self, job_id: int) -> Job | None:
        return self.repository.get(job_id)

    def update_job(self, job_id: int, payload: JobUpdate) -> Job | None:
        job = self.repository.get(job_id)
        if job is None:
            return None
        if payload.title is not None:
            job.title = payload.title
        if payload.description is not None:
            job.description = payload.description
        self.db.flush()
        return job

    def delete_job(self, job_id: int) -> bool:
        return self.repository.delete(job_id)
