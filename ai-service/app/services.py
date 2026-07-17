from __future__ import annotations

import base64
import json
from dataclasses import dataclass
from dataclasses import field

import fitz
import numpy as np
from google import genai
from google.genai import types
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import get_settings


class PDFParser:
    def extract_text_from_path(self, pdf_path: str) -> tuple[str, int]:
        document = fitz.open(pdf_path)
        pages = []
        for page in document:
            pages.append(page.get_text("text"))
        text = "\n".join(pages).strip()
        return text, len(document)

    def extract_text_from_bytes(self, pdf_bytes: bytes) -> tuple[str, int]:
        document = fitz.open(stream=pdf_bytes, filetype="pdf")
        pages = []
        for page in document:
            pages.append(page.get_text("text"))
        text = "\n".join(pages).strip()
        return text, len(document)


class EmbeddingService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = genai.Client(api_key=self.settings.google_api_key)

    def generate_embedding(self, text: str) -> list[float]:
        response = self.client.models.embed_content(
            model=self.settings.gemini_embedding_model,
            contents=text,
            config=types.EmbedContentConfig(task_type="retrieval_document"),
        )
        return [float(value) for value in response.embeddings[0].values]


class SimilarityService:
    @staticmethod
    def rank(query_embedding: list[float], document_embeddings: list[list[float]]) -> list[tuple[int, float]]:
        if not document_embeddings:
            return []
        query = np.asarray([query_embedding], dtype=np.float32)
        documents = np.asarray(document_embeddings, dtype=np.float32)
        scores = cosine_similarity(query, documents)[0]
        indexed = list(enumerate(scores.tolist()))
        indexed.sort(key=lambda item: item[1], reverse=True)
        return indexed


class GeminiService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = genai.Client(api_key=self.settings.google_api_key)

    def analyze(self, job: dict[str, object], resume: dict[str, object]) -> dict[str, object]:
        prompt = f"""
You are evaluating a candidate resume against a job description.

Job title: {job.get('title')}
Job description: {job.get('description')}

Resume text:
{resume.get('parsed_text') or ''}

Return JSON with keys: gemini_score, recommendation, matching_skills, missing_skills,
strengths, weaknesses, experience_score, education_score, skills_score, summary.
Scores must be on a 0 to 100 scale.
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

        recommendation = str(analysis.get("recommendation", "Review"))
        normalized_recommendation = {
            "strong hire": "Strong Hire",
            "hire": "Hire",
            "review": "Review",
            "no hire": "No Hire",
            "strong_hire": "Strong Hire",
            "no_hire": "No Hire",
        }.get(recommendation.strip().lower().replace("-", " "), "Review")

        analysis["recommendation"] = normalized_recommendation
        analysis.setdefault("matching_skills", [])
        analysis.setdefault("missing_skills", [])
        analysis.setdefault("strengths", [])
        analysis.setdefault("weaknesses", [])
        analysis.setdefault("experience_score", 50.0)
        analysis.setdefault("education_score", 50.0)
        analysis.setdefault("skills_score", 50.0)
        analysis.setdefault("summary", text)
        return analysis


@dataclass(slots=True)
class EvaluationService:
    pdf_parser: PDFParser = field(default_factory=PDFParser)
    embedding_service: EmbeddingService = field(default_factory=EmbeddingService)
    similarity_service: SimilarityService = field(default_factory=SimilarityService)
    gemini_service: GeminiService = field(default_factory=GeminiService)

    def extract_text(self, payload: dict[str, object]) -> tuple[str, int]:
        pdf_path = payload.get("pdf_path")
        pdf_base64 = payload.get("pdf_base64")
        if isinstance(pdf_path, str) and pdf_path:
            return self.pdf_parser.extract_text_from_path(pdf_path)
        if isinstance(pdf_base64, str) and pdf_base64:
            return self.pdf_parser.extract_text_from_bytes(base64.b64decode(pdf_base64))
        return "", 0

    def generate_embedding(self, text: str) -> list[float]:
        return self.embedding_service.generate_embedding(text)

    def rank_candidates(self, query_embedding: list[float], document_embeddings: list[list[float]]) -> list[tuple[int, float]]:
        return self.similarity_service.rank(query_embedding, document_embeddings)

    def evaluate(self, request: dict[str, object]) -> list[dict[str, object]]:
        job = request["job"]
        resumes = request["resumes"]
        top_k = int(request.get("top_k", 20))
        similarity_threshold = float(request.get("similarity_threshold", 0.7))

        job_embedding = job.get("embedding")
        if not isinstance(job_embedding, list) or not job_embedding:
            job_text = f"{job.get('title', '')}\n{job.get('description', '')}"
            job_embedding = self.generate_embedding(job_text)

        resume_embeddings: list[list[float]] = []
        normalized_resumes: list[dict[str, object]] = []
        for resume in resumes:
            embedding = resume.get("embedding")
            if not isinstance(embedding, list) or not embedding:
                parsed_text = str(resume.get("parsed_text") or "")
                embedding = self.generate_embedding(parsed_text or str(resume.get("candidate_name", "")))
            resume_embeddings.append(embedding)
            normalized_resumes.append({**resume, "embedding": embedding})

        ranked = self.rank_candidates(job_embedding, resume_embeddings)
        shortlisted = [item for item in ranked if item[1] >= similarity_threshold][:top_k]
        shortlisted_indices = {index for index, _ in shortlisted}

        results: list[dict[str, object]] = []
        for index, similarity_score in ranked:
            if index not in shortlisted_indices:
                continue
            resume = normalized_resumes[index]
            analysis = self.gemini_service.analyze(job, resume)
            gemini_score = float(analysis.get("gemini_score", 50.0))
            overall_score = round((0.4 * similarity_score * 100.0) + (0.6 * gemini_score), 2)
            results.append(
                {
                    "resume_id": int(resume["id"]),
                    "cosine_similarity": round(float(similarity_score), 6),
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
            )

        results.sort(key=lambda item: (item["overall_score"], item["gemini_score"], item["cosine_similarity"]), reverse=True)
        return results
