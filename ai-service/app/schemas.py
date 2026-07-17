from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ExtractTextRequest(BaseModel):
    pdf_path: str | None = None
    pdf_base64: str | None = None


class ExtractTextResponse(BaseModel):
    text: str
    pages: int = 0


class GenerateEmbeddingRequest(BaseModel):
    text: str = Field(min_length=1)


class GenerateEmbeddingResponse(BaseModel):
    model: str
    embedding: list[float]


class SimilarityRequest(BaseModel):
    query_embedding: list[float]
    document_embeddings: list[list[float]]


class SimilarityItem(BaseModel):
    index: int
    score: float


class SimilarityResponse(BaseModel):
    results: list[SimilarityItem]


class CandidatePayload(BaseModel):
    id: int
    candidate_name: str
    email: str | None = None
    phone: str | None = None
    pdf_path: str
    parsed_text: str | None = None
    embedding: list[float] | None = None


class JobPayload(BaseModel):
    id: int
    title: str
    description: str
    parsed_text: str | None = None
    embedding: list[float] | None = None


class EvaluateRequest(BaseModel):
    job: JobPayload
    resumes: list[CandidatePayload]
    top_k: int = Field(default=20, ge=1, le=100)
    similarity_threshold: float = Field(default=0.7, ge=0.0, le=1.0)


class EvaluateItem(BaseModel):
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


class EvaluateResponse(BaseModel):
    results: list[EvaluateItem]
