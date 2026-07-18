from __future__ import annotations
import base64
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.schemas import EvaluationResponse
from app.services.ai_client import AIServiceClient

router = APIRouter()
ai_client = AIServiceClient()


async def _extract_pdf_text(upload: UploadFile) -> str:
    if upload.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail=f"{upload.filename or 'file'} must be a PDF")
    payload = {"pdf_base64": base64.b64encode(await upload.read()).decode("utf-8")}
    extracted = await ai_client.extract_text(payload)
    print(extracted)
    return str(extracted.get("text", ""))


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.post("/evaluate", response_model=EvaluationResponse, status_code=201)
async def evaluate(
    jd_text: str | None = Form(default=None),
    jd_pdf: UploadFile | None = File(default=None),
    resume_pdf: UploadFile = File(...),
):
    # Build job description text
    parts: list[str] = []
    if jd_text and jd_text.strip():
        parts.append(jd_text.strip())
    if jd_pdf is not None:
        pdf_text = await _extract_pdf_text(jd_pdf)
        if pdf_text.strip():
            parts.append(pdf_text.strip())

    if not parts:
        raise HTTPException(status_code=400, detail="Provide a job description as text or PDF")

    job_description = "\n\n".join(parts)
    resume_text = await _extract_pdf_text(resume_pdf)

    result = await ai_client.evaluate(job_description, resume_text)
    return EvaluationResponse(**result)
