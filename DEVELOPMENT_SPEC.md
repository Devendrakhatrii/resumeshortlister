# Development & Deployment

The project provides separate Docker Compose configurations for development and production.

## Development

Use:

```bash
docker-compose -f docker-compose.dev.yml up
```

### Development Goals

The development environment must support rapid iteration without rebuilding Docker images for every code change.

Requirements:

- Source code is mounted into containers using bind mounts.
- FastAPI services use `uvicorn --reload`.
- Next.js runs using `next dev`.
- Environment variables are loaded from `.env`.
- Changing Python, TypeScript, or React code should immediately reflect inside the running containers.
- Changing `.env` values should only require restarting the affected container, **not rebuilding the image**.
- Database data is persisted using Docker volumes.
- Only dependency changes (such as modifying `requirements.txt` or `package.json`) require rebuilding the affected image.

Example:

```bash
docker-compose -f docker-compose.dev.yml up
```

If dependencies change:

```bash
docker-compose -f docker-compose.dev.yml up --build
```

or

```bash
docker-compose -f docker-compose.dev.yml build ai-service
docker-compose -f docker-compose.dev.yml up
```

---

## Production

Use:

```bash
docker-compose up -d --build
```

### Production Goals

Production images should be immutable and optimized.

Requirements:

- No bind-mounted source code.
- Multi-stage Docker builds where appropriate.
- Environment variables supplied externally.
- Optimized production images.
- Automatic restart policy.
- Health checks enabled.
- Persistent PostgreSQL volume.
- Services communicate over an internal Docker network.

---

## Docker Files

```
docker-compose.yml          # Production
docker-compose.dev.yml      # Development
```

### docker-compose.dev.yml

Designed for local development.

Features:

- Bind mounts for source code
- Hot reload
- FastAPI auto reload
- Next.js dev server
- Persistent PostgreSQL
- No rebuild required for source code changes

### docker-compose.yml

Designed for deployment.

Features:

- Production images
- No bind mounts
- Optimized builds
- Restart policies
- Health checks
- Internal networking