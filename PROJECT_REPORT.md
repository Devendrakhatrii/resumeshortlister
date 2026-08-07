# AI-Powered Resume Shortlisting System — Final Project Report

**Author:** Devendra Khatri
**Date:** August 2026

---

## Abstract

Recruiters screening a stack of resumes against a single job description repeat the same
judgment call dozens of times: does this candidate's experience actually match what the
role needs? This project automates that first pass. A recruiter creates a job, bulk-uploads
resume PDFs, and the system extracts each candidate's profile, scores them against the job
description using three independent signals, and ranks them. The recruiter sets a quality
threshold and a top-N capacity limit, previews the resulting shortlist before committing,
and emails the selected candidates — with every analysis and every shortlist decision kept
as queryable history. The system is implemented as three independently deployable services
(a Next.js frontend, a FastAPI application service, and a FastAPI ML scoring service) behind
Docker Compose, backed by PostgreSQL and Redis.

---

## 1. Introduction

### 1.1 Problem Statement

Manual resume screening does not scale with applicant volume, and a recruiter's judgment on
matching a resume to a job description is time-consuming to apply consistently across dozens
or hundreds of candidates. A useful automated screen must do more than keyword-match: it
needs to distinguish "5 years of Python" from "mentioned Python once," extract enough of a
candidate's profile to be useful without human re-entry, and leave a paper trail that
justifies why a candidate was or was not advanced — a requirement that is now also a legal
one in several jurisdictions.

### 1.2 Objectives

- Let a recruiter create a job (from typed text or an uploaded PDF) and bulk-upload resumes
  against it in one batch.
- Automatically extract each candidate's profile (name, contact details, current role,
  experience, education) from unstructured resume text.
- Score each resume against the job description using more than one independent signal, so
  the score is not a single model's opinion.
- Let the recruiter separately control *quality* (a score threshold) and *capacity* (how many
  of the qualified candidates to actually take forward), and preview the outcome before
  committing to it.
- Notify the shortlisted candidates by email, with a durable record of exactly what was sent.
- Keep every analysis and every shortlisting decision as history, since the score behind a
  decision may need to be reconstructed after the scoring model changes.

### 1.3 Scope

