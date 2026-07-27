from __future__ import annotations

from dataclasses import dataclass

from app.core.config import get_settings


@dataclass(frozen=True)
class GateResult:
    ok: bool
    reason: str | None = None
    word_count: int = 0


def check(text: str, page_count: int = 0) -> GateResult:
    """Decide whether a document is usable *before* any model runs.

    This is the structural fix for empty and scanned PDFs: without it, an empty
    string still produces a real embedding and a mid-range LLM guess, and the
    recruiter sees a confident score for a document containing nothing.
    """
    settings = get_settings()
    stripped = text.strip()

    if not stripped:
        detail = (
            "No text could be extracted. If this is a scanned or photographed resume, "
            "the pages are images and need OCR before they can be evaluated."
        )
        return GateResult(ok=False, reason=detail)

    words = stripped.split()
    if len(words) < settings.min_words:
        return GateResult(
            ok=False,
            reason=(
                f"Only {len(words)} words were extracted across {page_count} page(s) — "
                "too little content to evaluate. The file may be mostly images."
            ),
            word_count=len(words),
        )

    alpha = sum(character.isalpha() for character in stripped)
    if alpha / len(stripped) < settings.min_alpha_ratio:
        return GateResult(
            ok=False,
            reason="The document is mostly symbols or numbers rather than readable text.",
            word_count=len(words),
        )

    return GateResult(ok=True, word_count=len(words))
