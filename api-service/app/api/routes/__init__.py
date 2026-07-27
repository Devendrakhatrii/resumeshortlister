from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import auth, candidates, dashboard, jobs, shortlists

router = APIRouter()
router.include_router(auth.router)
router.include_router(jobs.router)
router.include_router(candidates.router)
router.include_router(shortlists.router)
router.include_router(dashboard.router)


@router.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}
