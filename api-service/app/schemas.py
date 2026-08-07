from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import CandidateStatus, DeliveryStatus, JobStatus


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------------------------- auth


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)
    company_name: str | None = Field(default=None, max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(ORMModel):
    id: int
    email: str
    full_name: str
    company_name: str | None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --------------------------------------------------------------------------- jobs


class JobUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    department: str | None = Field(default=None, max_length=255)
    location: str | None = Field(default=None, max_length=255)
    employment_type: str | None = Field(default=None, max_length=64)
    description_text: str | None = None
    status: JobStatus | None = None
    shortlist_threshold: float | None = Field(default=None, ge=0, le=100)


class PipelineCounts(BaseModel):
    total: int = 0
    pending: int = 0
    processing: int = 0
    completed: int = 0
    failed: int = 0

    @property
    def is_settled(self) -> bool:
        return self.pending == 0 and self.processing == 0


class JobOut(ORMModel):
    id: int
    title: str
    department: str | None
    location: str | None
    employment_type: str | None
    status: JobStatus
    shortlist_threshold: float
    jd_filename: str | None
    created_at: datetime
    updated_at: datetime


class JobListItem(JobOut):
    candidate_count: int = 0
    completed_count: int = 0
    above_threshold_count: int = 0
    shortlist_count: int = 0


class JobDetail(JobOut):
    description_text: str
    counts: PipelineCounts
    above_threshold_count: int = 0
    shortlist_count: int = 0


# --------------------------------------------------------------------- candidates


class EvaluationOut(ORMModel):
    id: int
    semantic_score: float
    skill_score: float
    gemini_score: float
    overall_score: float
    recommendation: str
    experience_score: float
    education_score: float
    skills_score: float
    matching_skills: list[str]
    missing_skills: list[str]
    strengths: list[str]
    weaknesses: list[str]
    section_scores: dict[str, float]
    summary: str
    model_version: str
    llm_available: bool
    created_at: datetime


class CandidateOut(ORMModel):
    id: int
    job_id: int
    full_name: str | None
    email: str | None
    phone: str | None
    location: str | None
    linkedin_url: str | None
    github_url: str | None
    current_title: str | None
    current_company: str | None
    total_experience_years: float | None
    highest_education: str | None
    original_filename: str
    file_size: int
    page_count: int | None
    status: CandidateStatus
    failure_reason: str | None
    created_at: datetime


class CandidateListItem(CandidateOut):
    overall_score: float | None = None
    recommendation: str | None = None
    evaluated_at: datetime | None = None
    above_threshold: bool = False
    llm_available: bool | None = None


class CandidateDetail(CandidateOut):
    job_title: str
    shortlist_threshold: float
    latest_evaluation: EvaluationOut | None = None


class UploadRejection(BaseModel):
    filename: str
    reason: str


class UploadResult(BaseModel):
    accepted: list[CandidateOut]
    rejected: list[UploadRejection]
    queued: int


# --------------------------------------------------------------------- shortlists


class ShortlistPreviewRequest(BaseModel):
    # Two separate controls on purpose: the threshold answers "who is qualified?",
    # top_n answers "how many can I interview?". Collapsing them hides the gap.
    threshold: float = Field(ge=0, le=100)
    top_n: int | None = Field(default=None, ge=1, le=1000)


class ShortlistCreateRequest(ShortlistPreviewRequest):
    name: str = Field(min_length=1, max_length=255)


class ShortlistCandidate(BaseModel):
    rank: int
    candidate_id: int
    full_name: str | None
    email: str | None
    current_title: str | None
    overall_score: float
    recommendation: str
    has_email: bool


class ShortlistPreview(BaseModel):
    threshold: float
    top_n: int | None
    evaluated_count: int
    passed_threshold_count: int
    selected_count: int
    # Surfaced deliberately: "12 qualified, interviewing 5" is a different situation
    # from "5 qualified", and only the first tells the recruiter what they are leaving behind.
    excluded_by_top_n: int
    excluded_by_missing_email: int
    candidates: list[ShortlistCandidate]


class ShortlistEntryOut(BaseModel):
    id: int
    rank: int
    candidate_id: int
    full_name: str | None
    email: str | None
    current_title: str | None
    score_at_selection: float
    delivery_status: DeliveryStatus | None = None
    delivery_error: str | None = None
    sent_at: datetime | None = None


class ShortlistOut(ORMModel):
    id: int
    job_id: int
    name: str
    threshold_used: float
    top_n: int | None
    candidate_count: int
    passed_threshold_count: int
    created_at: datetime


class ShortlistDetail(ShortlistOut):
    job_title: str
    entries: list[ShortlistEntryOut]
    notified_count: int = 0


class NotifyRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=512)
    body_template: str = Field(min_length=1)


class NotifyResult(BaseModel):
    queued: int
    skipped: list[UploadRejection]


class DeliveryOut(ORMModel):
    id: int
    to_email: str
    subject: str
    status: DeliveryStatus
    error_message: str | None
    sent_at: datetime | None
    created_at: datetime


# ---------------------------------------------------------------------- dashboard


class ScoreBucket(BaseModel):
    label: str
    count: int


class DashboardStats(BaseModel):
    total_jobs: int
    active_jobs: int
    total_candidates: int
    evaluated_candidates: int
    failed_candidates: int
    shortlisted_candidates: int
    emails_sent: int
    average_score: float | None
    score_distribution: list[ScoreBucket]
    recent_jobs: list[JobListItem]
