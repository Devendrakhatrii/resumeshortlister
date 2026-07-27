from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Resume Shortlisting API Service"

    # Infrastructure
    database_url: str = Field(
        default="postgresql+psycopg://resume_user:resume_password@postgres:5432/resume_shortlisting"
    )
    redis_url: str = Field(default="redis://redis:6379/0")
    ai_service_url: str = Field(default="http://ai-service:8001")
    frontend_origin: str = Field(default="http://localhost:3000")

    # Auth
    jwt_secret_key: str = Field(default="change-me-in-production")
    jwt_algorithm: str = Field(default="HS256")
    access_token_expire_minutes: int = Field(default=60 * 12)
    # Short-lived token used only for inline PDF preview: the browser cannot attach
    # an Authorization header to an <iframe> request.
    file_token_expire_minutes: int = Field(default=10)

    # Uploads
    upload_dir: str = Field(default="/app/data/resumes")
    max_upload_mb: int = Field(default=10, ge=1, le=100)

    # Shortlisting default, overridable per job
    shortlist_threshold: float = Field(default=70.0, ge=0.0, le=100.0)

    # Email
    smtp_host: str = Field(default="mailpit")
    smtp_port: int = Field(default=1025)
    smtp_username: str = Field(default="")
    smtp_password: str = Field(default="")
    smtp_use_tls: bool = Field(default=False)
    email_from: str = Field(default="recruiting@example.com")
    email_from_name: str = Field(default="Recruiting Team")

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
