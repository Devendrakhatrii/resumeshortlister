"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-07-27
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# create_type=False: the types are created once, explicitly, below. Without this
# every create_table referencing them would emit its own CREATE TYPE and collide.
job_status = postgresql.ENUM("draft", "active", "closed", name="job_status", create_type=False)
candidate_status = postgresql.ENUM(
    "pending", "processing", "completed", "failed", name="candidate_status", create_type=False
)
delivery_status = postgresql.ENUM(
    "pending", "sent", "failed", name="delivery_status", create_type=False
)


def upgrade() -> None:
    bind = op.get_bind()
    job_status.create(bind, checkfirst=True)
    candidate_status.create(bind, checkfirst=True)
    delivery_status.create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("full_name", sa.String(255), nullable=False),
        sa.Column("company_name", sa.String(255)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "jobs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("department", sa.String(255)),
        sa.Column("location", sa.String(255)),
        sa.Column("employment_type", sa.String(64)),
        sa.Column("description_text", sa.Text(), nullable=False),
        sa.Column("jd_filename", sa.String(512)),
        sa.Column("jd_stored_path", sa.String(1024)),
        sa.Column("status", job_status, nullable=False, server_default="active"),
        sa.Column("shortlist_threshold", sa.Float(), nullable=False, server_default="70"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_jobs_user_id", "jobs", ["user_id"])

    op.create_table(
        "candidates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "job_id", sa.Integer(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("full_name", sa.String(255)),
        sa.Column("email", sa.String(255)),
        sa.Column("phone", sa.String(64)),
        sa.Column("location", sa.String(255)),
        sa.Column("linkedin_url", sa.String(512)),
        sa.Column("github_url", sa.String(512)),
        sa.Column("current_title", sa.String(255)),
        sa.Column("current_company", sa.String(255)),
        sa.Column("total_experience_years", sa.Float()),
        sa.Column("highest_education", sa.String(255)),
        sa.Column("original_filename", sa.String(512), nullable=False),
        sa.Column("stored_path", sa.String(1024), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("content_sha256", sa.String(64), nullable=False),
        sa.Column("page_count", sa.Integer()),
        sa.Column("status", candidate_status, nullable=False, server_default="pending"),
        sa.Column("failure_reason", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("job_id", "content_sha256", name="uq_candidate_job_content"),
    )
    op.create_index("ix_candidates_job_id", "candidates", ["job_id"])
    op.create_index("ix_candidates_email", "candidates", ["email"])
    op.create_index("ix_candidates_job_status", "candidates", ["job_id", "status"])

    op.create_table(
        "evaluations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "candidate_id",
            sa.Integer(),
            sa.ForeignKey("candidates.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("semantic_score", sa.Float(), server_default="0"),
        sa.Column("skill_score", sa.Float(), server_default="0"),
        sa.Column("gemini_score", sa.Float(), server_default="0"),
        sa.Column("overall_score", sa.Float(), server_default="0"),
        sa.Column("recommendation", sa.String(32), server_default="Review"),
        sa.Column("experience_score", sa.Float(), server_default="0"),
        sa.Column("education_score", sa.Float(), server_default="0"),
        sa.Column("skills_score", sa.Float(), server_default="0"),
        sa.Column("matching_skills", postgresql.JSONB(), server_default="[]"),
        sa.Column("missing_skills", postgresql.JSONB(), server_default="[]"),
        sa.Column("strengths", postgresql.JSONB(), server_default="[]"),
        sa.Column("weaknesses", postgresql.JSONB(), server_default="[]"),
        sa.Column("section_scores", postgresql.JSONB(), server_default="{}"),
        sa.Column("summary", sa.Text(), server_default=""),
        sa.Column("model_version", sa.String(64), server_default="v1"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_evaluations_candidate_id", "evaluations", ["candidate_id"])
    op.create_index("ix_evaluations_overall_score", "evaluations", ["overall_score"])
    op.create_index(
        "ix_evaluations_candidate_created", "evaluations", ["candidate_id", "created_at"]
    )

    op.create_table(
        "shortlists",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "job_id", sa.Integer(), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("threshold_used", sa.Float(), nullable=False),
        sa.Column("top_n", sa.Integer()),
        sa.Column("candidate_count", sa.Integer(), server_default="0"),
        sa.Column("passed_threshold_count", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_shortlists_job_id", "shortlists", ["job_id"])

    op.create_table(
        "shortlist_entries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "shortlist_id",
            sa.Integer(),
            sa.ForeignKey("shortlists.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "candidate_id",
            sa.Integer(),
            sa.ForeignKey("candidates.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "evaluation_id", sa.Integer(), sa.ForeignKey("evaluations.id", ondelete="SET NULL")
        ),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("score_at_selection", sa.Float(), nullable=False),
        sa.UniqueConstraint("shortlist_id", "candidate_id", name="uq_entry_shortlist_candidate"),
    )
    op.create_index("ix_shortlist_entries_shortlist_id", "shortlist_entries", ["shortlist_id"])

    op.create_table(
        "email_deliveries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "shortlist_entry_id",
            sa.Integer(),
            sa.ForeignKey("shortlist_entries.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("to_email", sa.String(255), nullable=False),
        sa.Column("subject", sa.String(512), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("status", delivery_status, nullable=False, server_default="pending"),
        sa.Column("error_message", sa.Text()),
        sa.Column("sent_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index(
        "ix_email_deliveries_entry_id", "email_deliveries", ["shortlist_entry_id"]
    )


def downgrade() -> None:
    op.drop_table("email_deliveries")
    op.drop_table("shortlist_entries")
    op.drop_table("shortlists")
    op.drop_table("evaluations")
    op.drop_table("candidates")
    op.drop_table("jobs")
    op.drop_table("users")

    bind = op.get_bind()
    delivery_status.drop(bind, checkfirst=True)
    candidate_status.drop(bind, checkfirst=True)
    job_status.drop(bind, checkfirst=True)
