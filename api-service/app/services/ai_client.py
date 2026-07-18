from __future__ import annotations

from typing import Any

import httpx

from app.core.config import get_settings


class AIServiceClient:
    def __init__(self) -> None:
        settings = get_settings()
        self._client = httpx.AsyncClient(base_url=settings.ai_service_url, timeout=180.0)

    async def extract_text(self, payload: dict[str, Any]) -> dict[str, Any]:
        response = await self._client.post("/extract-text", json=payload)
        response.raise_for_status()
        return response.json()

    async def evaluate(self, job_description: str, resume_text: str) -> dict[str, Any]:
        payload = {"job_description": job_description, "resume_text": resume_text}
        response = await self._client.post("/evaluate", json=payload)
        if response.status_code != 200:
            import logging
            logging.error("AI Service %s: %s", response.status_code, response.text)
        response.raise_for_status()
        return response.json()

    async def close(self) -> None:
        await self._client.aclose()
