# api-service

The application layer and the only service the browser talks to. Owns authentication,
the database, uploaded files, the job queue, and email.

The same image runs twice with different commands:

| Container | Command | Role |
|---|---|---|
| `api-service` | `uvicorn app.main:app` | Serves HTTP, applies migrations on start |
| `worker` | `python -m app.worker.main` | Drains the RQ queues |

One image means one dependency set and one configuration path — no drift between the two.

It holds **no ML dependencies**. All scoring is delegated to `ai-service` over HTTP.

## Files

```
api-service/
├── alembic/
│   ├── env.py                       wires Alembic to app settings + models
│   ├── script.py.mako               migration template
│   └── versions/
│       └── 0001_initial_schema.py   the full schema
├── alembic.ini
├── app/
│   ├── main.py                      FastAPI app, CORS, startup
│   ├── models.py                    SQLAlchemy ORM — the source of truth
│   ├── schemas.py                   Pydantic request/response contracts
│   ├── api/
│   │   ├── deps.py                  auth dependency + ownership guards
│   │   └── routes/
│   │       ├── __init__.py          mounts every router
│   │       ├── auth.py              register / login / me
│   │       ├── jobs.py              job CRUD
│   │       ├── candidates.py        upload, listing, PDF preview, re-analysis
│   │       ├── shortlists.py        preview, create, notify, deliveries
│   │       └── dashboard.py         aggregate stats
│   ├── core/
│   │   ├── config.py                settings from environment
│   │   ├── database.py              engine, session, Base
│   │   ├── security.py              password hashing + JWT
│   │   ├── queue.py                 Redis / RQ handles
│   │   └── logging.py
│   ├── services/
│   │   ├── ai_client.py             HTTP client for ai-service
│   │   ├── storage.py               upload validation + file storage
│   │   ├── selection.py             threshold and top-N logic
│   │   └── email.py                 templating + SMTP
│   └── worker/
│       ├── main.py                  RQ worker entry point
│       └── tasks.py                 the two background jobs
├── Dockerfile
├── entrypoint.sh                    runs migrations, then the given command
└── requirements.txt
```

## Core

### `core/config.py`
One `Settings` class read from environment. Database, Redis, JWT, upload limits, SMTP.
`max_upload_bytes` derives from `MAX_UPLOAD_MB`. Cached with `lru_cache`.

### `core/database.py`
Sync SQLAlchemy engine and two session helpers:

- **`get_db()`** — FastAPI dependency, one session per request.
- **`session_scope()`** — context manager for worker jobs, which have no request lifecycle.
  Commits on success, rolls back on exception.

Sync rather than async throughout, because RQ workers are synchronous and one code path
across both is worth more than async in an I/O profile dominated by a single slow
downstream call.

### `core/security.py`
bcrypt hashing, and JWTs with a **`purpose` claim**. Two token types exist:

- `access` — the session token, 12 hours.
- `file` — 10 minutes, scoped to one candidate, used only for inline PDF preview.

`decode_token()` takes the expected purpose and rejects mismatches, so **a preview token
can never be replayed as a session token**.

### `core/queue.py`
Two queues: `resumes` (15-minute timeout — model-bound work) and `emails` (2 minutes).

## Data model — `app/models.py`

```
users ──< jobs ──< candidates ──< evaluations
                │
                └─< shortlists ──< shortlist_entries ──< email_deliveries
```

**`User`** — a recruiter. Candidates never log in.

**`Job`** — description, owner, and `shortlist_threshold`. Every job-scoped route checks
`job.user_id`.

**`Candidate`** — one uploaded resume, in three parts: the extracted profile, the stored
file, and pipeline state (`pending → processing → completed | failed`).
`UNIQUE (job_id, content_sha256)` makes re-uploading the same PDF a no-op instead of a
duplicate.

**`Evaluation`** — **append-only.** A re-run inserts a new row and never updates an old one,
so "current score" always means "most recent row". `model_version` records which scoring
configuration produced it; without that, history becomes uninterpretable the first time the
weights change.

**`Shortlist` / `ShortlistEntry`** — `score_at_selection` is **copied in, not joined**. A
shortlist must keep showing what the recruiter saw when they decided, even after a
re-evaluation moves the candidate's current score.

**`EmailDelivery`** — the rendered body is stored **before** sending, so there is a record of
exactly what each candidate received.

## Request lifecycle

```
Request
  → CORS (main.py)
  → get_current_user()      deps.py — validates the bearer token, loads the user
  → owned_job/candidate()   deps.py — 404 if it belongs to someone else
  → route handler
  → service layer           storage / selection / email / ai_client
  → SQLAlchemy session      closed by the dependency
```

### `api/deps.py`
`get_current_user` resolves the bearer token. The `owned_*` helpers return **404, not 403**,
for another user's resource — a 403 would confirm that the id exists.

## Routes

### `routes/auth.py`
`POST /auth/register`, `POST /auth/login`, `GET /auth/me`. Login returns the same message
for an unknown email and a wrong password, so the endpoint cannot enumerate accounts.

### `routes/jobs.py`
CRUD, all scoped to the owner. `create_job` accepts the description as text or PDF; a PDF is
sent to `ai-service` `/extract-text` first. `_detail()` assembles the response with live
pipeline counts and the above-threshold count. Deleting a job removes its stored resumes
from disk as well as the rows.

### `routes/candidates.py`
The busiest file.

