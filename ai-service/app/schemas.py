from __future__ import annotations

from pydantic import BaseModel, Field


class ExtractTextRequest(BaseModel):
    pdf_path: str | None = None
    pdf_base64: str | None = None


class ExtractTextResponse(BaseModel):
    text: str
    pages: int = 0


class ExtractProfileRequest(BaseModel):
    resume_text: str


class CandidateProfileOut(BaseModel):
    full_name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None
    current_title: str | None = None
    current_company: str | None = None
    total_experience_years: float | None = None
    highest_education: str | None = None


class EvaluateRequest(BaseModel):
    job_description: str
    resume_text: str


class EvaluationOut(BaseModel):
    semantic_score: float
    skill_score: float
    gemini_score: float
    overall_score: float
    recommendation: str
    matching_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    experience_score: float
    education_score: float
    skills_score: float
    section_scores: dict[str, float] = Field(default_factory=dict)
    required_skills: list[str] = Field(default_factory=list)
    skills_matched: list[str] = Field(default_factory=list)
    skills_missing: list[str] = Field(default_factory=list)
    summary: str
    model_version: str
    llm_available: bool


class ProcessResumeRequest(BaseModel):
    pdf_base64: str
    job_description: str


class ProcessResumeResponse(BaseModel):
    page_count: int
    word_count: int
    profile: CandidateProfileOut
    evaluation: EvaluationOut
