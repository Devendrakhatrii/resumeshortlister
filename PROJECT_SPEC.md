# AI-Powered Resume Shortlisting System

## Project Overview

Build a production-quality AI-powered Resume Shortlisting System
suitable for a college final-year project.

The application should help recruiters compare multiple resumes against
a Job Description using semantic search powered by Google Embeddings and
Google Gemini.

The project should follow a **microservices architecture** with two
FastAPI services and a Next.js frontend.

------------------------------------------------------------------------

# Tech Stack

## Frontend

-   Next.js 15 (App Router)
-   React 19
-   TypeScript
-   Tailwind CSS
-   shadcn/ui
-   TanStack Query (React Query)
-   Axios
-   React Hook Form
-   Zod
-   Recharts
-   Docker

## API Service

-   FastAPI
-   SQLAlchemy
-   PostgreSQL
-   Alembic
-   Pydantic
-   JWT Authentication (optional)
-   Docker

## AI Service

-   FastAPI
-   Google Gemini 2.5 Flash
-   Google Embedding API (`gemini-embedding-001`)
-   PyMuPDF (fitz)
-   NumPy
-   scikit-learn
-   Docker

## Database

-   PostgreSQL
-   pgvector extension

------------------------------------------------------------------------

# Architecture

Create three independent services.

## 1. Frontend (Next.js)

Responsibilities

-   Authentication
-   Dashboard
-   Create Job Description
-   Upload multiple resumes
-   View evaluation status
-   Display rankings
-   Candidate comparison
-   Reports
-   Download CSV
-   Responsive UI

The frontend communicates **only** with the API Service.

It must never communicate directly with the AI Service.

## 2. API Service (FastAPI)

Responsibilities

-   Authentication (optional JWT)
-   CRUD for Job Descriptions
-   Upload Resume PDFs
-   Store metadata
-   Communicate with AI Service
-   Store evaluation results
-   Return ranked candidates
-   Logging
-   Swagger
-   Exception handling

The API Service must never call Gemini directly.

## 3. AI Service (FastAPI)

Responsibilities

-   PDF parsing
-   Resume text extraction
-   Job Description parsing
-   Google Embedding generation
-   Cosine similarity calculation
-   Resume ranking
-   Gemini analysis
-   JSON response generation

The AI Service should not know anything about users or the frontend.

------------------------------------------------------------------------

# Overall Workflow

1.  Recruiter logs in.
2.  Create a Job Description.
3.  Upload multiple Resume PDFs.
4.  Frontend sends request to API Service.
5.  API Service stores metadata.
6.  API Service calls AI Service.
7.  AI Service extracts PDF text.
8.  Generate embeddings using `gemini-embedding-001`.
9.  Generate Job Description embedding.
10. Compute cosine similarity.
11. Rank resumes.
12. Select Top K candidates.
13. Only shortlisted resumes are sent to Gemini.
14. Gemini performs semantic reasoning.
15. AI Service returns structured JSON.
16. API Service stores evaluation.
17. Frontend displays ranked candidates.

------------------------------------------------------------------------

# Why Embeddings First

Do **NOT** send every resume to Gemini.

1.  Generate embeddings.
2.  Compute cosine similarity.
3.  Select Top K resumes.
4.  Send only Top K to Gemini.

Benefits:

-   Faster
-   Lower API cost
-   Semantic retrieval
-   Industry best practice
-   Retrieval-Augmented Generation (RAG)

------------------------------------------------------------------------

# Google Embeddings

Model:

`gemini-embedding-001`

Generate embeddings for:

-   Job Description
-   Every Resume

Do **NOT** use OpenAI embeddings.

------------------------------------------------------------------------

# Gemini

Model:

**Gemini 2.5 Flash**

Gemini should **NOT** calculate similarity.

Instead, explain:

-   Matching skills
-   Missing skills
-   Strengths
-   Weaknesses
-   Transferable skills
-   Hiring risks
-   Recommendation

------------------------------------------------------------------------

# Database

Enable **pgvector**.

## jobs

-   id
-   title
-   description
-   parsed_text
-   embedding
-   created_at

## resumes

-   id
-   candidate_name
-   email
-   phone
-   pdf_path
-   parsed_text
-   embedding
-   uploaded_at

## evaluations

-   id
-   job_id
-   resume_id
-   cosine_similarity
-   gemini_score
-   overall_score
-   recommendation
-   matching_skills
-   missing_skills
-   strengths
-   weaknesses
-   experience_score
-   education_score
-   skills_score
-   summary
-   created_at

------------------------------------------------------------------------

# Candidate Ranking

-   Rank resumes using cosine similarity.
-   Select Top K (default: 20).
-   Gemini evaluates Top K.
-   Final Score:
    -   40% Cosine Similarity
    -   60% Gemini Score

Sort by:

1.  Overall Score
2.  Gemini Score
3.  Cosine Similarity

------------------------------------------------------------------------

# Frontend Pages

-   Login (optional)
-   Dashboard
-   Jobs
-   Job Details
-   Resume Upload
-   Candidate Ranking
-   Candidate Details
-   Candidate Comparison

Dashboard includes:

-   Total Jobs
-   Total Candidates
-   Shortlisted Candidates
-   Average Match Score
-   Score Distribution Chart
-   Recommendation Distribution Chart
-   Skills Distribution Chart

------------------------------------------------------------------------

# API Service Endpoints

## Jobs

-   POST /jobs
-   GET /jobs
-   GET /jobs/{id}
-   PUT /jobs/{id}
-   DELETE /jobs/{id}

## Resume

-   POST /jobs/{id}/upload-resumes
-   GET /resume/{id}
-   DELETE /resume/{id}

## Evaluation

-   POST /jobs/{id}/evaluate
-   GET /jobs/{id}/results

------------------------------------------------------------------------

# AI Service Endpoints

-   POST /extract-text
-   POST /generate-embedding
-   POST /similarity
-   POST /evaluate
-   GET /health

------------------------------------------------------------------------

# Folder Structure

``` text
resume-shortlisting/
├── frontend/
├── api-service/
├── ai-service/
├── docker-compose.yml
├── README.md
└── .env.example
```

------------------------------------------------------------------------

# Features

-   Multiple Resume PDF Upload
-   Google Embeddings
-   pgvector Support
-   Cosine Similarity Search
-   Gemini Semantic Analysis
-   Candidate Ranking
-   Resume Parsing
-   Resume Comparison
-   Candidate Search
-   CSV Export
-   Analytics Dashboard
-   Responsive Next.js UI
-   Docker Compose
-   Swagger Documentation
-   Logging
-   Async FastAPI
-   SQLAlchemy
-   Alembic
-   Environment Variables
-   Clean Architecture
-   SOLID Principles

------------------------------------------------------------------------

# Bonus Features

-   Duplicate Resume Detection
-   Semantic Resume Search
-   Configurable Similarity Threshold
-   Batch Evaluation
-   Re-evaluation when Job Description changes
-   Background Processing (Celery or FastAPI BackgroundTasks)
-   Unit Tests
-   Integration Tests

------------------------------------------------------------------------

# Code Quality Requirements

-   Python 3.12+
-   TypeScript
-   Next.js App Router
-   PEP 8 Compliance
-   Type Hints
-   Dependency Injection
-   Clean Architecture
-   SOLID Principles
-   Modular Services
-   Comprehensive Logging
-   Graceful Error Handling
-   File Validation
-   Environment Variables
-   Dockerized Services
-   Production-ready documentation