from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Resume Shortlisting AI Service"

    google_api_key: str = Field(default="")
    gemini_text_model: str = Field(default="gemini-2.5-flash")

    # A cross-encoder reads the JD and the resume chunk together and scores the pair
    # directly, which is materially more accurate than comparing two independently
    # produced embeddings. At one pair per request there is no reason to prefer a
    # bi-encoder, whose only advantage is precomputation across a large corpus.
    reranker_model: str = Field(default="BAAI/bge-reranker-base")

    # Fusion weights. Changing these should also change MODEL_VERSION in fusion.py,
    # otherwise stored history becomes uninterpretable.
    weight_semantic: float = Field(default=0.45)
    weight_skill: float = Field(default=0.20)
    weight_gemini: float = Field(default=0.35)

    # Quality gate
    min_words: int = Field(default=50)
    min_alpha_ratio: float = Field(default=0.5)

    # Below this semantic score, a document is either irrelevant to the job or not a
    # resume at all — either way not worth spending a Gemini call on. Gemini's free
    # tier caps at 20 requests/day, and every document previously cost up to three
    # calls (classify, profile, analyse), so this gate matters for staying on budget,
    # not just latency.
    min_semantic_for_llm: float = Field(default=15.0)

    # Chunking. Kept well under the 512-token model limit once the JD is prepended.
    max_chunk_words: int = Field(default=220)
    max_jd_words: int = Field(default=250)

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
