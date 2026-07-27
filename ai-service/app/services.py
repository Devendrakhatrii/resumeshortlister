from __future__ import annotations

import asyncio
import logging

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


async def evaluate(job_description: str, resume_text: str) -> dict[str, object]:
    """Local scoring is CPU-bound and Gemini is network-bound, so they run
    concurrently — roughly halving wall-clock per resume."""
    local_task = asyncio.to_thread(_score_sync, job_description, resume_text)
    llm_task = asyncio.to_thread(llm.analyze, job_description, resume_text)
    local, analysis = await asyncio.gather(local_task, llm_task)

    semantic: scoring.SemanticResult = local["semantic"]  # type: ignore[assignment]
    skill_report: skills.SkillReport = local["skills"]  # type: ignore[assignment]

    gemini_score = float(analysis.gemini_score) if analysis else None
    overall = fusion.fuse(semantic.score, skill_report.score, gemini_score)

    if analysis:
        recommendation = analysis.recommendation
        matching = analysis.matching_skills
        missing = analysis.missing_skills
        strengths = analysis.strengths
        weaknesses = analysis.weaknesses
        experience_score = float(analysis.experience_score)
        education_score = float(analysis.education_score)
        skills_score = float(analysis.skills_score)
        summary = analysis.summary
    else:
        # Degrade to the deterministic signals and say so, rather than presenting
        # a partial result as if the full analysis had run.
        recommendation = fusion.recommend(overall)
        matching = skill_report.matched
        missing = skill_report.missing
        strengths = []
        weaknesses = []
        experience_score = semantic.section_scores.get("experience", semantic.score)
        education_score = semantic.section_scores.get("education", semantic.score)
        skills_score = skill_report.score
        summary = (
            "AI narrative analysis was unavailable for this candidate. The score "
            "reflects semantic match and required-skill coverage only."
        )

    return {
        "semantic_score": semantic.score,
        "skill_score": skill_report.score,
        "gemini_score": gemini_score if gemini_score is not None else 0.0,
        "overall_score": overall,
        "recommendation": recommendation,
        "matching_skills": matching,
        "missing_skills": missing,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "experience_score": experience_score,
        "education_score": education_score,
        "skills_score": skills_score,
        "section_scores": semantic.section_scores,
        "required_skills": skill_report.required,
        "skills_matched": skill_report.matched,
        "skills_missing": skill_report.missing,
        "summary": summary,
        "model_version": fusion.MODEL_VERSION,
        "llm_available": analysis is not None,
    }


async def process_resume(pdf_base64: str, job_description: str) -> dict[str, object]:
    """Parse, gate, profile and score in a single call.

    One round trip instead of three, and — more importantly — the gate sits between
    parsing and scoring, so nothing unusable ever reaches a model.
    """
    text, page_count = parser.extract_from_base64(pdf_base64)

    gate = quality.check(text, page_count)
    if not gate.ok:
        raise GateRejection(gate.reason or "The document could not be evaluated.")

    profile_task = asyncio.to_thread(llm.extract_profile, text)
    evaluation_task = evaluate(job_description, text)
    profile, evaluation = await asyncio.gather(profile_task, evaluation_task)

    return {
        "page_count": page_count,
        "word_count": gate.word_count,
        "profile": profile.model_dump(),
        "evaluation": evaluation,
    }
