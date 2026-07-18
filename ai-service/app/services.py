from __future__ import annotations

import base64
import json

import fitz
import numpy as np
from google import genai
from google.genai import types
from sentence_transformers import SentenceTransformer

from app.core.config import get_settings


class PDFParser:
    def extract_text_from_path(self, pdf_path: str) -> tuple[str, int]:
        document = fitz.open(pdf_path)
        text = "\n".join(page.get_text("text") for page in document).strip()
        return text, len(document)

    def extract_text_from_bytes(self, pdf_bytes: bytes) -> tuple[str, int]:
        document = fitz.open(stream=pdf_bytes, filetype="pdf")
        text = "\n".join(page.get_text("text") for page in document).strip()
        return text, len(document)


class EmbeddingService:
    def __init__(self) -> None:
        # Downloads once and caches locally
        self.model = SentenceTransformer("BAAI/bge-small-en-v1.5")

    def generate(self, text: str) -> list[float]:
        return self.model.encode(text, normalize_embeddings=True).tolist()


def cosine_similarity(a: list[float], b: list[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = np.linalg.norm(va) * np.linalg.norm(vb)
    if denom == 0:
        return 0.0
    return float(np.dot(va, vb) / denom)


class GeminiService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = genai.Client(api_key=self.settings.google_api_key)

    def analyze(self, job_description: str, resume_text: str) -> dict[str, object]:
        prompt = f"""
You are an expert recruiter evaluating a candidate resume against a job description.

Job Description:
{job_description}

Resume:
{resume_text}

Return a JSON object with the following keys:
- gemini_score (int 0-100): overall match score
- recommendation (string): one of "Strong Hire", "Hire", "Review", "No Hire"
- matching_skills (list of strings): skills present in both resume and job description
- missing_skills (list of strings): required skills not found in resume
- strengths (list of strings): candidate's key strengths for this role
- weaknesses (list of strings): candidate's notable weaknesses for this role
- experience_score (int 0-100): how well experience matches
- education_score (int 0-100): how well education matches
- skills_score (int 0-100): how well skills match
- summary (string): brief 2-3 sentence overall assessment
""".strip()

        response = self.client.models.generate_content(
            model=self.settings.gemini_text_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )

        text = response.text or "{}"
        try:
            analysis = json.loads(text)
        except json.JSONDecodeError:
            analysis = {
                "gemini_score": 50.0,
                "recommendation": "Review",
                "matching_skills": [],
                "missing_skills": [],
                "strengths": [],
                "weaknesses": [],
                "experience_score": 50.0,
                "education_score": 50.0,
                "skills_score": 50.0,
                "summary": text,
            }

        # Normalize recommendation string
        raw = str(analysis.get("recommendation", "Review")).strip().lower().replace("-", " ").replace("_", " ")
        analysis["recommendation"] = {
            "strong hire": "Strong Hire",
            "hire": "Hire",
            "review": "Review",
            "no hire": "No Hire",
        }.get(raw, "Review")

        # Ensure all keys exist
        for key in ("matching_skills", "missing_skills", "strengths", "weaknesses"):
            analysis.setdefault(key, [])
        for key in ("experience_score", "education_score", "skills_score"):
            analysis.setdefault(key, 50.0)
        analysis.setdefault("summary", "")

        return analysis


class EvaluationService:
    def __init__(self) -> None:
        self.pdf_parser = PDFParser()
        self.embedding_service = EmbeddingService()
        self.gemini_service = GeminiService()

    def extract_text(self, payload: dict[str, object]) -> tuple[str, int]:
        pdf_path = payload.get("pdf_path")
        pdf_base64 = payload.get("pdf_base64")
        if isinstance(pdf_path, str) and pdf_path:
            return self.pdf_parser.extract_text_from_path(pdf_path)
        if isinstance(pdf_base64, str) and pdf_base64:
            return self.pdf_parser.extract_text_from_bytes(base64.b64decode(pdf_base64))
        return "", 0

    def evaluate(self, job_description: str, resume_text: str) -> dict[str, object]:
        job_embedding = self.embedding_service.generate(job_description)
        resume_embedding = self.embedding_service.generate(resume_text)
        similarity = cosine_similarity(job_embedding, resume_embedding)

        analysis = self.gemini_service.analyze(job_description, resume_text)
        gemini_score = float(analysis.get("gemini_score", 50.0))
        overall_score = round((0.4 * similarity * 100.0) + (0.6 * gemini_score), 2)

        return {
            "cosine_similarity": round(similarity, 6),
            "gemini_score": gemini_score,
            "overall_score": overall_score,
            "recommendation": analysis.get("recommendation", "Review"),
            "matching_skills": analysis.get("matching_skills", []),
            "missing_skills": analysis.get("missing_skills", []),
            "strengths": analysis.get("strengths", []),
            "weaknesses": analysis.get("weaknesses", []),
            "experience_score": float(analysis.get("experience_score", 0.0)),
            "education_score": float(analysis.get("education_score", 0.0)),
            "skills_score": float(analysis.get("skills_score", 0.0)),
            "summary": str(analysis.get("summary", "")),
        }
