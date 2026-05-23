# Docker Standards

This project must be Docker-friendly.

Generate and maintain:

- `Dockerfile`
- `Dockerfile.dev` when useful
- `docker-compose.yml`
- `.dockerignore`
- `.env.example`

Docker rules:

- Use multi-stage builds for production.
- Do not run production containers as root.
- Keep image size reasonable.
- Install only production dependencies in production image.
- Use bind mounts only for development.
- Keep database, API, and optional services separated.
- Use environment variables instead of hardcoded values.
- Make local development simple with `docker compose up`.

Preferred services:

- api
- postgres
- redis, only if required
- adminer or pgadmin, optional

The generated template should support:

- Local development without Docker.
- Local development with Docker Compose.
- Production-oriented Docker image.