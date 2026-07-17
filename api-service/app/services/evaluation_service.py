from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Evaluation
from app.repositories import EvaluationRepository, JobRepository, ResumeRepository
from app.services.ai_client import AIServiceClient


class EvaluationService:
    def __init__(self, db: Session, ai_client: AIServiceClient | None = None) -> None:
        self.db = db
        self.settings = get_settings()
        self.job_repository = JobRepository(db)
        self.resume_repository = ResumeRepository(db)
        self.evaluation_repository = EvaluationRepository(db)
        self.ai_client = ai_client or AIServiceClient()

    async def evaluate_job(self, job_id: int) -> dict[str, int]:
        job = self.job_repository.get(job_id)
        if job is None:
            raise ValueError("Job not found")

        resumes = self.resume_repository.list_by_job(job_id)
        payload = {
            "job": {
                "id": job.id,
                "title": job.title,
                "description": job.description,
                "parsed_text": job.parsed_text,
                "embedding": job.embedding,
            },
            "resumes": [
                {
                    "id": resume.id,
                    "candidate_name": resume.candidate_name,
                    "email": resume.email,
                    "phone": resume.phone,
                    "pdf_path": resume.pdf_path,
                    "parsed_text": resume.parsed_text,
                    "embedding": resume.embedding,
                }
                for resume in resumes
            ],
            "top_k": self.settings.top_k,
            "similarity_threshold": self.settings.similarity_threshold,
        }

        response = await self.ai_client.evaluate_job(payload)
        evaluations = [
            Evaluation(
                job_id=job_id,
                resume_id=item["resume_id"],
                cosine_similarity=item["cosine_similarity"],
                gemini_score=item["gemini_score"],
                overall_score=item["overall_score"],
                recommendation=item["recommendation"],
                matching_skills=item.get("matching_skills", []),
                missing_skills=item.get("missing_skills", []),
                strengths=item.get("strengths", []),
                weaknesses=item.get("weaknesses", []),
                experience_score=item.get("experience_score", 0.0),
                education_score=item.get("education_score", 0.0),
                skills_score=item.get("skills_score", 0.0),
                summary=item.get("summary", ""),
            )
            for item in response.get("results", [])
        ]

        self.evaluation_repository.upsert_for_job(job_id, evaluations)
        return {
            "processed": len(resumes),
            "shortlisted": len(response.get("results", [])),
            "top_k": self.settings.top_k,
        }

    def get_results(self, job_id: int) -> list[Evaluation]:
        return self.evaluation_repository.list_by_job(job_id)