**`POST /jobs/{id}/resumes`** — multi-file upload. Per file: validate → hash → dedupe →
store → insert → enqueue. Returns `202` with accepted and rejected lists, each rejection
carrying a reason. Enqueueing happens after the commits, so a queue failure cannot leave
rows referencing work that was never scheduled.

**`GET /jobs/{id}/candidates`** — merges current scores onto candidates. Pending and failed
candidates are still listed, without a score, so the recruiter can see the batch is
unfinished.

**PDF preview — two endpoints.** A browser cannot attach an `Authorization` header to an
`<iframe src>`, so:

1. `GET /candidates/{id}/file-token` — authenticated, mints a 10-minute token scoped to
   that candidate.
2. `GET /candidates/{id}/file?token=…` — validates purpose, candidate id **and** ownership,
   then streams the PDF with `Content-Disposition: inline`.

**`POST /candidates/{id}/reevaluate`** — re-queues. Because evaluations are append-only, the
previous score survives as history.

### `routes/shortlists.py`
`preview` is read-only, so the recruiter can move the dials freely. `create` snapshots the
selection. `notify` renders per recipient, persists the body, then enqueues one job per
recipient — a single bad address cannot fail the batch. Already-sent entries are skipped,
so re-notifying is safe.

`GET /notification-defaults` returns the starter template. It is declared **before**
`/shortlists/{id}` because FastAPI matches in declaration order and `defaults` would
otherwise be parsed as an integer id.

### `routes/dashboard.py`
Aggregate counts, score distribution buckets and recent jobs, all scoped to the user.

## Services

### `services/storage.py`
`validate_pdf()` checks size and **magic bytes** — `content_type` is supplied by the client
and trivially spoofed. `save()` is content-addressed (`job_<id>/<sha256>.pdf`), so a retried
upload cannot create an orphan file.

### `services/ai_client.py`
Synchronous `httpx` client with a 300-second timeout. Distinguishes two failure kinds,
which is the important part:

- **`DocumentRejected`** (422) — the gate refused the document. Terminal; never retried,
  because the file will not improve.
- **`AIServiceError`** — transport or server failure. Retryable.

### `services/selection.py`
The shortlisting rule, isolated from HTTP so it is testable on its own.

`scored_candidates()` joins each completed candidate to its **newest** evaluation.
`select_candidates()` applies the threshold first, then top-N to the ranked survivors —
that ordering is what makes `excluded_by_top_n` meaningful: the number of qualified people
being left on the table.

### `services/email.py`
`render()` substitutes `{{placeholders}}` with a regex, deliberately **not** Jinja: templates
are user-authored and only need substitution, and handing user input to a real template
engine would expose far more. `send()` uses stdlib `smtplib` and raises on failure so the
caller can record it against the delivery row.

## Worker

### `worker/main.py`
Boots an RQ worker on both queues. `emails` is listed first so a notification is not stuck
behind a long resume batch.

### `worker/tasks.py`

**`process_candidate(candidate_id)`**

1. mark `processing`
2. read the stored PDF
3. call `ai-service` `/process-resume` — one round trip
4. write the extracted profile onto the candidate
5. insert an `Evaluation`
6. mark `completed`

Every failure path — missing file, gate rejection, service outage, unexpected exception —
sets a terminal state with a reason. A resume can never be stuck at `processing` after a
crash.

**`send_notification(delivery_id)`** — sends one email and records `sent` or `failed` with
the error. Already-sent deliveries return early, so a retry cannot double-send.

## Migrations

```bash
docker compose exec api-service alembic revision --autogenerate -m "description"
docker compose exec api-service alembic upgrade head
```

`entrypoint.sh` runs `alembic upgrade head` on API container start and **skips it for the
worker**, so the two cannot race.

> Postgres enum types are created **once, explicitly**, with `create_type=False` on the
> column definitions. Without that flag every `create_table` referencing an enum emits its
> own `CREATE TYPE` and the migration fails with `type already exists`.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/auth/register` · `/auth/login` | Returns a token and the user |
| `GET` | `/auth/me` | Current user |
| `GET` `POST` | `/jobs` | List / create |
| `GET` `PATCH` `DELETE` | `/jobs/{id}` | Detail / update / delete |
| `POST` | `/jobs/{id}/resumes` | Bulk upload → `202` |
| `GET` | `/jobs/{id}/candidates` | Ranked list, filterable |
| `GET` | `/candidates/{id}` | Profile + latest evaluation |
| `GET` | `/candidates/{id}/evaluations` | Full history |
| `GET` | `/candidates/{id}/file-token` → `/file` | Inline PDF preview |
| `POST` | `/candidates/{id}/reevaluate` | Re-queue |
| `DELETE` | `/candidates/{id}` | Remove candidate and file |
| `POST` | `/jobs/{id}/shortlist/preview` | Read-only what-if |
| `POST` | `/jobs/{id}/shortlist` | Create snapshot |
| `GET` | `/jobs/{id}/shortlists` · `/shortlists/{id}` | History |
| `POST` | `/shortlists/{id}/notify` | Queue emails |
| `GET` | `/shortlists/{id}/deliveries` | Delivery status |
| `GET` | `/notification-defaults` | Starter template |
| `GET` | `/dashboard/stats` | Aggregates |

Interactive docs: http://localhost:8000/docs

## Local development

```bash
docker compose -f docker-compose.dev.yml up api-service worker
```

Source is mounted with `--reload`. The worker does **not** auto-reload — restart it after
changing `worker/` or anything it imports:

```bash
docker compose -f docker-compose.dev.yml restart worker
```

`entrypoint.sh` must be executable on the host, since the dev bind-mount shadows the
image's `chmod`.
