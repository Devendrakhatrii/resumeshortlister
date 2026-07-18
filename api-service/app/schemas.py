from __future__ import annotations
from pydantic import BaseModel

class EvaluationResponse(BaseModel):
    cosine_similarity: float
    gemini_score: float
    overall_score: float
    recommendation: str
    matching_skills: list[str]
    missing_skills: list[str]
    strengths: list[str]
    weaknesses: list[str]
    experience_score: float
    education_score: float
    skills_score: float
    summary: str
