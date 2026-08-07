# AI Resume Shortlister

A recruiter creates a job, bulk-uploads resume PDFs, and the system extracts each
candidate's details, scores them against the role, and ranks them. The recruiter sets a
quality threshold, decides how many of the qualified candidates to take forward, and
emails the shortlist. Every analysis and every shortlist is kept as history.

## Contents

- [How it fits together](#how-it-fits-together)
- [The end-to-end flow](#the-end-to-end-flow)
- [Repository layout](#repository-layout)
- [Running it](#running-it)
- [Configuration](#configuration)
- [Data model](#data-model)
- [Design decisions worth knowing](#design-decisions-worth-knowing)
- [Troubleshooting](#troubleshooting)

Each service has its own README with a file-by-file breakdown:

| Service | README | Responsibility |
|---|---|---|
| `api-service/` | [README](api-service/README.md) | Auth, jobs, candidates, shortlists, email, background worker |
| `ai-service/` | [README](ai-service/README.md) | PDF parsing, quality gate, profile extraction, scoring |
| `frontend/` | [README](frontend/README.md) | Recruiter UI |

## How it fits together

```
                        ┌──────────────┐
                        │   frontend   │  Next.js 15 · port 3000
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

**Why two backend services.** `ai-service` depends on torch and sentence-transformers — a
~3 GB image with a slow cold start. Keeping it behind an HTTP boundary means `api-service`
stays a ~150 MB container that restarts in a second and can be scaled independently of
the ML layer. The boundary earns its keep because of that dependency asymmetry.

**Why a separate worker.** Scoring one resume takes tens of seconds. A 50-resume batch
would blow through any HTTP timeout. The worker reuses the `api-service` image with a
different command, so there is no third Dockerfile and no duplicated configuration.

`ai-service` is never exposed to the browser. It knows nothing about users, jobs or
authentication — it takes a PDF and a job description and returns scores.

## The end-to-end flow

### 1. Recruiter creates a job

`POST /jobs` with the description as text or as a PDF, plus department, location and
employment type (each a dropdown of common values with an "Other — type manually" escape
hatch, since a fixed list can never cover every title). If a PDF is supplied, `api-service`
calls `ai-service` `/extract-text` to turn it into text. The job stores that text, plus a
`shortlist_threshold` (default 70) which the recruiter can move at any time.

### 2. Recruiter bulk-uploads resumes

`POST /jobs/{id}/resumes` accepts many PDFs in one multipart request. For each file
`api-service`:

1. validates size and **magic bytes** (`content_type` is client-supplied and spoofable),
2. hashes the content with SHA-256 and rejects a file already uploaded to this job,
3. writes it to a content-addressed path on disk,
4. inserts a `candidates` row with `status=pending`,
5. enqueues one RQ job per resume.

The request returns `202` immediately with what was accepted and what was rejected, and why.

### 3. The worker scores each resume

`app/worker/tasks.py::process_candidate` calls `ai-service` `/process-resume` once,
passing the PDF bytes and the job description. Inside `ai-service`:

```
1. PARSE      PDF → text + page count                            parser.py
2. GATE       empty / <50 words / <50% letters → reject          quality.py
                 ↓ fails fast, no model ever runs
3. SEGMENT    split into sections under the token limit          segmenter.py
4. SCORE      two local signals, run concurrently:
                4a  cross-encoder per section  → semantic        scoring.py
                4b  fuzzy skill overlap        → skill           skills.py
                 ↓ semantic score < 15 → skip Gemini entirely, score from local signals only
5. CLASSIFY+  one Gemini call does classification, profile        llm.py
   ANALYZE    extraction and fit scoring together:
                 ↓ not actually a resume → reject, no evaluation stored
6. FUSE       0.45·semantic + 0.20·skill + 0.35·gemini → 0-100    fusion.py
              (renormalises across surviving signals if Gemini is unreachable)
```

The semantic floor in step 4 and the `is_resume` check in step 5 exist because a document
can be well-formed and still be the wrong document — an unrelated report, or a resume for a
completely different field. Neither case is a *quality* problem (`quality.py` would happily
pass them), so they are rejected as a separate, later decision instead of stretched into
the earlier gate.

The worker then writes the extracted profile onto the candidate row, inserts an
`evaluations` row — recording whether Gemini actually ran (`llm_available`) and a
`recommendation` computed from the job's *current* threshold rather than read verbatim from
the LLM's own label — and sets `status=completed`. A rejection at either the quality gate
or the relevance check sets `status=failed` with a reason the recruiter can act on, and
**produces no evaluation at all**.

Every exit path leaves the candidate in a terminal state, so nothing can be stuck at
"processing" after a crash.

Two actions let the recruiter revisit that state afterwards without re-uploading anything:
**retag** (`POST /jobs/{id}/retag`) recomputes every candidate's recommendation against the
job's threshold without rescoring, and **re-evaluate** (per-candidate or bulk, for the whole
job) re-queues a full rescore, keeping the previous evaluation as history rather than
overwriting it.

### 4. Recruiter reviews and filters

The job page polls while work is outstanding and stops once everything settles. The
threshold slider filters client-side against already-loaded scores, so it responds
instantly.

### 5. Recruiter builds a shortlist — two separate decisions

**Threshold** answers *"who is qualified?"*. **Top-N** answers *"how many can I actually
interview?"*, applied afterwards to the ranked survivors.

Keeping them apart is deliberate. Collapsing them into one control hides the difference
between *"12 qualified, I'm interviewing 5"* and *"5 qualified"* — and only the first tells
the recruiter they are leaving qualified people behind. The UI surfaces that count
explicitly as **left behind**.

A candidate with no extractable email is dropped **before** the threshold and top-N cut, not
merely flagged afterwards — there is no address to notify, so counting them toward "left
behind" or a filled slot would be misleading. The preview reports this separately as
**excluded by missing email**, distinct from left-behind-by-capacity.

`POST /jobs/{id}/shortlist/preview` is read-only, so the recruiter can move both dials and
see the consequences before committing.

### 6. Recruiter notifies the shortlist

Creating a shortlist **snapshots** each selected candidate's score into
`shortlist_entries.score_at_selection`. Scores are copied, not joined, so the record keeps
showing what the recruiter saw even if a candidate is re-analysed later.

`POST /shortlists/{id}/notify` renders the template per recipient, stores the rendered body
in `email_deliveries` **before** sending, and enqueues one job per recipient — so a single
bad address cannot fail the batch.

## Repository layout

```text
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

## Running it

```bash
cp .env.example .env          # then set GOOGLE_API_KEY
docker compose -f docker-compose.dev.yml up -d
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| API docs | http://localhost:8000/docs |
| AI docs | http://localhost:8001/docs |
| **Mailpit inbox** | **http://localhost:8025** |

Register an account at `/register`, create a job, and upload resumes.

Nothing is emailed to a real address in development — Mailpit accepts everything and shows
it in its web inbox.

**First boot downloads ~1.1 GB of cross-encoder weights.** `ai-service` answers `/health`
immediately while that happens, and uploaded resumes queue safely until the model is
ready. The weights are cached in the `hf-cache` Docker volume, so this happens once.

Production-shaped run (built assets, no source mounts, migrations on start):

```bash
docker compose up -d --build
```

Migrations run automatically from `api-service/entrypoint.sh` on API container start. The
worker skips them so the two cannot race.

## Configuration

Everything lives in `.env` — see `.env.example` for the full list.

| Variable | Purpose |
|---|---|
| `GOOGLE_API_KEY` | **Required.** Gemini access for profile extraction and analysis. |
| `DATABASE_URL` | Postgres DSN (`postgresql+psycopg://…`). |
| `REDIS_URL` | Queue backend. |
| `JWT_SECRET_KEY` | **Change in production.** Signs session and file-preview tokens. |
| `SHORTLIST_THRESHOLD` | Default threshold for new jobs (70). |
| `MAX_UPLOAD_MB` | Per-file upload cap (10). |
| `SMTP_*`, `EMAIL_FROM*` | Mail transport. Defaults point at the Mailpit container. |
| `NEXT_PUBLIC_API_BASE_URL` | Baked into the browser bundle **at build time**. |
| `FRONTEND_ORIGIN` | CORS allow-list on `api-service`. Must match the browser's origin. |

## Data model

```
users ──< jobs ──< candidates ──< evaluations
                │
                └─< shortlists ──< shortlist_entries ──< email_deliveries
```

- **users** — recruiters. Candidates never log in; they only receive email.
- **jobs** — the description plus the threshold. Owned by exactly one user.
- **candidates** — one uploaded resume: the extracted profile, the stored file, and
  pipeline state. `UNIQUE (job_id, content_sha256)` makes re-uploading a no-op.
- **evaluations** — **append-only.** A re-run inserts a new row, never updates. Each row
  carries `model_version`, so a score stays interpretable after the weights change, and
  `llm_available`, so a score based on local signals only (Gemini unreachable, or skipped
  under the semantic floor) is distinguishable from a full three-signal score.
- **shortlists / shortlist_entries** — a frozen decision with copied-in scores.
- **email_deliveries** — the exact body sent to each candidate, plus delivery status.

## Design decisions worth knowing

**A quality gate runs before any model.** An empty or scanned PDF is rejected with a
specific reason. Previously an empty resume still produced a real embedding and a
mid-range LLM guess, and scored around 34% — a confident number for a document containing
nothing. The gate is a distinct pipeline stage precisely so that cannot recur.

**A cross-encoder, not embeddings.** Embedding two documents separately and comparing
vectors loses the distinction between "5 years of Python" and "5 months of Python". A
cross-encoder reads the job description and the resume section *together*. The bi-encoder's
only advantage is precomputation across a corpus, which is worthless when scoring one pair.

**Resumes are chunked.** The models cap at 512 tokens (~380 words), so encoding a whole
resume silently discarded everything past the first page — including the skills section,
which usually sits near the bottom. Sections are scored separately and rolled up, which
also produces the per-section breakdown shown in the UI.

**Three signals, not one.** Semantic fit, literal skill coverage (deterministic, so a
rejection can be explained by pointing at the document), and LLM reasoning. They fail in
uncorrelated ways.

**Gemini uses `response_schema`.** Malformed JSON is structurally impossible, which removed
the old parse-failure path that silently substituted a score of 50. If Gemini is
unreachable the fusion step **renormalises across the remaining signals** rather than
injecting a neutral 50 that would hide the outage.

**Irrelevance is checked separately from quality, and after the cheap signals run.** A
well-formed PDF that isn't a resume — or is a resume for an unrelated field — passes the
quality gate fine, since that gate only asks "is there readable text here?". Semantic and
skill scoring are cheap and always run; a low semantic score (<15) then skips the Gemini
call entirely rather than spending one of a limited daily quota confirming what the local
signal already showed, and Gemini's own `is_resume` check catches the documents that slip
past a low-but-not-obviously-off-topic semantic score.

**Recommendations are computed from the job's threshold, not read from the LLM's label.**
Gemini's own recommendation is a snapshot of the threshold at the moment it scored the
resume. If the recruiter moves the threshold afterwards, every existing recommendation
would silently disagree with the new bar. `recommendation_for(score, threshold)` derives the
label at read time, and **retag** re-runs it in bulk after a threshold change with no
rescoring needed.

**Evaluations are append-only with a stamped `model_version`.** Automated candidate
ranking is regulated — NYC Local Law 144 and the EU AI Act both treat it as high-risk and
expect an audit trail. This is much cheaper to build in now than to retrofit.

## Troubleshooting

**`Bind for 0.0.0.0:3000 failed: port is already allocated`** — something else holds the
port. Set `FRONTEND_PORT` *and* `FRONTEND_ORIGIN` to the new port; if only the first
changes, CORS will reject the browser's requests.

**`EACCES` writing `frontend/.next`** — a previous container run created it as root. Remove
it with `sudo rm -rf frontend/.next`. The dev compose now mounts an anonymous volume there
so it will not recur.

**`./entrypoint.sh: permission denied`** — the dev bind-mount shadows the image's `chmod`,
so the file must be executable on the host: `chmod +x api-service/entrypoint.sh`.

**Candidates stay `pending`** — check the worker: `docker compose logs worker`. Most often
`ai-service` is still downloading model weights on first boot.

**Every candidate fails with "Analysis service unavailable"** — usually a missing or
invalid `GOOGLE_API_KEY`. Check `docker compose logs ai-service`.

## Known items

- **PyMuPDF is AGPL-3.0.** Commercial deployment needs an Artifex licence, or a swap to
  `pypdfium2` (BSD/Apache). Cheap to decide now, expensive later.
- **Fusion weights are uncalibrated.** `0.45 / 0.20 / 0.35` is a reasoned starting point,
  not a tuned one. `model_version` exists so you can re-run and compare once you have
  resumes with known outcomes.
- No OCR, so image-only resumes are rejected rather than read.
