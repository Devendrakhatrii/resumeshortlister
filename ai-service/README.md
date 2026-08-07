# ai-service

The scoring engine. Takes a resume PDF and a job description, and returns extracted
candidate details plus a 0–100 match score with a breakdown.

It knows nothing about users, jobs, authentication or the database. It is stateless: the
same input always produces the same shaped output, and nothing is persisted here. That is
what makes it independently testable and independently scalable.

**Not browser-facing.** Only `api-service` and the worker call it, over the internal Docker
network.

## Why this is a separate service

`torch` and `sentence-transformers` produce a ~3 GB image with a slow cold start. Isolating
them keeps `api-service` small and fast to restart, and lets the ML layer scale on its own.

## Files

```
ai-service/
├── app/
│   ├── main.py               app startup, background model warm-up
│   ├── schemas.py            request/response contracts
│   ├── services.py           orchestrates the pipeline stages
│   ├── api/
│   │   └── routes.py         the four HTTP endpoints
│   ├── core/
│   │   ├── config.py         settings: model names, weights, gate limits
│   │   └── logging.py        logging setup
│   └── pipeline/             one file per stage — each a pure function on plain data
│       ├── parser.py         PDF → text
│       ├── quality.py        is this document usable at all?
│       ├── segmenter.py      text → sections that fit the token limit
│       ├── scoring.py        cross-encoder semantic scoring
│       ├── skills.py         deterministic skill overlap
│       ├── llm.py            Gemini: profile extraction + analysis
│       └── fusion.py         combine signals into one score
├── Dockerfile
└── requirements.txt
```

### `app/main.py`
Creates the FastAPI app. In `lifespan` it kicks off `load_reranker()` **in a background
task** rather than awaiting it, so the container answers `/health` immediately while ~1.1 GB
of weights download on first boot. Resumes queued during that window simply wait.

### `app/schemas.py`
Pydantic models for every request and response. `EvaluationOut` is the full scoring result;
`CandidateProfileOut` is the extracted personal details. These are the contract
`api-service` codes against.

### `app/services.py`
The orchestrator. Two entry points:

- **`process_resume(pdf_base64, job_description)`** — the one the worker uses. Parses,
  gates, then runs profile extraction and evaluation **concurrently**.
- **`evaluate(job_description, resume_text)`** — scoring only, for text you already have.

Both run the CPU-bound local models and the network-bound Gemini call concurrently via
`asyncio.gather` with `asyncio.to_thread`, which roughly halves wall-clock per resume.

Raises `GateRejection` when a document is unusable — carrying a reason meant for the
recruiter, not a stack trace.

### `app/core/config.py`
All tunables in one place: `reranker_model`, the three fusion weights, gate limits
(`min_words`, `min_alpha_ratio`) and chunk sizes. Changing a weight here means bumping
`MODEL_VERSION` in `fusion.py`.

## The pipeline, stage by stage

### `pipeline/parser.py` — PDF to text
Thin wrapper over PyMuPDF. Returns `(text, page_count)`. Raises `PDFParseError` for
unreadable or non-base64 input, which surfaces as a `422` rather than a `500`.

> **Licensing:** PyMuPDF is AGPL-3.0. Commercial use needs an Artifex licence or a swap to
> `pypdfium2`. This file is the only place that would change.

### `pipeline/quality.py` — the gate
Decides whether a document is usable **before any model runs**. Rejects when the text is
empty, under 50 words, or less than 50% letters.

This is the structural fix for the empty-PDF bug. Without it, an empty string still
produces a real embedding and a mid-range LLM guess, and the recruiter sees a confident
score for a document containing nothing. The empty case is common in practice — a scanned
or photographed resume is images, and extraction returns `""`. The message says so, because
"no text found — needs OCR" is actionable and a score of 34% is worse than useless.

Being a distinct stage matters: it is one place, before the models, where the question is
answered once.

Word count and alpha ratio can't tell a resume from an unrelated document — an assignment
write-up or a report is just as dense and readable. `services.process_resume()` handles that
after this gate, not in it: see the semantic-floor check below `pipeline/scoring.py` and
`llm.evaluate_candidate()`'s `is_resume` flag.

### `pipeline/segmenter.py` — chunking
Splits a resume into sections (`experience`, `skills`, `education`, …) by matching heading
patterns, then windows any oversized section with overlap. Falls back to plain windows when
a resume has no recognisable headings — plenty don't.

The models cap at **512 tokens ≈ 380 words**, and they truncate *silently*. Encoding a whole
resume meant everything past roughly page one was discarded — including the skills section,
which usually sits near the bottom and matters most for matching.

`condense_job_description()` caps the JD as well, because the cross-encoder's 512-token
budget covers the JD **and** the resume chunk *together*. A long JD would otherwise crowd
out the content it is being compared against.

### `pipeline/scoring.py` — semantic match
Runs `BAAI/bge-reranker-base` (a `CrossEncoder`) over `(job_description, chunk)` pairs.

A cross-encoder reads both texts **together** in one forward pass, so attention can relate
"requires 5 years Python" directly against "5 months Python". A bi-encoder compresses each
document into a vector independently, before knowing what it will be compared against, and
that compression loses exactly the distinctions that decide a hire.

The bi-encoder's advantage is precomputation across a large corpus — irrelevant here, where
every request is one pair.

