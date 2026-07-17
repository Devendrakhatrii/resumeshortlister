from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class JobBase(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str = Field(min_length=10)


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=255)
    description: str | None = Field(default=None, min_length=10)


class JobRead(JobBase):
    id: int
    parsed_text: str | None = None
    embedding: list[float] | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ResumeRead(BaseModel):
    id: int
    job_id: int | None = None
    candidate_name: str
    email: EmailStr | None = None
    phone: str | None = None
    pdf_path: str
    parsed_text: str | None = None
    embedding: list[float] | None = None
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class ResumeUploadResult(BaseModel):
    job_id: int
    created: list[ResumeRead]
    skipped: list[str] = []


class EvaluationRead(BaseModel):
    id: int
    job_id: int
    resume_id: int
    cosine_similarity: float
    gemini_score: float
    overall_score: float
    recommendation: Literal["Strong Hire", "Hire", "Review", "No Hire"]
    matching_skills: list[str]
    missing_skills: list[str]
    strengths: list[str]
    weaknesses: list[str]
    experience_score: float
    education_score: float
    skills_score: float
    summary: str
    created_at: datetime

    model_config = {"from_attributes": True}


class EvaluationTriggerResponse(BaseModel):
    job_id: int
    processed: int
    shortlisted: int
    top_k: int


class EvaluationResultsResponse(BaseModel):
    job: JobRead
    results: list[EvaluationRead]


class SummaryItem(BaseModel):
    label: str
    count: int


class DashboardSummaryResponse(BaseModel):
    total_jobs: int
    total_candidates: int
    shortlisted_candidates: int
    average_match_score: float
    score_distribution: list[SummaryItem]
    recommendation_distribution: list[SummaryItem]
    top_skills: list[SummaryItem]
