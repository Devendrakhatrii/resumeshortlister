from __future__ import annotations

import re
from dataclasses import dataclass

from app.core.config import get_settings

# Canonical section name -> heading spellings seen in real resumes.
SECTION_PATTERNS: dict[str, list[str]] = {
    "summary": ["summary", "profile", "objective", "about me", "professional summary"],
    "experience": [
        "experience",
        "work experience",
        "employment",
        "employment history",
        "professional experience",
        "career history",
    ],
    "skills": ["skills", "technical skills", "core competencies", "technologies", "expertise"],
    "education": ["education", "academic background", "qualifications", "academics"],
    "projects": ["projects", "personal projects", "key projects", "selected projects"],
    "certifications": ["certifications", "certificates", "licenses", "courses"],
    "achievements": ["achievements", "awards", "honors", "accomplishments"],
    "publications": ["publications", "papers", "research"],
}

_HEADING_LOOKUP = {
    spelling: canonical
    for canonical, spellings in SECTION_PATTERNS.items()
    for spelling in spellings
}

# A heading is a short line, mostly letters, no trailing sentence punctuation.
_HEADING_RE = re.compile(r"^[\s#*_\-•]*([A-Za-z][A-Za-z &/'-]{2,40})[\s:*_\-]*$")


@dataclass
class Chunk:
    section: str
    text: str

    @property
    def word_count(self) -> int:
        return len(self.text.split())


def _match_heading(line: str) -> str | None:
    stripped = line.strip()
    if not stripped or len(stripped) > 60:
        return None
    match = _HEADING_RE.match(stripped)
    if not match:
        return None
    return _HEADING_LOOKUP.get(match.group(1).strip().lower())


def _split_oversized(chunk: Chunk, limit: int) -> list[Chunk]:
    """Window a long section so nothing is silently truncated by the model."""
    words = chunk.text.split()
    if len(words) <= limit:
        return [chunk]

    overlap = limit // 5  # carry context across the seam
    step = limit - overlap
    pieces: list[Chunk] = []
    for index, start in enumerate(range(0, len(words), step)):
        window = words[start : start + limit]
        if len(window) < 20 and pieces:
            break
        pieces.append(Chunk(section=f"{chunk.section}#{index + 1}", text=" ".join(window)))
    return pieces


def segment(text: str) -> list[Chunk]:
    """Split a resume into sections that each fit inside the model's token budget.

    Encoding a whole resume as one string means everything past ~380 words is
    silently dropped — and the skills section, the part that matters most for
    matching, usually sits near the bottom.
    """
    limit = get_settings().max_chunk_words
    lines = text.splitlines()

    sections: list[Chunk] = []
    current_name = "header"
    buffer: list[str] = []

    def flush() -> None:
        body = "\n".join(buffer).strip()
        if body:
            sections.append(Chunk(section=current_name, text=body))

    for line in lines:
        heading = _match_heading(line)
        if heading:
            flush()
            current_name = heading
            buffer = []
        else:
            buffer.append(line)
    flush()

    # No recognisable headings (plenty of resumes have none) -> fall back to windows.
    if len(sections) <= 1:
        sections = [Chunk(section="resume", text=text.strip())]

    chunks: list[Chunk] = []
    for section in sections:
        chunks.extend(_split_oversized(section, limit))
    return [chunk for chunk in chunks if chunk.word_count >= 5]


def condense_job_description(text: str) -> str:
    """The cross-encoder's 512-token budget covers the JD *and* the chunk together,
    so a long JD would crowd out the resume content it is being compared against."""
    words = text.split()
    limit = get_settings().max_jd_words
    if len(words) <= limit:
        return text.strip()
    return " ".join(words[:limit])
