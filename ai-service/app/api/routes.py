from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.schemas import (
    EvaluateRequest,
    EvaluateResponse,
    ExtractTextRequest,
    ExtractTextResponse,
    GenerateEmbeddingRequest,
    GenerateEmbeddingResponse,
    SimilarityRequest,
    SimilarityResponse,
)
from app.services import EvaluationService, PDFParser, SimilarityService

router = APIRouter()
evaluation_service = EvaluationService()
pdf_parser = PDFParser()
similarity_service = SimilarityService()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/extract-text", response_model=ExtractTextResponse)
def extract_text(payload: ExtractTextRequest):
    text, pages = evaluation_service.extract_text(payload.model_dump())
    return ExtractTextResponse(text=text, pages=pages)


@router.post("/generate-embedding", response_model=GenerateEmbeddingResponse)
def generate_embedding(payload: GenerateEmbeddingRequest):
    try:
        embedding = evaluation_service.generate_embedding(payload.text)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail="Embedding generation failed") from exc
    return GenerateEmbeddingResponse(model=evaluation_service.embedding_service.settings.gemini_embedding_model, embedding=embedding)


@router.post("/similarity", response_model=SimilarityResponse)
def similarity(payload: SimilarityRequest):
    ranked = similarity_service.rank(payload.query_embedding, payload.document_embeddings)
    return SimilarityResponse(results=[{"index": index, "score": score} for index, score in ranked])


@router.post("/evaluate", response_model=EvaluateResponse)
def evaluate(payload: EvaluateRequest):
    results = evaluation_service.evaluate(payload.model_dump())
    return EvaluateResponse(results=results)
