from __future__ import annotations
from typing import Literal
from pydantic import BaseModel


class ExtractTextRequest(BaseModel):
    pdf_path: str | None = None
    pdf_base64: str | None = None


class ExtractTextResponse(BaseModel):
    text: str
    pages: int = 0


class EvaluateRequest(BaseModel):
    job_description: str
    resume_text: str


class EvaluateResponse(BaseModel):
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
