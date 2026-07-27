from __future__ import annotations

import logging
import math
from dataclasses import dataclass

from app.core.config import get_settings
from app.pipeline.segmenter import Chunk, condense_job_description

logger = logging.getLogger(__name__)

_reranker = None


def load_reranker():
    """Loaded once at startup, not at import, so the container can report health
    while the weights download."""
    global _reranker
    if _reranker is None:
        from sentence_transformers import CrossEncoder

        settings = get_settings()
        logger.info("Loading cross-encoder %s", settings.reranker_model)
        _reranker = CrossEncoder(settings.reranker_model, max_length=512)
        logger.info("Cross-encoder ready")
    return _reranker


def _sigmoid(value: float) -> float:
    # Reranker logits are unbounded; squash to 0-1 before they become a percentage.
    return 1.0 / (1.0 + math.exp(-value))


@dataclass
class SemanticResult:
    score: float
    section_scores: dict[str, float]


def score_chunks(job_description: str, chunks: list[Chunk]) -> SemanticResult:
    if not chunks:
        return SemanticResult(score=0.0, section_scores={})

    jd = condense_job_description(job_description)
    model = load_reranker()

    pairs = [(jd, chunk.text) for chunk in chunks]
    raw = model.predict(pairs)
    scores = [_sigmoid(float(value)) * 100.0 for value in raw]

    section_scores: dict[str, float] = {}
    for chunk, score in zip(chunks, scores, strict=True):
        # Windows of one section ("experience#2") roll up under the section name.
        name = chunk.section.split("#")[0]
        section_scores[name] = max(section_scores.get(name, 0.0), round(score, 2))

    # A resume is a match if its *best* evidence is strong, but a candidate whose
    # every section is relevant should still outrank one with a single lucky hit.
    best = max(scores)
    mean = sum(scores) / len(scores)
    overall = 0.7 * best + 0.3 * mean

    return SemanticResult(score=round(overall, 2), section_scores=section_scores)
