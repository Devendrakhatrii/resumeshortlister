# AI Powered Resume Shortlister

Production-oriented monorepo scaffold for a college final-year project that compares multiple resumes against a job description using semantic embeddings and Gemini analysis.

## Architecture

- `frontend/`: Next.js 15 App Router UI for recruiters.
- `api-service/`: FastAPI service for jobs, resumes, evaluation orchestration, and persistence.
- `ai-service/`: FastAPI service for PDF parsing, embeddings, cosine similarity, and Gemini analysis.
- `docker-compose.yml`: Local orchestration for PostgreSQL + pgvector and all three services.
- `docker-compose.dev.yml`: Development overrides with live reload and source mounts.

The frontend talks only to the API service. The API service talks to the AI service. The AI service does not know about users or the UI.

## Included Scope

- Job description CRUD.
- Multiple resume PDF upload.
- Resume parsing and text extraction.
- Google embeddings via `gemini-embedding-001`.
- Cosine similarity ranking with Top K filtering.
- Gemini 2.5 Flash analysis for shortlisted candidates.
- Evaluation storage and result listing.
- Dashboard-friendly frontend route structure.
- Dashboard summary, live job CRUD, resume upload, evaluation, and comparison pages.
- Dockerized deployment flow.
- Alembic-ready API service layout.

## Project Structure

```text
resume-shortlisting/
├── frontend/
├── api-service/
├── ai-service/
├── infra/
├── docker-compose.yml
├── README.md
└── .env.example
```

## Quick Start

1. Copy `.env.example` to `.env` and fill in secrets such as `GOOGLE_API_KEY`.
2. Start the development stack:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

3. Open the apps:

- Frontend: `http://localhost:3000`
- API docs: `http://localhost:8000/docs`
- AI docs: `http://localhost:8001/docs`

## API Service Endpoints

- `POST /jobs`
- `GET /jobs`
- `GET /jobs/{id}`
- `PUT /jobs/{id}`
- `DELETE /jobs/{id}`
- `POST /jobs/{id}/upload-resumes`
- `GET /resume/{id}`
- `DELETE /resume/{id}`
- `POST /jobs/{id}/evaluate`
- `GET /jobs/{id}/results`
- `GET /dashboard/summary`

## Frontend Routes

- `/`
- `/dashboard`
- `/jobs`
- `/jobs/new`
- `/jobs/{id}`
- `/jobs/{id}/edit`
- `/jobs/{id}/upload`
- `/jobs/{id}/results`
- `/candidates`
- `/candidates/{id}`
- `/compare`
- `/login`

## AI Service Endpoints

- `POST /extract-text`
- `POST /generate-embedding`
- `POST /similarity`
- `POST /evaluate`
- `GET /health`

## Notes

- The current repository state is a scaffold that establishes the architecture, dependencies, and service contracts.
- The core domain code is intentionally modular so implementation can grow without collapsing into a single file.
