from __future__ import annotations

import re
from dataclasses import dataclass, field

from rapidfuzz import fuzz

# Deliberately deterministic: this signal exists so a rejection can be explained by
# pointing at the document, which an LLM's skill list cannot do reliably.
SKILL_LEXICON: dict[str, list[str]] = {
    "python": ["python3", "py"],
    "java": [],
    "javascript": ["js", "ecmascript"],
    "typescript": ["ts"],
    "go": ["golang"],
    "rust": [],
    "c++": ["cpp", "cplusplus"],
    "c#": ["csharp", "dotnet", ".net"],
    "php": [],
    "ruby": ["ruby on rails", "rails"],
    "kotlin": [],
    "swift": [],
    "scala": [],
    "r": [],
    "sql": [],
    "react": ["reactjs", "react.js"],
    "angular": ["angularjs"],
    "vue": ["vuejs", "vue.js"],
    "next.js": ["nextjs"],
    "node.js": ["nodejs", "node"],
    "django": [],
    "flask": [],
    "fastapi": [],
    "spring": ["spring boot", "springboot"],
    "express": ["expressjs"],
    "tailwind": ["tailwindcss"],
    "postgresql": ["postgres", "psql"],
    "mysql": ["mariadb"],
    "mongodb": ["mongo"],
    "redis": [],
    "elasticsearch": ["elastic search", "opensearch"],
    "cassandra": [],
    "dynamodb": [],
    "kafka": ["apache kafka"],
    "rabbitmq": [],
    "docker": [],
    "kubernetes": ["k8s"],
    "terraform": [],
    "ansible": [],
    "jenkins": [],
    "github actions": ["gh actions"],
    "gitlab ci": ["gitlab-ci"],
    "aws": ["amazon web services"],
    "azure": ["microsoft azure"],
    "gcp": ["google cloud", "google cloud platform"],
    "linux": ["unix"],
    "nginx": [],
    "graphql": [],
    "rest api": ["restful", "rest"],
    "grpc": [],
    "microservices": ["micro services"],
    "machine learning": ["ml"],
    "deep learning": [],
    "nlp": ["natural language processing"],
    "computer vision": ["cv"],
    "pytorch": ["torch"],
    "tensorflow": ["tf"],
    "scikit-learn": ["sklearn", "scikit learn"],
    "pandas": [],
    "numpy": [],
    "spark": ["apache spark", "pyspark"],
    "airflow": ["apache airflow"],
    "dbt": [],
    "tableau": [],
    "power bi": ["powerbi"],
    "git": [],
    "agile": ["scrum", "kanban"],
    "ci/cd": ["cicd", "continuous integration", "continuous delivery"],
    "unit testing": ["pytest", "jest", "junit"],
    "system design": ["distributed systems"],
}

_ALIAS_TO_CANONICAL: dict[str, str] = {}
for canonical, aliases in SKILL_LEXICON.items():
    _ALIAS_TO_CANONICAL[canonical] = canonical
    for alias in aliases:
        _ALIAS_TO_CANONICAL[alias] = canonical

# Longest first, so "google cloud platform" wins over "google cloud".
_SEARCH_TERMS = sorted(_ALIAS_TO_CANONICAL, key=len, reverse=True)

FUZZY_THRESHOLD = 88


@dataclass
class SkillReport:
    required: list[str] = field(default_factory=list)
    matched: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    score: float = 0.0


def _normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower())


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9+#.\-]{2,}", text))


def find_skills(text: str) -> set[str]:
    """Canonical skills that literally appear in the text."""
    haystack = _normalise(text)
    found: set[str] = set()
    for term in _SEARCH_TERMS:
        canonical = _ALIAS_TO_CANONICAL[term]
        if canonical in found:
            continue
        # Word-boundary search, escaping regex metacharacters in terms like "c++".
        if re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", haystack):
            found.add(canonical)
    return found


def _fuzzy_present(skill: str, resume_text: str, resume_tokens: set[str]) -> bool:
    """Catch near-misses that exact matching drops: 'Postgres' vs 'PostgreSQL'."""
    if len(skill) < 4 or " " in skill:
        return False
    return any(
        fuzz.ratio(skill, token) >= FUZZY_THRESHOLD
        for token in resume_tokens
        if abs(len(token) - len(skill)) <= 3
    )


def compare(job_description: str, resume_text: str) -> SkillReport:
    required = find_skills(job_description)
    if not required:
        # Nothing detectable to check against; stay neutral rather than punishing
        # the candidate for a vaguely written job description.
        return SkillReport(score=50.0)

    present = find_skills(resume_text)
    resume_tokens = _tokens(_normalise(resume_text))

    matched = {
        skill
        for skill in required
        if skill in present or _fuzzy_present(skill, resume_text, resume_tokens)
    }
    missing = required - matched

    return SkillReport(
        required=sorted(required),
        matched=sorted(matched),
        missing=sorted(missing),
        score=round(100.0 * len(matched) / len(required), 2),
    )
