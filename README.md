# NestJS Docker Template

A reusable NestJS backend template built for Docker-based development and production deployment. It includes environment validation, a global exception filter, a health endpoint, and a Docker Compose setup with PostgreSQL — ready to extend into a real API.

## Requirements

- Node.js 22+
- npm 10+
- Docker 24+ and Docker Compose v2 (for Docker-based workflow)

## Installation

```bash
git clone <your-repo-url> my-api
cd my-api
npm install
cp .env.example .env
```

Edit `.env` and fill in the required values (see [Environment Variables](#environment-variables) below).

## Environment Variables

All variables are validated at startup via Joi. The app will refuse to start if a required variable is missing.

| Variable                 | Type   | Required | Default       | Description                          |
|--------------------------|--------|----------|---------------|--------------------------------------|
| `NODE_ENV`               | string | No       | `development` | Runtime environment (`development`, `production`, `test`). Swagger UI is enabled only in `development` |
| `PORT`                   | number | No       | `3000`        | HTTP port the app listens on         |
| `DB_HOST`                | string | Yes      | —             | PostgreSQL hostname                  |
| `DB_PORT`                | number | No       | `5432`        | PostgreSQL port                      |
| `DB_NAME`                | string | Yes      | —             | PostgreSQL database name             |
| `DB_USER`                | string | Yes      | —             | PostgreSQL username                  |
| `DB_PASSWORD`            | string | Yes      | —             | PostgreSQL password                  |
| `REDIS_HOST`             | string | Yes      | —             | Redis hostname                       |
| `REDIS_PORT`             | number | No       | `6379`        | Redis port                           |
| `REDIS_PASSWORD`         | string | No       | —             | Redis password (leave empty if none) |
| `JWT_SECRET`             | string | Yes      | —             | Secret used to sign access tokens    |
| `JWT_REFRESH_SECRET`     | string | Yes      | —             | Secret used to sign refresh tokens   |
| `JWT_EXPIRES_IN`         | string | No       | `15m`         | Access token lifetime (e.g. `15m`, `1h`) |
| `JWT_REFRESH_EXPIRES_IN` | string | No       | `7d`          | Refresh token lifetime (e.g. `7d`, `30d`) |
| `THROTTLE_TTL_MS`        | number | No       | `60000`       | Global rate-limit window in milliseconds |
| `THROTTLE_LIMIT`         | number | No       | `100`         | Max requests per IP for the global window |

See `.env.example` for a ready-to-copy template with comments.

## Running Locally Without Docker

Make sure you have a PostgreSQL instance running and your `.env` is configured, then:

```bash
npm run start:dev
```

The app starts with hot-reload on `http://localhost:3000`. Verify it's up:

```bash
curl http://localhost:3000/api/health
# {"status":"ok"}
```

When `NODE_ENV=development` (the default), interactive API documentation is available at `http://localhost:3000/docs`.

## Running With Docker Compose

Docker Compose starts the API and a PostgreSQL container together. No local PostgreSQL needed.

```bash
docker compose up
```

The API is available at `http://localhost:3000`. The `api` service waits for PostgreSQL to pass its healthcheck before starting.

To rebuild the image after dependency changes:

```bash
docker compose up --build
```

To stop and remove containers:

```bash
docker compose down
```

To also remove the database volume:

```bash
docker compose down -v
```

## Running Tests

```bash
# Unit tests
npm run test

# Unit tests with coverage report
npm run test:cov

# End-to-end tests
npm run test:e2e
```

## Seeding the Database

Populates the database with test users. Safe to run multiple times — it is idempotent.

```bash
npm run seed
```

Do not run this in production. The seed script will abort if `NODE_ENV=production`.

## Project Structure

```
src/
├── main.ts                          # App bootstrap, global pipes, filters, shutdown hooks
├── app.module.ts                    # Root module — imports ConfigModule and feature modules
├── config/
│   └── validation.schema.ts         # Joi schema that validates all environment variables
├── common/                          # Shared code used across feature modules
│   ├── decorators/                  # Custom parameter and method decorators
│   ├── dto/                         # Shared DTOs (e.g. pagination, common responses)
│   ├── exceptions/                  # Custom exception classes
│   ├── filters/
│   │   └── http-exception.filter.ts # Global filter — normalises all HTTP error responses
│   ├── guards/
│   │   └── jwt-auth.guard.ts        # JWT guard — protects routes, returns typed 401 errors
│   ├── interceptors/                # Logging, transform, timeout interceptors
│   ├── interfaces/
│   │   └── authenticated-request.interface.ts  # Express Request extended with req.user
│   ├── pipes/                       # Custom validation/transform pipes
│   └── utils/                       # Pure utility functions
├── modules/
│   ├── health/                      # Health check endpoint (GET /api/health)
│   │   ├── health.controller.ts
│   │   ├── health.module.ts
│   │   └── health.service.ts
│   ├── auth/                        # Authentication — register, login, refresh, logout, change-password
│   │   ├── auth.controller.ts
│   │   ├── auth.module.ts
│   │   ├── auth.service.ts
│   │   ├── dto/                     # RegisterDto, LoginDto, RefreshTokenDto, ChangePasswordDto, etc.
│   │   ├── entities/
│   │   │   └── refresh-token.entity.ts
│   │   └── strategies/
│   │       └── jwt.strategy.ts      # Passport JWT strategy — validates token and injects req.user
│   └── users/                       # User profile — GET /api/users/me, PATCH /api/users/me
│       ├── users.controller.ts
│       ├── users.module.ts
│       ├── users.service.ts
│       ├── dto/                     # UserProfileDto, UpdateProfileDto
│       └── entities/
│           └── user.entity.ts
├── database/
│   ├── database.module.ts           # TypeORM async connection setup via ConfigService
│   └── seeds/
│       └── user.seed.ts             # Dev seed — creates 3 test users (run with npm run seed)
└── docs/
    └── swagger.ts                   # Swagger/OpenAPI setup — mounts /docs when NODE_ENV=development

test/
├── app.e2e-spec.ts                  # E2E tests against the running app
└── jest-e2e.json                    # Jest config for E2E tests
```

Auth endpoints use stricter rate limits in addition to the global limit:
- `POST /api/auth/register`: 5 requests / 10 minutes per IP
- `POST /api/auth/login`: 5 requests / minute per IP
- `POST /api/auth/refresh`: 12 requests / 5 minutes per IP
- `PATCH /api/auth/change-password`: 5 requests / 15 minutes per IP

## Development Conventions

**Adding a feature module**

Place it under `src/modules/<feature-name>/`. Each module should contain its own controller, service, and module file. Register it in `AppModule`.

```
src/modules/users/
├── users.controller.ts
├── users.service.ts
├── users.module.ts
└── dto/
    └── create-user.dto.ts
```

**Accessing configuration**

Always use `ConfigService` — never read `process.env` directly outside of `src/config/`.

```ts
constructor(private readonly config: ConfigService) {}

const dbHost = this.config.get<string>('DB_HOST');
```

**Validating request bodies**

Use DTOs with `class-validator` decorators. The global `ValidationPipe` (configured with `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) handles validation automatically.

```ts
export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  email: string;
}
```

**Shared vs feature code**

- Code used by more than one module → `src/common/`
- Code specific to one feature → inside that feature's module directory

**Error handling**

Throw NestJS built-in exceptions (`NotFoundException`, `BadRequestException`, etc.) from services. The global `HttpExceptionFilter` normalises all error responses to:

```json
{
  "statusCode": 404,
  "message": "User not found",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/users/99"
}
```

## Troubleshooting

**Port already in use**

```
Error: listen EADDRINUSE :::3000
```

Another process is using port 3000. Either stop it or change `PORT` in your `.env`:

```bash
PORT=3001
```

If using Docker Compose, the port mapping picks up the new value automatically.

**App fails to start — missing environment variables**

```
Error: "DB_HOST" is required
```

The Joi validation schema rejects the config at startup if a required variable is absent. Check that your `.env` file exists and contains all required variables. Compare against `.env.example`.

**Docker permission issues on Linux**

If `docker compose up` fails with a permission error, your user may not be in the `docker` group:

```bash
sudo usermod -aG docker $USER
newgrp docker
```

Then retry. If you're running rootless Docker, ensure the socket path is correct in your environment.

**Docker Compose — database not ready**

The `api` service uses `depends_on: condition: service_healthy` and waits for PostgreSQL's `pg_isready` healthcheck to pass before starting. If the API exits immediately, check the `postgres` container logs:

```bash
docker compose logs postgres
```

Common causes: wrong `DB_USER`/`DB_PASSWORD` in `.env`, or a stale volume with a different password. Remove the volume and retry:

```bash
docker compose down -v
docker compose up
```
