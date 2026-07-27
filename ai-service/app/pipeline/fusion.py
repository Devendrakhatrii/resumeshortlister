from __future__ import annotations

from app.core.config import get_settings

# Bump whenever weights or any scoring stage changes. Stored on every evaluation
# row so historical scores stay interpretable — and auditable.
MODEL_VERSION = "v2-crossencoder"


def fuse(semantic: float, skill: float, gemini: float | None) -> float:
    """Combine the three signals into a single 0-100 score.

    Kept in one place, rather than inline arithmetic, because these weights are the
    thing that gets tuned and the thing an audit asks about.
    """
    settings = get_settings()

    if gemini is None:
        # The LLM is unavailable. Renormalise across the signals that did run
        # instead of injecting a neutral 50, which would drag every score toward
        # the middle and hide the outage.
        total = settings.weight_semantic + settings.weight_skill
        return round((settings.weight_semantic * semantic + settings.weight_skill * skill) / total, 2)

    return round(
        settings.weight_semantic * semantic
        + settings.weight_skill * skill
        + settings.weight_gemini * gemini,
        2,
    )


def recommend(overall: float) -> str:
    if overall >= 80:
        return "Strong Hire"
    if overall >= 65:
        return "Hire"
    if overall >= 45:
        return "Review"
    return "No Hire"
