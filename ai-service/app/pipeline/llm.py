from __future__ import annotations

import logging
import time
from functools import lru_cache

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.core.config import get_settings

logger = logging.getLogger(__name__)

RECOMMENDATIONS = ("Strong Hire", "Hire", "Review", "No Hire")


class CandidateProfile(BaseModel):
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


class ResumeAnalysis(BaseModel):
    gemini_score: int = Field(ge=0, le=100)
    recommendation: str
    matching_skills: list[str]
    missing_skills: list[str]
    strengths: list[str]
    weaknesses: list[str]
    experience_score: int = Field(ge=0, le=100)
    education_score: int = Field(ge=0, le=100)
    skills_score: int = Field(ge=0, le=100)
    summary: str


@lru_cache(maxsize=1)
def get_client() -> genai.Client:
    return genai.Client(api_key=get_settings().google_api_key)


def _generate(prompt: str, schema: type[BaseModel], attempts: int = 3) -> BaseModel | None:
    """response_schema constrains the decoder, so malformed JSON is structurally
    impossible. That removes the old parse-failure path which silently substituted
    a score of 50."""
    settings = get_settings()
    delay = 1.0
    for attempt in range(1, attempts + 1):
        try:
            response = get_client().models.generate_content(
                model=settings.gemini_text_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema,
                    temperature=0.2,
                ),
            )
            parsed = response.parsed
            if isinstance(parsed, schema):
                return parsed
            logger.warning("Gemini returned no parsed payload on attempt %s", attempt)
        except Exception as exc:  # noqa: BLE001 - transient API failures
            logger.warning("Gemini call failed (attempt %s/%s): %s", attempt, attempts, exc)
        if attempt < attempts:
            time.sleep(delay)
            delay *= 2
    return None


def extract_profile(resume_text: str) -> CandidateProfile:
    prompt = f"""
Extract the candidate's personal and professional details from the resume below.

Rules:
- Copy values verbatim from the resume. Never invent or infer a missing value.
- Use null for anything not present in the document.
- total_experience_years: total professional experience as a number, e.g. 5.5.
- highest_education: the highest qualification, e.g. "B.Tech Computer Science".

Resume:
{resume_text[:20000]}
""".strip()

    profile = _generate(prompt, CandidateProfile)
    return profile if isinstance(profile, CandidateProfile) else CandidateProfile()


def analyze(job_description: str, resume_text: str) -> ResumeAnalysis | None:
    """Returns None when the model is unreachable. The caller must treat that as a
    failure rather than substituting a neutral score."""
    prompt = f"""
You are an expert recruiter evaluating a candidate against a job description.
Judge only on the evidence in the resume. Do not assume unstated experience.

Job Description:
{job_description[:20000]}

Resume:
{resume_text[:20000]}

Score the candidate:
- gemini_score: overall fit, 0-100
- recommendation: exactly one of "Strong Hire", "Hire", "Review", "No Hire"
- matching_skills: skills required by the job that the resume evidences
- missing_skills: skills required by the job that the resume does not evidence
- strengths / weaknesses: specific to this role, grounded in the resume
- experience_score / education_score / skills_score: 0-100 each
- summary: 2-3 sentences on overall fit
""".strip()

    analysis = _generate(prompt, ResumeAnalysis)
    if not isinstance(analysis, ResumeAnalysis):
        return None

    normalised = analysis.recommendation.strip().lower().replace("-", " ").replace("_", " ")
    analysis.recommendation = {
        "strong hire": "Strong Hire",
        "hire": "Hire",
        "review": "Review",
        "no hire": "No Hire",
    }.get(normalised, "Review")
    return analysis
