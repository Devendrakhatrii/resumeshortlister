from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Resume
from app.repositories import ResumeRepository


class ResumeService:
    def __init__(self, db: Session) -> None:
        self.repository = ResumeRepository(db)
        self.settings = get_settings()
        self.storage_dir = Path(self.settings.upload_dir)
        self.storage_dir.mkdir(parents=True, exist_ok=True)

    async def store_resume(
        self,
        *,
        job_id: int,
        candidate_name: str,
        email: str | None,
        phone: str | None,
        pdf_file: UploadFile,
    ) -> Resume:
        suffix = Path(pdf_file.filename or "resume.pdf").suffix or ".pdf"
        file_name = f"{uuid4().hex}{suffix}"
        target_path = self.storage_dir / file_name

        content = await pdf_file.read()
        target_path.write_bytes(content)

        resume = Resume(
            job_id=job_id,
            candidate_name=candidate_name,
            email=email,
            phone=phone,
            pdf_path=str(target_path),
        )
        return self.repository.create(resume)

    def get_resume(self, resume_id: int) -> Resume | None:
        return self.repository.get(resume_id)

    def list_for_job(self, job_id: int) -> list[Resume]:
        return self.repository.list_by_job(job_id)

    def delete_resume(self, resume_id: int) -> bool:
        return self.repository.delete(resume_id)