In scope: recruiter accounts, job and resume management, the scoring pipeline, threshold/
top-N shortlisting, email notification, and history. Explicitly out of scope: candidate
logins, interview scheduling, multi-organisation tenancy, SSO, and OCR for scanned/image-only
resumes (see [§7](#7-limitations-and-known-issues)).

---

## 2. System Architecture

The system is split into three services rather than one monolith, for a reason specific to
this project's dependencies rather than as a default choice:

```
                        ┌──────────────┐
                        │   frontend   │  Next.js 15 · React 19 · port 3000
                        └──────┬───────┘
                               │ JWT bearer
                        ┌──────▼───────┐
                        │ api-service  │  FastAPI · port 8000
                        │  the only    │  owns auth, data, files
                        │ browser-     │
                        │ facing API   │
                        └──┬────────┬──┘
                  enqueue  │        │  read / write
                           │        │
                  ┌────────▼──┐  ┌──▼─────────┐
                  │   redis   │  │  postgres  │
                  └────────┬──┘  └──▲─────────┘
                           │        │
                    ┌──────▼────────┴──┐
                    │      worker      │  same image as api-service
                    │  processes one   │  command: python -m app.worker.main
                    │  resume at a time│
                    └────────┬─────────┘
                             │ HTTP (internal only)
                    ┌────────▼────────┐        ┌──────────┐
                    │   ai-service    │        │ mailpit  │  SMTP sink
                    │ FastAPI · 8001  │        │  · 8025  │  (dev only)
                    │ torch + Gemini  │        └──────────┘
                    └─────────────────┘
```

**Why two backend services, not one.** `ai-service` depends on `torch` and
`sentence-transformers`, producing a roughly 3 GB image with a slow cold start.
Separating it behind an HTTP boundary keeps `api-service` a small, fast-restarting
container that can be scaled independently of the ML layer. `ai-service` is never exposed
to the browser — it has no concept of users, jobs, or authentication; it takes a PDF and a
job description and returns scores.

**Why a separate worker process.** Scoring a single resume takes tens of seconds, and a
batch of fifty would exceed any reasonable HTTP timeout. Uploads are instead enqueued to
Redis (via RQ) and drained one at a time by a worker process, which survives restarts and
retries transient failures. The worker reuses the `api-service` Docker image with a
different startup command, avoiding a third Dockerfile and a second set of dependencies to
keep in sync.

### 2.1 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS, Recharts |
| Application API | FastAPI, SQLAlchemy, Alembic, Pydantic |
| Background processing | Redis + RQ |
| ML / scoring service | FastAPI, PyTorch, `sentence-transformers` (cross-encoder), Google Gemini |
| PDF parsing | PyMuPDF |
| Database | PostgreSQL |
| Email | `aiosmtplib` / stdlib `smtplib`, Mailpit (development SMTP sink) |
| Deployment | Docker Compose (separate dev and production-shaped configurations) |

---

## 3. Data Model

```
users ──< jobs ──< candidates ──< evaluations
                │
                └─< shortlists ──< shortlist_entries ──< email_deliveries
```

| Entity | Purpose |
|---|---|
| **users** | Recruiters. Candidates never authenticate — they only receive email. |
| **jobs** | The job description (text or PDF-derived) plus a `shortlist_threshold`, owned by exactly one user. |
| **candidates** | One uploaded resume: extracted profile, stored file, and pipeline state (`pending → processing → completed \| failed`). `UNIQUE (job_id, content_sha256)` makes a duplicate upload a no-op. |
| **evaluations** | **Append-only.** A re-run inserts a new row rather than updating; each row is stamped with a `model_version` so a historical score remains interpretable after the scoring logic changes. |
| **shortlists / shortlist_entries** | A frozen shortlisting decision, with `score_at_selection` copied in rather than joined live — the record must keep showing what the recruiter saw even if the candidate is re-scored afterward. |
| **email_deliveries** | The exact rendered body sent to each candidate, stored *before* sending, plus delivery status. |

Two design choices here are deliberate rather than incidental:

- **Evaluations are append-only with a stamped model version.** Automated candidate ranking
  is treated as high-risk under regulations such as NYC Local Law 144 and the EU AI Act, both
  of which expect an audit trail. Building this in from the schema up is materially cheaper
  than retrofitting it later.
- **Threshold and top-N are separate controls.** Threshold answers "who is qualified?";
  top-N answers "how many can I actually interview?", applied afterward to the ranked
  survivors. Collapsing them into a single control would hide the difference between "12
  candidates qualified, I'm interviewing 5" and "only 5 qualified" — only the first tells the
  recruiter they are leaving qualified people behind, which the UI surfaces explicitly as a
  "left behind" count.

---

## 4. The Scoring Pipeline

Each uploaded resume passes through a fixed sequence of stages inside `ai-service`, invoked
by the worker in a single round trip (`POST /process-resume`):

```
1. PARSE      PDF → text + page count                            parser.py
2. GATE       empty / <50 words / <50% letters → reject          quality.py
                 ↓ fails fast, no model ever runs
3. SEGMENT    split into sections under the token limit           segmenter.py
4. SCORE      three independent signals, run concurrently:
                4a  cross-encoder per section  → semantic         scoring.py
                4b  fuzzy skill overlap        → skill            skills.py
                4c  Gemini structured analysis → reasoning        llm.py
              (Gemini also extracts the candidate's profile)
5. FUSE       0.45·semantic + 0.20·skill + 0.35·gemini → 0–100    fusion.py
```

A gate rejection short-circuits the pipeline before any model runs, sets the candidate's
status to `failed` with a specific, actionable reason, and produces no evaluation row at
all — every exit path leaves the candidate in a terminal state, so nothing can be left stuck
at "processing" after a crash.

### 4.1 Design Rationale

**A quality gate runs before any model.** Earlier in development, an empty or scanned PDF
(common in practice — a photographed resume extracts to an empty string) still produced a
real embedding and a plausible-looking LLM guess, scoring around 34% — a confident number
for a document containing nothing. The gate is a distinct pipeline stage specifically so this
class of bug cannot recur.

**A cross-encoder rather than embeddings.** Encoding the job description and a resume section
separately and comparing vectors (a bi-encoder) loses exactly the distinction that matters:
"5 years of Python" versus "5 months of Python." A cross-encoder reads both texts together in
one forward pass, so attention can relate the requirement directly against the evidence. The
bi-encoder's only real advantage — precomputing embeddings across a large corpus — is
worthless when every request is a single pair.

**Resumes are chunked, not truncated.** The reranker model caps at 512 tokens (roughly 380
words), so scoring a whole resume as one string silently discarded everything past
approximately the first page — frequently the skills section, which tends to sit near the
bottom. Sections are scored independently and rolled up, which also yields the per-section
breakdown shown in the UI.

**Three independent signals, not one.** Semantic fit (cross-encoder), literal skill coverage
(deterministic fuzzy matching — a rejection here can be pointed at directly in the document,
unlike an LLM's `missing_skills` list, which can hallucinate a skill the candidate actually
listed), and LLM reasoning. Combining three signals that fail in uncorrelated ways is more
robust than trusting any one of them.

**Structured LLM output.** Gemini calls use `response_schema`, which makes malformed JSON
structurally impossible and removed an earlier failure path that silently substituted a
neutral score of 50 on a parse failure. If Gemini itself is unreachable, the fusion step
**renormalises across the remaining signals** rather than injecting a neutral score that
would quietly mask the outage.

---

## 5. Application Features

### 5.1 End-to-End Flow

1. **Job creation** — a recruiter submits a job description as text or a PDF (PDFs are
   converted to text via `ai-service`), along with an initial shortlist threshold (default
   70).
2. **Bulk resume upload** — many PDFs in one request. Each file is validated by size and
   magic bytes (not the client-supplied, spoofable `content_type`), hashed with SHA-256 to
   reject duplicates already on the job, stored at a content-addressed path, and enqueued for
   scoring. The request returns immediately (`202`) with what was accepted or rejected, and
   why.
3. **Scoring** — the worker drains the queue one resume at a time and writes back the
   extracted profile and evaluation.
4. **Review and filter** — the job page polls while work is outstanding and stops once
   settled; a threshold slider re-filters already-loaded scores client-side, so it responds
   instantly.
5. **Shortlist preview and creation** — the recruiter moves the threshold and top-N dials
   against a read-only preview endpoint before committing. Creating a shortlist snapshots the
   selected candidates' scores at that moment.
6. **Notification** — an email is rendered per recipient from a user-editable template,
   stored before sending, and enqueued as one job per recipient, so a single bad address
   cannot fail the whole batch.
7. **History** — past shortlists and their delivery status remain browsable; a candidate's
   full evaluation history remains queryable even after re-analysis.

### 5.2 Security Notes

- Passwords are hashed with bcrypt; sessions use JWTs with a 12-hour expiry.
- A second, narrower JWT type (10-minute expiry, scoped to one candidate) authorises inline
  PDF preview in the browser, since an `<iframe src>` cannot carry an `Authorization` header.
  Each token carries a `purpose` claim so a preview token can never be replayed as a session
  token.
- Every job- and candidate-scoped route verifies ownership and returns `404` (not `403`) for
  another user's resource, so the response cannot be used to confirm a resource's existence.
- Login returns an identical message for an unknown email and a wrong password, preventing
  account enumeration.

---

## 6. Implementation Summary

| Component | Approximate size | Notes |
|---|---|---|
| `api-service` (application API + worker) | ~2,600 lines across `app/` | FastAPI, SQLAlchemy models, Alembic migrations, RQ worker |
| `ai-service` (scoring pipeline) | ~900 lines across `app/` | Stateless; every pipeline stage is a pure function on plain data, independently testable without HTTP or Docker |
| `frontend` | ~2,400 lines across `app/`, `components/`, `lib/` | Every page is a client component talking directly to `api-service`; no BFF layer |

The repository is organised as three top-level directories (`frontend/`, `api-service/`,
`ai-service/`) with a per-service `README.md` giving a file-by-file breakdown, plus a root
`SPEC.md` recording the specification the system was built against and the decisions made
along the way (tenancy model, processing model, storage model, etc.).

Deployment is via Docker Compose, with a development configuration (`docker-compose.dev.yml`)
that mounts source for live reload, and a production-shaped configuration
(`docker-compose.yml`) that builds static assets and runs database migrations automatically
on API container start.

---

## 7. Limitations and Known Issues

- **No automated test suite exists.** Correctness has been verified by exercising the
  end-to-end flow manually rather than through unit or integration tests. This is the most
  significant gap in the current implementation and the first place further effort should go.
- **Fusion weights are uncalibrated.** The `0.45 / 0.20 / 0.35` split across semantic, skill,
  and LLM signals is a reasoned starting point, not one tuned against outcome data.
  `model_version` exists precisely so weights can be revised and historical scores remain
  interpretable.
- **No OCR.** Image-only or scanned resumes are rejected by the quality gate with an
  actionable reason rather than silently mis-scored, but they are not read at all.
- **PyMuPDF licensing.** PyMuPDF is AGPL-3.0; a commercial deployment would need either an
  Artifex licence or a swap to a permissively-licensed alternative such as `pypdfium2`. The
  parser is isolated to a single file specifically so this swap is cheap.
- **Single-tenant per recruiter.** Every job is owned by exactly one user; there is no
  organisation-level sharing of jobs or candidates. The schema (`user_id` on `jobs`) was kept
  simple enough to extend without a data migration if that becomes necessary.

---

## 8. Conclusion

The system delivers on its core objective: turning a stack of resumes and a job description
into a ranked, explainable shortlist with a minimum of recruiter effort, while keeping a
durable record of both the scoring and the shortlisting decision. The architectural choices —
splitting the ML-heavy scoring service from the application service, separating threshold
from top-N, making evaluations append-only, and combining three independent scoring signals
rather than one — were each made in response to a specific failure mode identified during
development (slow cold starts, hidden capacity trade-offs, unauditable history, and a single
model's blind spots, respectively), rather than as defaults.

## 9. Future Work

- Build an automated test suite covering the pipeline stages (each already a pure function,
  well-suited to unit testing) and the shortlisting/selection logic.
- Calibrate fusion weights against resumes with known hiring outcomes once such data exists.
- Add OCR as a fallback in the parsing stage for scanned/image-only resumes.
- Extend tenancy from per-recruiter to per-organisation.
- Swap PyMuPDF for a permissively-licensed PDF library ahead of any commercial deployment.

---

## Appendix A: API Surface

See `SPEC.md` (§6) and `api-service/README.md` / `ai-service/README.md` for the complete,
current endpoint listing and request/response contracts.

## Appendix B: Repository Layout

```
resume-shortlisting/
├── ai-service/              scoring pipeline — see ai-service/README.md
├── api-service/             application API + worker — see api-service/README.md
├── frontend/                recruiter UI — see frontend/README.md
├── docker-compose.yml       production-shaped stack
├── docker-compose.dev.yml   dev overrides: source mounts + live reload
├── .env.example             every variable the stack reads
├── SPEC.md                  the specification this was built from
└── README.md
```
