from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException

from app import services
from app.pipeline import llm, parser, quality
from app.schemas import (
    CandidateProfileOut,
    EvaluateRequest,
    EvaluationOut,
    ExtractProfileRequest,
    ExtractTextRequest,
    ExtractTextResponse,
    ProcessResumeRequest,
    ProcessResumeResponse,
)

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/extract-text", response_model=ExtractTextResponse)
def extract_text(payload: ExtractTextRequest) -> ExtractTextResponse:
    try:
        if payload.pdf_path:
            text, pages = parser.extract_from_path(payload.pdf_path)
        elif payload.pdf_base64:
            text, pages = parser.extract_from_base64(payload.pdf_base64)
        else:
            raise HTTPException(status_code=400, detail="Provide pdf_path or pdf_base64")
    except parser.PDFParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    gate = quality.check(text, pages)
    if not gate.ok:
        raise HTTPException(status_code=422, detail=gate.reason)

    return ExtractTextResponse(text=text, pages=pages)


@router.post("/extract-profile", response_model=CandidateProfileOut)
async def extract_profile(payload: ExtractProfileRequest) -> CandidateProfileOut:
    profile = await asyncio.to_thread(llm.extract_profile, payload.resume_text)
    return CandidateProfileOut(**profile.model_dump())


@router.post("/evaluate", response_model=EvaluationOut)
async def evaluate(payload: EvaluateRequest) -> EvaluationOut:
    gate = quality.check(payload.resume_text)
    if not gate.ok:
        raise HTTPException(status_code=422, detail=gate.reason)
    result = await services.evaluate(payload.job_description, payload.resume_text)
    return EvaluationOut(**result)  # type: ignore[arg-type]


@router.post("/process-resume", response_model=ProcessResumeResponse)
async def process_resume(payload: ProcessResumeRequest) -> ProcessResumeResponse:
    try:
        result = await services.process_resume(payload.pdf_base64, payload.job_description)
    except parser.PDFParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except services.GateRejection as exc:
        raise HTTPException(status_code=422, detail=exc.reason) from exc
    return ProcessResumeResponse(**result)  # type: ignore[arg-type]
