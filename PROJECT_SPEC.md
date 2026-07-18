# AI-Powered Resume Matching System (Phase 1)

## Project Overview

Build a **stateless, production-quality AI-powered Resume Matching System** using a microservices architecture.

The application evaluates **one candidate resume** against **one Job Description** using semantic similarity and AI reasoning.

Phase 1 focuses only on the core AI evaluation pipeline. Authentication, user management, databases, and multi-resume ranking are intentionally excluded and will be implemented in Phase 2.

---

# Architecture

```text
                 Next.js Frontend
                        │
                        │ REST API
                        ▼
               FastAPI API Service
                        │
                        │ REST API
                        ▼
               FastAPI AI Service
                      │
           ┌──────────┴──────────┐
           │                     │
 Sentence Transformers     Gemini 2.5 Flash
 (Local Embeddings)        (AI Reasoning API)
```

The frontend communicates **only** with the API Service.

The API Service communicates **only** with the AI Service.

The AI Service performs all AI-related processing.

---

# Technology Stack

## Frontend

- Next.js 15 (App Router)
- React 19
- TypeScript
- Tailwind CSS
- shadcn/ui
- Axios
- Recharts
- Docker

## API Service

- FastAPI
- Pydantic
- httpx
- Docker

## AI Service

- FastAPI
- Sentence Transformers (`BAAI/bge-small-en-v1.5`)
- Google Gemini 2.5 Flash
- PyMuPDF
- NumPy
- Docker

---

# Development Environment

Maintain two Docker Compose configurations.

## Development

`docker-compose.dev.yml`

Requirements:

- Bind mount source code into containers
- Hot reload enabled
- No image rebuild required for source code changes
- Environment variable changes should only require container restart
- FastAPI uses Uvicorn with `--reload`
- Next.js uses `next dev`

## Production

`docker-compose.yml`

Requirements:

- Optimized production images
- No bind mounts
- Production-ready configuration

---

# Service Responsibilities

## Frontend

Responsibilities

- Enter Job Description as text
- Upload Job Description as PDF
- Toggle between Text and PDF input
- Upload Resume PDF
- Submit evaluation request
- Display evaluation results
- Display similarity score
- Display Gemini analysis
- Handle loading and error states

The frontend must **never** communicate directly with the AI Service.

---

## API Service

Responsibilities

- Validate requests
- Accept multipart form data
- Forward requests to the AI Service
- Return structured responses
- Handle API errors

The API Service should remain thin and contain no AI logic.

---

## AI Service

Responsibilities

- Extract text from PDFs
- Generate embeddings
- Compute cosine similarity
- Call Gemini for semantic reasoning
- Return structured evaluation

The AI Service should remain completely independent of the frontend.

---

# Workflow

1. Recruiter chooses the Job Description input type.

   - Plain Text
   - PDF Upload

2. If a PDF is uploaded, the AI Service extracts the text.

3. Recruiter uploads one Resume PDF.

4. Frontend sends the evaluation request to the API Service.

5. API Service forwards the request to the AI Service.

6. AI Service performs:

   - PDF text extraction using PyMuPDF
   - Embedding generation using Sentence Transformers
   - Cosine similarity calculation
   - Gemini reasoning

7. AI Service returns a structured evaluation report.

8. API Service returns the response to the Frontend.

9. Frontend displays the results.

---

# AI Pipeline

## Step 1 — Text Extraction

Extract text from:

- Resume PDF
- Job Description PDF (if selected)

If the Job Description is entered as text, extraction is skipped.

---

## Step 2 — Semantic Embeddings

Generate embeddings using:

```
BAAI/bge-small-en-v1.5
```

Embeddings are generated for:

- Job Description
- Resume

---

## Step 3 — Similarity Calculation

Calculate cosine similarity between both embeddings using NumPy.

The similarity score represents semantic relevance between the resume and the job description.

---

## Step 4 — Gemini Reasoning

Gemini **does not calculate similarity**.

Instead, Gemini analyzes the extracted texts and generates structured reasoning.

The evaluation should include:

- Overall Recommendation
- Matching Skills
- Missing Skills
- Strengths
- Weaknesses
- Relevant Experience
- Education Assessment
- Key Observations
- Improvement Suggestions
- Summary

---

# API Endpoints

## API Service

### POST `/evaluate`

Evaluates one Resume against one Job Description.

Input:

- Resume PDF
- Job Description Text **or**
- Job Description PDF

Response:

```json
{
  "similarity_score": 0.89,
  "recommendation": "Strong Match",
  "matching_skills": [],
  "missing_skills": [],
  "strengths": [],
  "weaknesses": [],
  "experience_assessment": "",
  "education_assessment": "",
  "summary": ""
}
```

---

## AI Service

### POST `/evaluate`

Internal endpoint used by the API Service.

Responsibilities:

- Extract PDF text
- Generate embeddings
- Compute similarity
- Call Gemini
- Return structured JSON

---

### GET `/health`

Health check endpoint.

---

# Project Structure

```text
resume-matching/
├── frontend/
├── api-service/
├── ai-service/
├── docker-compose.yml
├── docker-compose.dev.yml
├── README.md
└── .env.example
```

---

# Features

- Job Description as Text
- Job Description as PDF
- Toggle between Text and PDF input
- Single Resume PDF Upload
- PDF Text Extraction
- Sentence Transformer Embeddings
- Cosine Similarity
- Gemini 2.5 Flash Reasoning
- Structured JSON Output
- Responsive Next.js UI
- Async FastAPI
- Docker Development Environment
- Production Docker Deployment
- Environment Variables
- Clean Architecture
- SOLID Principles
- Graceful Error Handling

---

# Out of Scope (Phase 2)

The following features are intentionally excluded from Phase 1:

- Authentication
- User accounts
- Database
- SQLAlchemy
- Alembic
- PostgreSQL
- pgvector
- Resume history
- Multiple resume uploads
- Resume ranking
- Candidate comparison
- Analytics dashboard
- Saved evaluations
- Background jobs
- Batch processing
- Resume search
- CSV export

---

# Code Quality Requirements

- Python 3.12+
- TypeScript
- Next.js App Router
- PEP 8 Compliance
- Type Hints
- Dependency Injection
- Clean Architecture
- SOLID Principles
- Modular Services
- Comprehensive Logging
- Graceful Error Handling
- File Validation
- Environment Variables
- Dockerized Services
- Production-ready Documentation