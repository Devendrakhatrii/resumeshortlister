from __future__ import annotations

from fastapi import APIRouter

from app.schemas import (
    EvaluateRequest,
    EvaluateResponse,
    ExtractTextRequest,
    ExtractTextResponse,
)
from app.services import EvaluationService

router = APIRouter()
evaluation_service = EvaluationService()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/extract-text", response_model=ExtractTextResponse)
def extract_text(payload: ExtractTextRequest):
    text, pages = evaluation_service.extract_text(payload.model_dump())
    return ExtractTextResponse(text=text, pages=pages)


@router.post("/evaluate", response_model=EvaluateResponse)
def evaluate(payload: EvaluateRequest):
    result = evaluation_service.evaluate(payload.job_description, payload.resume_text)
    return EvaluateResponse(**result)
