from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Resume Shortlisting API Service"
    api_prefix: str = ""
    frontend_origin: str = Field(default="http://localhost:3000")
    database_url: str = Field(
        default="postgresql+psycopg://resume_user:resume_password@postgres:5432/resume_shortlisting"
    )
    ai_service_url: str = Field(default="http://ai-service:8001")
    jwt_secret_key: str = Field(default="change-me-in-production")
    jwt_algorithm: str = Field(default="HS256")
    upload_dir: str = Field(default="/app/data/resumes")
    top_k: int = Field(default=20, ge=1, le=100)
    similarity_threshold: float = Field(default=0.7, ge=0.0, le=1.0)

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
