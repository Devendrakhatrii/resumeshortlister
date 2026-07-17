from __future__ import annotations

from typing import Any

import httpx

from app.core.config import get_settings


class AIServiceClient:
    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self.settings = get_settings()
        self._client = client or httpx.AsyncClient(base_url=self.settings.ai_service_url, timeout=180.0)

    async def evaluate_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        response = await self._client.post("/evaluate", json=payload)
        response.raise_for_status()
        return response.json()

    async def generate_embedding(self, text: str) -> dict[str, Any]:
        response = await self._client.post("/generate-embedding", json={"text": text})
        response.raise_for_status()
        return response.json()

    async def close(self) -> None:
        await self._client.aclose()
