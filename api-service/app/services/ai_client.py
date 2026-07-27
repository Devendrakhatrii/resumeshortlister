from __future__ import annotations

import base64
import logging
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class AIServiceError(Exception):
    """Transport or server-side failure. Retryable."""


class DocumentRejected(Exception):
    """The AI service refused the document (422) with an actionable reason.
    Never retried — the file will not improve on a second attempt."""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class AIServiceClient:
    """Synchronous by design: the worker is sync, and sharing one client type
    across the API and the worker keeps a single code path."""

    def __init__(self, timeout: float = 300.0) -> None:
        settings = get_settings()
        self._client = httpx.Client(base_url=settings.ai_service_url, timeout=timeout)

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = self._client.post(path, json=payload)
        except httpx.HTTPError as exc:
            raise AIServiceError(f"AI service unreachable: {exc}") from exc

        if response.status_code == 422:
            detail = "The document could not be evaluated."
            try:
                detail = response.json().get("detail", detail)
            except ValueError:
                pass
            raise DocumentRejected(str(detail))

        if response.status_code >= 400:
            logger.error("AI service %s on %s: %s", response.status_code, path, response.text[:500])
            raise AIServiceError(f"AI service returned {response.status_code}")

        return response.json()

    def process_resume(self, pdf_bytes: bytes, job_description: str) -> dict[str, Any]:
        return self._post(
            "/process-resume",
            {
                "pdf_base64": base64.b64encode(pdf_bytes).decode("utf-8"),
                "job_description": job_description,
            },
        )

    def extract_text(self, pdf_bytes: bytes) -> dict[str, Any]:
        return self._post(
            "/extract-text", {"pdf_base64": base64.b64encode(pdf_bytes).decode("utf-8")}
        )

    def close(self) -> None:
        self._client.close()


_client: AIServiceClient | None = None


def get_ai_client() -> AIServiceClient:
    global _client
    if _client is None:
        _client = AIServiceClient()
    return _client