Raw logits are unbounded, so they go through a sigmoid before becoming a percentage.
Section scores roll up by taking the max across a section's windows. The overall figure is
`0.7 × best + 0.3 × mean`: a resume matches if its *best* evidence is strong, but a
candidate relevant throughout should outrank one with a single lucky hit.

The model loads lazily via `load_reranker()` and is cached in the module.

`services.process_resume()` also uses this score as a floor before spending a Gemini call:
below `min_semantic_for_llm` (default 15), the document is either irrelevant to the job or
not a resume at all, and either way isn't worth an API call — Gemini's free tier caps at 20
requests/day. The result still gets a score, from local signals only, and a summary that says
so.

### `pipeline/skills.py` — literal coverage
Extracts required skills from the JD using a built-in lexicon with aliases (`k8s` →
`kubernetes`, `reactjs` → `react`), then checks each against the resume — exact match first,
then `rapidfuzz` for near-misses like `Postgres` vs `PostgreSQL`.

No neural network. That is the point: **"Terraform does not appear in this resume" is
checkable** — you can point at the document. An LLM's `missing_skills` list is a plausible
guess that can hallucinate a skill the candidate actually listed. For a hiring tool, the
difference is what makes a rejection defensible.

When the JD mentions no detectable skills it returns a neutral 50 rather than punishing the
candidate for a vaguely written job posting.

To extend coverage, add to `SKILL_LEXICON` — the alias map and search order rebuild
automatically.

### `pipeline/llm.py` — Gemini
All calls use **`response_schema`**, which constrains the decoder so malformed JSON is
structurally impossible. That removed the old parse-failure path that silently substituted a
score of 50.

- **`evaluate_candidate()`** — the one `process_resume()` actually calls. Classification,
  profile extraction and fit scoring in a **single** round trip: is this even a resume
  (`is_resume` / `rejection_reason`), name/email/phone/…, and the gemini score/recommendation/
  strengths/weaknesses/summary. One call instead of three matters because Gemini's free tier
  is 20 requests/day — three calls per resume meant maybe six resumes before the quota was
  gone for the day, and everything after that silently degraded to local-only scoring.
- **`extract_profile()`** / **`analyze()`** — the older, separate calls. Still used by the
  standalone `/extract-profile` and `/evaluate` endpoints, not by `process_resume()`.

`_generate()` retries three times with exponential backoff. Every one of these returns
**`None`** when the model is unreachable — deliberately not a default score, so the caller
must decide what an outage means.

### `pipeline/fusion.py` — one number
`0.45 × semantic + 0.20 × skill + 0.35 × gemini`.

Kept in its own module rather than inline arithmetic because these weights are the thing
that gets tuned and the thing an audit asks about.

When Gemini is unavailable it **renormalises across the surviving signals** instead of
injecting a neutral 50, which would drag every score toward the middle and hide the outage.

`MODEL_VERSION` is stamped on every stored evaluation. **Bump it whenever weights or any
stage changes** — without it, historical scores become uninterpretable.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness. Answers before the model finishes loading. |
| `POST` | `/process-resume` | **The main one.** PDF + JD → gate, profile, scores in one call. |
| `POST` | `/evaluate` | Score already-extracted text against a JD. |
| `POST` | `/extract-text` | PDF → text. Used for job-description PDFs. |
| `POST` | `/extract-profile` | Text → candidate details. |

`/process-resume` exists so the worker makes **one** round trip instead of three, and so the
gate sits between parsing and scoring where nothing can bypass it.

A gate rejection returns **`422`** with the reason in `detail`. `api-service` maps that to a
terminal `failed` state and never retries — the file will not improve on a second attempt.

Interactive docs: http://localhost:8001/docs

## Local development

```bash
docker compose -f docker-compose.dev.yml up ai-service
```

Source is mounted with `--reload`. Model weights live in the `hf-cache` volume, so they
survive rebuilds.

Every pipeline stage is a pure function on plain data, so it can be exercised without HTTP,
Docker, or a Gemini key:

```python
from app.pipeline import quality, segmenter, skills

quality.check("", 2)                        # GateResult(ok=False, reason='No text …')
segmenter.segment(resume_text)              # [Chunk(section='experience', …), …]
skills.compare(job_description, resume)     # SkillReport(required=…, missing=…, score=…)
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `GOOGLE_API_KEY` | — | **Required.** Without it every analysis degrades to local signals. |
| `GEMINI_TEXT_MODEL` | `gemini-2.5-flash` | Model for extraction and analysis. |
| `HF_HOME` | `/models` | Weight cache. Mapped to a volume so it downloads once. |

Weights, gate limits and chunk sizes are in `core/config.py` and overridable by environment
variable (`WEIGHT_SEMANTIC`, `MIN_WORDS`, `MAX_CHUNK_WORDS`, `MIN_SEMANTIC_FOR_LLM`, …).

## Extending it

- **New scoring signal** — add a `pipeline/*.py` returning a 0–100 float, call it in
  `services.evaluate()`, add a weight in `config.py`, wire it into `fusion.fuse()`, bump
  `MODEL_VERSION`.
- **More skills** — extend `SKILL_LEXICON`.
- **Better sections** — add spellings to `SECTION_PATTERNS`.
- **OCR for scanned resumes** — the natural home is `parser.py`, falling back to OCR when
  extraction yields nothing, ahead of the gate.
