# Resume Shortlisting — Specification

Multi-resume shortlisting for recruiters: create a job, bulk-upload resumes, let the AI
pipeline score them, filter by threshold, pick a final top-N, notify the selected candidates
by email. All prior analysis stays queryable as history.

## 1. Decisions

| Area | Decision | Why |
|---|---|---|
| Tenancy | Per-recruiter isolation | Every job carries `user_id`. Widens to orgs later without a data migration. |
| Processing | Redis + RQ worker | A 50-resume batch is minutes of ML work. Survives restarts, retries on failure, bounded concurrency. |
| Email | SMTP via `aiosmtplib`, Mailpit in dev | Nothing real is delivered in development; production swaps host/port only. |
| Storage | Local volume, content-addressed | No S3 dependency. Path is an implementation detail behind a streaming endpoint. |
| Auth | JWT bearer, recruiters only | Candidates never log in — they only receive email. |

Stack is unchanged: Next.js 15 / React 19 / Tailwind / recharts, FastAPI ×2, Postgres,
Redis, sentence-transformers, Gemini, Docker Compose.

## 2. Services

```
                    ┌──────────────┐
                    │   frontend   │  Next.js 15 (App Router)
                    └──────┬───────┘
                           │ JWT bearer
                    ┌──────▼───────┐
                    │ api-service  │  auth, jobs, candidates, shortlists, files
                    └──┬────────┬──┘
              enqueue  │        │  read/write
                　　　  │        │
              ┌────────▼──┐  ┌──▼─────────┐
              │   redis   │  │  postgres  │
              └────────┬──┘  └──▲─────────┘
                       │        │
                 ┌─────▼────────┴──┐
                 │     worker      │  same image as api-service, `rq worker`
                 └────────┬────────┘
                          │ HTTP
                 ┌────────▼────────┐      ┌──────────┐
                 │   ai-service    │      │ mailpit  │  SMTP sink (dev)
                 └─────────────────┘      └──────────┘
```

The worker reuses the api-service image with a different command — no third Dockerfile,
and it shares models/config by construction.

## 3. Data model

```
users ──< jobs ──< candidates ──< evaluations
                │
                └─< shortlists ──< shortlist_entries ──< email_deliveries
```

**users** — `id, email (uniq), password_hash, full_name, created_at`

**jobs** — `id, user_id→users, title, department, location, employment_type,
description_text, jd_filename, jd_stored_path, status (draft|active|closed),
shortlist_threshold (default 70.0), created_at, updated_at`

**candidates** — one uploaded resume.
- identity: `id, job_id→jobs`
- extracted profile: `full_name, email, phone, location, linkedin_url, github_url,
  current_title, current_company, total_experience_years, highest_education`
- file: `original_filename, stored_path, file_size, page_count, content_sha256`
- state: `status (pending|processing|completed|failed), failure_reason, created_at`
- `UNIQUE (job_id, content_sha256)` — re-uploading the same PDF to one job is a no-op.

**evaluations** — append-only; a re-run inserts a new row, never updates.
`id, candidate_id→candidates, semantic_score, skill_score, gemini_score, overall_score,
recommendation, experience_score, education_score, skills_score, matching_skills (JSONB),
missing_skills (JSONB), strengths (JSONB), weaknesses (JSONB), section_scores (JSONB),
summary, model_version, created_at`

`model_version` records which scoring configuration produced the row. Without it, history
becomes uninterpretable the first time weights change.

**shortlists** — a recruiter's decision, frozen at a point in time.
`id, job_id→jobs, name, threshold_used, top_n, candidate_count, created_at`

**shortlist_entries** — `id, shortlist_id, candidate_id, rank, score_at_selection,
evaluation_id→evaluations`

Scores are **copied in**, not joined live. A shortlist must still show what the recruiter
saw when they made the call, even after a re-evaluation changes the current score.

**email_deliveries** — `id, shortlist_entry_id, to_email, subject, body, status
(pending|sent|failed), error_message, sent_at, created_at`

## 4. Scoring pipeline

Per resume, inside the worker:

```
1. PARSE      PDF → text, page_count                      (ai-service /process-resume)
2. GATE       empty / <50 words / <50% alpha → fail fast with a specific reason
3. PROFILE    Gemini structured → name, email, phone, links, current role, years
4. SEGMENT    split into sections, each under the token cap
5. SCORE      4a cross-encoder per chunk → semantic
              4b rapidfuzz skill overlap → skill
              4c Gemini structured analysis → reasoning
6. FUSE       0.45·semantic + 0.20·skill + 0.35·gemini → overall 0–100
```

