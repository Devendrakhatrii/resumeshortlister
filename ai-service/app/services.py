from __future__ import annotations

import asyncio
import logging

from app.core.config import get_settings
from app.pipeline import fusion, llm, parser, quality, scoring, segmenter, skills

logger = logging.getLogger(__name__)


class GateRejection(Exception):
    """The document is not usable. Carries a reason the recruiter can act on."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def _score_sync(job_description: str, resume_text: str) -> dict[str, object]:
    chunks = segmenter.segment(resume_text)
    semantic = scoring.score_chunks(job_description, chunks)
    skill_report = skills.compare(job_description, resume_text)
    return {"semantic": semantic, "skills": skill_report, "chunk_count": len(chunks)}


def _fallback_evaluation(
    semantic: scoring.SemanticResult, skill_report: skills.SkillReport, note: str
) -> dict[str, object]:
    """Deterministic-only result, used whenever Gemini didn't run at all — either
    it was skipped (similarity too low to be worth a call) or it was unreachable.
    Degrades to the local signals and says so, rather than presenting a partial
    result as if the full analysis had run."""
    overall = fusion.fuse(semantic.score, skill_report.score, None)
    return {
        "semantic_score": semantic.score,
        "skill_score": skill_report.score,
        "gemini_score": 0.0,
        "overall_score": overall,
        "recommendation": fusion.recommend(overall),
        "matching_skills": skill_report.matched,
        "missing_skills": skill_report.missing,
        "strengths": [],
        "weaknesses": [],
        "experience_score": semantic.section_scores.get("experience", semantic.score),
        "education_score": semantic.section_scores.get("education", semantic.score),
        "skills_score": skill_report.score,
        "section_scores": semantic.section_scores,
        "required_skills": skill_report.required,
        "skills_matched": skill_report.matched,
        "skills_missing": skill_report.missing,
        "summary": note,
        "model_version": fusion.MODEL_VERSION,
        "llm_available": False,
    }


async def evaluate(job_description: str, resume_text: str) -> dict[str, object]:
    """Scoring only, for text you already know is a resume (the `/evaluate` route).
    Local scoring is CPU-bound and Gemini is network-bound, so they run
    concurrently — roughly halving wall-clock per resume."""
    local_task = asyncio.to_thread(_score_sync, job_description, resume_text)
    llm_task = asyncio.to_thread(llm.analyze, job_description, resume_text)
    local, analysis = await asyncio.gather(local_task, llm_task)

    semantic: scoring.SemanticResult = local["semantic"]  # type: ignore[assignment]
    skill_report: skills.SkillReport = local["skills"]  # type: ignore[assignment]

    if not analysis:
        return _fallback_evaluation(
            semantic,
            skill_report,
            "AI narrative analysis was unavailable for this candidate. The score "
            "reflects semantic match and required-skill coverage only.",
        )

    gemini_score = float(analysis.gemini_score)
    overall = fusion.fuse(semantic.score, skill_report.score, gemini_score)
    return {
        "semantic_score": semantic.score,
        "skill_score": skill_report.score,
        "gemini_score": gemini_score,
        "overall_score": overall,
        "recommendation": analysis.recommendation,
        "matching_skills": analysis.matching_skills,
        "missing_skills": analysis.missing_skills,
        "strengths": analysis.strengths,
        "weaknesses": analysis.weaknesses,
        "experience_score": float(analysis.experience_score),
        "education_score": float(analysis.education_score),
        "skills_score": float(analysis.skills_score),
        "section_scores": semantic.section_scores,
        "required_skills": skill_report.required,
        "skills_matched": skill_report.matched,
        "skills_missing": skill_report.missing,
        "summary": analysis.summary,
        "model_version": fusion.MODEL_VERSION,
        "llm_available": True,
    }


async def process_resume(pdf_base64: str, job_description: str) -> dict[str, object]:
    """Parse, gate, profile and score in a single call.

    Local (deterministic, no API cost) scoring runs first. Gemini — one combined
    call that classifies, extracts the profile and scores fit — only runs if that
    local similarity clears a floor. Below it, the document is either irrelevant to
    the job or not a resume at all, and either way isn't worth spending a Gemini
    call on: the free tier caps at 20 requests/day, and this is what keeps a batch
    of resumes from burning through that quota on obvious non-matches.
    """
    text, page_count = parser.extract_from_base64(pdf_base64)

    gate = quality.check(text, page_count)
    if not gate.ok:
        raise GateRejection(gate.reason or "The document could not be evaluated.")

    settings = get_settings()
    local = await asyncio.to_thread(_score_sync, job_description, text)
    semantic: scoring.SemanticResult = local["semantic"]  # type: ignore[assignment]
    skill_report: skills.SkillReport = local["skills"]  # type: ignore[assignment]

    if semantic.score < settings.min_semantic_for_llm:
        return {
            "page_count": page_count,
            "word_count": gate.word_count,
            "profile": llm.CandidateProfile().model_dump(),
            "evaluation": _fallback_evaluation(
                semantic,
                skill_report,
                "This document's similarity to the job description was too low to "
                "be worth a full AI review. The score reflects semantic match and "
                "required-skill coverage only.",
            ),
        }

    merged = await asyncio.to_thread(llm.evaluate_candidate, job_description, text)

    if merged is not None and not merged.is_resume:
        raise GateRejection(
            f"This document doesn't look like a resume: {merged.rejection_reason}"
        )

    if merged is None:
        return {
            "page_count": page_count,
            "word_count": gate.word_count,
            "profile": llm.CandidateProfile().model_dump(),
            "evaluation": _fallback_evaluation(
                semantic,
                skill_report,
                "AI narrative analysis was unavailable for this candidate. The "
                "score reflects semantic match and required-skill coverage only.",
            ),
        }

    profile = llm.CandidateProfile(
        full_name=merged.full_name,
        email=merged.email,
        phone=merged.phone,
        location=merged.location,
        linkedin_url=merged.linkedin_url,
        github_url=merged.github_url,
        current_title=merged.current_title,
        current_company=merged.current_company,
        total_experience_years=merged.total_experience_years,
        highest_education=merged.highest_education,
    )
    gemini_score = float(merged.gemini_score)
    overall = fusion.fuse(semantic.score, skill_report.score, gemini_score)
    evaluation = {
        "semantic_score": semantic.score,
        "skill_score": skill_report.score,
        "gemini_score": gemini_score,
        "overall_score": overall,
        "recommendation": merged.recommendation,
        "matching_skills": merged.matching_skills,
        "missing_skills": merged.missing_skills,
        "strengths": merged.strengths,
        "weaknesses": merged.weaknesses,
        "experience_score": float(merged.experience_score),
        "education_score": float(merged.education_score),
        "skills_score": float(merged.skills_score),
        "section_scores": semantic.section_scores,
        "required_skills": skill_report.required,
        "skills_matched": skill_report.matched,
        "skills_missing": skill_report.missing,
        "summary": merged.summary,
        "model_version": fusion.MODEL_VERSION,
        "llm_available": True,
    }

    return {
        "page_count": page_count,
        "word_count": gate.word_count,
        "profile": profile.model_dump(),
        "evaluation": evaluation,
    }
