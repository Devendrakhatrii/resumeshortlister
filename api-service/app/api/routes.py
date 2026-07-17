from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import (
    DashboardSummaryResponse,
    EvaluationResultsResponse,
    EvaluationTriggerResponse,
    JobCreate,
    JobRead,
    JobUpdate,
    ResumeRead,
    ResumeUploadResult,
)
from app.services.dashboard_service import DashboardService
from app.services.evaluation_service import EvaluationService
from app.services.job_service import JobService
from app.services.resume_service import ResumeService

router = APIRouter()


def _job_or_404(job_service: JobService, job_id: int):
    job = job_service.get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


def _resume_or_404(resume_service: ResumeService, resume_id: int):
    resume = resume_service.get_resume(resume_id)
    if resume is None:
        raise HTTPException(status_code=404, detail="Resume not found")
    return resume


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/dashboard/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(db: Session = Depends(get_db)):
    return DashboardService(db).summary()


@router.post("/jobs", response_model=JobRead, status_code=201)
def create_job(payload: JobCreate, db: Session = Depends(get_db)):
    service = JobService(db)
    job = service.create_job(payload)
    db.commit()
    db.refresh(job)
    return job


@router.get("/jobs", response_model=list[JobRead])
def list_jobs(db: Session = Depends(get_db)):
    return JobService(db).list_jobs()


@router.get("/jobs/{job_id}", response_model=JobRead)
def get_job(job_id: int, db: Session = Depends(get_db)):
    return _job_or_404(JobService(db), job_id)


@router.put("/jobs/{job_id}", response_model=JobRead)
def update_job(job_id: int, payload: JobUpdate, db: Session = Depends(get_db)):
    service = JobService(db)
    job = service.update_job(job_id, payload)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    db.commit()
    db.refresh(job)
    return job


@router.delete("/jobs/{job_id}")
def delete_job(job_id: int, db: Session = Depends(get_db)):
    deleted = JobService(db).delete_job(job_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Job not found")
    db.commit()
    return JSONResponse({"deleted": True})


@router.post("/jobs/{job_id}/upload-resumes", response_model=ResumeUploadResult)
async def upload_resumes(
    job_id: int,
    candidate_name: str = Form(...),
    email: str | None = Form(default=None),
    phone: str | None = Form(default=None),
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    _job_or_404(JobService(db), job_id)
    service = ResumeService(db)

    created = []
    skipped: list[str] = []
    for upload in files:
        if upload.content_type != "application/pdf":
            skipped.append(upload.filename or "unknown-file")
            continue
        resume = await service.store_resume(
            job_id=job_id,
            candidate_name=candidate_name,
            email=email,
            phone=phone,
            pdf_file=upload,
        )
        created.append(resume)

    db.commit()
    for resume in created:
        db.refresh(resume)
    return ResumeUploadResult(job_id=job_id, created=created, skipped=skipped)


@router.get("/resume/{resume_id}", response_model=ResumeRead)
def get_resume(resume_id: int, db: Session = Depends(get_db)):
    return _resume_or_404(ResumeService(db), resume_id)


@router.delete("/resume/{resume_id}")
def delete_resume(resume_id: int, db: Session = Depends(get_db)):
    deleted = ResumeService(db).delete_resume(resume_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Resume not found")
    db.commit()
    return JSONResponse({"deleted": True})


@router.post("/jobs/{job_id}/evaluate", response_model=EvaluationTriggerResponse)
async def evaluate_job(job_id: int, db: Session = Depends(get_db)):
    service = EvaluationService(db)
    try:
        result = await service.evaluate_job(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    db.commit()
    return EvaluationTriggerResponse(job_id=job_id, **result)


@router.get("/jobs/{job_id}/results", response_model=EvaluationResultsResponse)
def get_results(job_id: int, db: Session = Depends(get_db)):
    job = _job_or_404(JobService(db), job_id)
    results = EvaluationService(db).get_results(job_id)
    return EvaluationResultsResponse(job=job, results=results)