Stages 5a/5b/5c are independent and run concurrently. Weights and calibration live in one
`fusion.py` so history stays interpretable and the numbers stay tunable.

Gate failures set `status=failed` with `failure_reason` and never produce an evaluation —
this is the structural fix for empty/scanned PDFs scoring ~34%.

## 5. Shortlisting

Two deliberately separate steps, because they answer different questions.

**Threshold** — "who is qualified?" A score cutoff on the job (`shortlist_threshold`),
adjustable live in the UI. Answers a quality question, and the count falls out of it.

**Top-N** — "how many can I actually interview?" Applied *after* the threshold, ranked by
`overall_score` descending. Answers a capacity question.

Collapsing these into one control loses information: "12 passed, I'm interviewing 5" and
"5 passed" are very different situations, and only the first tells the recruiter they are
leaving qualified people on the table. The UI shows both counts.

Creating a shortlist snapshots the selected candidates into `shortlist_entries`. Shortlists
are immutable once notified.

## 6. API surface

All routes except `/auth/*` and `/health` require `Authorization: Bearer <jwt>`.
Every job-scoped route verifies `job.user_id == current_user.id` → 404 if not (not 403,
which would leak existence).

```
POST   /auth/register              → token
POST   /auth/login                 → token
GET    /auth/me

GET    /jobs                       list + candidate/shortlist counts
POST   /jobs                       multipart: fields + optional jd_pdf
GET    /jobs/{id}                  detail + pipeline progress counts
PATCH  /jobs/{id}                  title, status, shortlist_threshold
DELETE /jobs/{id}

POST   /jobs/{id}/resumes          multipart, many files → enqueues, returns accepted/skipped
GET    /jobs/{id}/candidates       ?status=&min_score=&sort=&limit=&offset=
GET    /candidates/{id}            profile + latest evaluation
GET    /candidates/{id}/file       inline PDF stream (preview)
GET    /candidates/{id}/evaluations  full history
POST   /candidates/{id}/reevaluate
DELETE /candidates/{id}

POST   /jobs/{id}/shortlist/preview  {threshold, top_n} → who would be selected, no writes
POST   /jobs/{id}/shortlist          {threshold, top_n, name} → creates snapshot
GET    /jobs/{id}/shortlists
GET    /shortlists/{id}
POST   /shortlists/{id}/notify       {subject, body_template} → enqueues emails
GET    /shortlists/{id}/deliveries

GET    /dashboard/stats            totals, recent jobs, score distribution
```

`ai-service` (internal, not browser-facing):
```
POST /process-resume   {pdf_base64, job_description} → gate + profile + scores in one call
POST /extract-profile  {resume_text}
POST /evaluate         {job_description, resume_text}
GET  /health
```

## 7. Frontend

```
/login, /register          public
/dashboard                 stats, score distribution, recent jobs
/jobs/new                  create job (JD text or PDF)
/jobs/[id]                 overview · bulk upload · candidate table · live threshold
/jobs/[id]/shortlist       threshold + top-N → preview → create → notify
/jobs/[id]/history         past shortlists and their delivery status
/candidates/[id]           split view: PDF preview | analysis
```

Candidate table columns: rank, name, current title, overall score, recommendation, status,
above/below threshold. Sortable, filterable, with a threshold slider that re-filters
client-side against already-loaded scores.

PDF preview is an `<iframe>` against `/candidates/{id}/file`, which streams with
`Content-Disposition: inline` and a short-lived signed token (the browser cannot attach an
`Authorization` header to an iframe request).

## 8. Email

Template variables: `{{candidate_name}}, {{job_title}}, {{company}}, {{recruiter_name}}`.
Rendered per recipient, stored in `email_deliveries.body` before sending — so there is a
record of exactly what each candidate received.

Sending is enqueued to RQ, one job per recipient, so a single bad address cannot fail a
batch. Delivery status is polled by the UI.

## 9. Out of scope

Candidate logins, interview scheduling, resume parsing beyond the listed profile fields,
multi-org, SSO, S3, webhooks.

## 10. Known items carried forward

- PyMuPDF is AGPL-3.0 — commercial deployment needs an Artifex licence or a `pypdfium2` swap.
- `api-service/Dockerfile` referenced a non-existent `alembic/` directory; this spec creates it.
- Automated candidate ranking is regulated (NYC LL144, EU AI Act). `evaluations` is
  append-only with `model_version` precisely so an audit trail exists.
