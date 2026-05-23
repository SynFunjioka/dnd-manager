# Design Document

## Overview

This document describes the technical design for the NestJS Docker Template — a reusable, production-ready NestJS backend scaffold. The template provides a clean starting point for real APIs with a modular architecture, centralized environment-variable validation, Docker support for both development and production, and comprehensive documentation.

The design prioritizes simplicity and readability over clever abstractions. Every structural decision is made to be immediately understandable to a developer cloning the repository for the first time.

### Goals

- Provide a working NestJS application that starts cleanly in both development and production modes.
- Enforce a consistent folder structure that scales without requiring refactoring.
- Centralize and validate all configuration at startup so the app fails fast on misconfiguration.
- Ship production-ready Docker artifacts (multi-stage `Dockerfile`, `Dockerfile.dev`, `docker-compose.yml`, `.dockerignore`).
- Include a health check endpoint suitable for container orchestration readiness probes.
- Provide a complete test scaffold (unit + e2e) so developers can write tests immediately.
- Document everything a developer needs to get started without asking questions.

### Non-Goals

- Implementing a full feature (users, auth, etc.) — the template provides the scaffold only.
- Database migrations or ORM integration — `src/database` is scaffolded but left for the developer to populate.
- Redis, message queues, or other optional services beyond PostgreSQL.

---

## Architecture

The application follows a standard NestJS layered architecture with strict separation of concerns:

```
HTTP Request
     │
     ▼
┌─────────────┐
│  Controller │  ← HTTP routing only, delegates to Service
└──────┬──────┘
       │
       ▼
┌─────────────┐
│   Service   │  ← Business logic and use cases
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Repository │  ← Data access (future, not in template)
│  / External │
└─────────────┘
```

### Module Dependency Graph

```
AppModule
├── ConfigModule (global)        ← src/config
├── HealthModule                 ← src/modules/health
└── (future feature modules)    ← src/modules/<feature>
```

`ConfigModule` is registered globally so `ConfigService` is available everywhere without re-importing.

### Request Lifecycle

```
Incoming Request
       │
       ▼
  Global Pipes (ValidationPipe)
       │
       ▼
  Global Filters (HttpExceptionFilter)
       │
       ▼
  Global Interceptors (LoggingInterceptor — optional)
       │
       ▼
  Controller → Service → Response
```

Global pipes, filters, and interceptors are registered in `main.ts` so they apply to every route automatically.

---

## Components and Interfaces

### Directory Structure

```
src/
├── main.ts                          # Bootstrap, global middleware registration
├── app.module.ts                    # Root module
├── config/
│   ├── app.config.ts                # Typed config accessor for app settings
│   ├── database.config.ts           # Typed config accessor for DB settings
│   └── validation.schema.ts         # Joi validation schema for all env vars
├── common/
│   ├── decorators/                  # Custom parameter/method decorators
│   ├── dto/                         # Shared DTOs (e.g., pagination)
│   ├── exceptions/                  # Custom exception classes
│   ├── filters/
│   │   └── http-exception.filter.ts # Global HTTP exception filter
│   ├── guards/                      # Shared guards (e.g., future auth guard)
│   ├── interceptors/
│   │   └── logging.interceptor.ts   # Optional request logging interceptor
│   ├── interfaces/                  # Shared TypeScript interfaces
│   ├── pipes/                       # Shared pipes
│   └── utils/                       # Pure utility functions
├── modules/
│   └── health/
│       ├── health.module.ts
│       ├── health.controller.ts
│       ├── health.service.ts
│       └── health.controller.spec.ts
├── database/
│   └── database.module.ts           # DB connection setup (scaffold only)
└── docs/
    └── swagger.ts                   # Swagger/OpenAPI setup (scaffold only)

test/
├── app.e2e-spec.ts                  # E2E test for /health
└── jest-e2e.json                    # Jest config for e2e tests
```

### `main.ts` — Bootstrap

Responsibilities:
- Create the NestJS application instance.
- Register `ValidationPipe` globally with `whitelist: true` and `forbidNonWhitelisted: true`.
- Register the global `HttpExceptionFilter`.
- Enable graceful shutdown (`app.enableShutdownHooks()`).
- Read `PORT` from `ConfigService` and log the listening port.

```typescript
// Pseudocode — actual implementation in tasks phase
const app = await NestFactory.create(AppModule);
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
app.useGlobalFilters(new HttpExceptionFilter());
app.enableShutdownHooks();
const port = configService.get<number>('PORT', 3000);
await app.listen(port);
logger.log(`Application listening on port ${port}`);
```

### `ConfigModule` — `src/config`

The configuration layer uses `@nestjs/config` with a Joi validation schema. It is the **only** place in the codebase that interacts with `process.env`.

**`validation.schema.ts`** defines a Joi object schema covering all required and optional environment variables. If validation fails at startup, NestJS throws and the process exits with a descriptive error.

**`app.config.ts`** and **`database.config.ts`** are typed factory functions registered as `ConfigModule` namespaces, providing typed access via `ConfigService.get('app.port')` rather than raw string keys.

```typescript
// validation.schema.ts
export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
});
```

`ConfigModule` is registered in `AppModule` with `isGlobal: true` so it does not need to be imported in feature modules.

### `HealthModule` — `src/modules/health`

A minimal feature module following the standard NestJS module pattern.

**`HealthController`** — thin controller:
- Route: `GET /health`
- Delegates to `HealthService.check()`
- Returns the service result directly

**`HealthService`** — contains the logic:
- `check()` returns `{ status: 'ok' }`
- Designed to be easily extended (e.g., adding DB ping checks)

**Interface:**

```typescript
interface HealthCheckResult {
  status: 'ok' | 'error';
}
```

### `HttpExceptionFilter` — `src/common/filters`

A global exception filter that catches all `HttpException` instances and formats them into a consistent JSON error response:

```json
{
  "statusCode": 404,
  "message": "Not Found",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/some/path"
}
```

This prevents NestJS's default inconsistent error shapes from leaking to clients.

### Docker Artifacts

#### `Dockerfile` (production, multi-stage)

```
Stage 1: builder
  FROM node:22-alpine
  WORKDIR /app
  COPY package*.json ./
  RUN npm ci
  COPY . .
  RUN npm run build

Stage 2: production
  FROM node:22-alpine
  WORKDIR /app
  RUN addgroup -S appgroup && adduser -S appuser -G appgroup
  COPY --from=builder /app/dist ./dist
  COPY --from=builder /app/node_modules ./node_modules
  COPY --from=builder /app/package*.json ./
  USER appuser
  EXPOSE ${PORT:-3000}
  CMD ["node", "dist/main"]
```

Key decisions:
- Alpine LTS base keeps the image small (~180 MB vs ~900 MB for full Debian).
- `npm ci` in the builder ensures a clean, reproducible install.
- Only `dist/` and `node_modules/` are copied to the production stage — no source files, no dev tools.
- Non-root user (`appuser`) is created and used in the production stage for security.

#### `Dockerfile.dev` (development, single-stage)

```
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
CMD ["npm", "run", "start:dev"]
```

The source directory is bind-mounted at runtime via `docker-compose.yml`, so the `COPY . .` in the image is a fallback. Hot-reload works because `nest start --watch` uses `chokidar` to watch the mounted source files.

#### `docker-compose.yml`

```yaml
services:
  api:
    build:
      context: .
      dockerfile: Dockerfile.dev
    volumes:
      - .:/app
      - /app/node_modules        # anonymous volume prevents host node_modules from overwriting container's
    ports:
      - "${PORT:-3000}:${PORT:-3000}"
    env_file: .env
    depends_on:
      postgres:
        condition: service_healthy

  postgres:
    image: postgres:16-alpine
    env_file: .env
    environment:
      POSTGRES_DB: ${DB_NAME}
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER} -d ${DB_NAME}"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

Key decisions:
- `depends_on` with `condition: service_healthy` ensures the API does not start until PostgreSQL is accepting connections.
- The anonymous volume `/app/node_modules` prevents the host's `node_modules` (which may be missing or built for a different OS) from shadowing the container's installed modules.
- Named volume `postgres_data` persists database state across `docker compose down` / `docker compose up` cycles.

#### `.dockerignore`

```
node_modules
dist
.git
.env
*.md
coverage
.kiro
```

Prevents large directories and sensitive files from being sent to the Docker build context.

---

## Data Models

### Environment Variables

All environment variables are defined in `.env.example` and validated at startup via the Joi schema.

| Variable      | Type   | Required | Default       | Description                        |
|---------------|--------|----------|---------------|------------------------------------|
| `NODE_ENV`    | string | No       | `development` | Runtime environment                |
| `PORT`        | number | No       | `3000`        | HTTP port the app listens on       |
| `DB_HOST`     | string | Yes      | —             | PostgreSQL hostname                |
| `DB_PORT`     | number | No       | `5432`        | PostgreSQL port                    |
| `DB_NAME`     | string | Yes      | —             | PostgreSQL database name           |
| `DB_USER`     | string | Yes      | —             | PostgreSQL username                |
| `DB_PASSWORD` | string | Yes      | —             | PostgreSQL password                |

### `HealthCheckResult`

```typescript
interface HealthCheckResult {
  status: 'ok' | 'error';
}
```

Used as the response type for `GET /health`. Kept minimal intentionally — the template demonstrates the pattern; developers extend it with real checks (DB ping, memory, etc.).

### HTTP Error Response Shape

```typescript
interface HttpErrorResponse {
  statusCode: number;
  message: string;
  timestamp: string; // ISO 8601
  path: string;
}
```

Produced by `HttpExceptionFilter` for all unhandled `HttpException` instances.

### npm Scripts

| Script        | Command                                    | Purpose                              |
|---------------|--------------------------------------------|--------------------------------------|
| `start:dev`   | `nest start --watch`                       | Development with hot-reload          |
| `start:prod`  | `node dist/main`                           | Run compiled production output       |
| `build`       | `nest build`                               | Compile TypeScript to `dist/`        |
| `test`        | `jest`                                     | Run unit tests once                  |
| `test:e2e`    | `jest --config ./test/jest-e2e.json`       | Run e2e tests once                   |
| `test:cov`    | `jest --coverage`                          | Unit tests with coverage report      |
| `lint`        | `eslint "{src,apps,libs,test}/**/*.ts" --fix` | Lint and auto-fix                  |
| `format`      | `prettier --write "src/**/*.ts" "test/**/*.ts"` | Format all source files         |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

After analyzing all acceptance criteria, two universal properties emerge that are suitable for property-based testing. The majority of requirements in this template are structural/configuration checks (SMOKE) or specific behavioral examples (EXAMPLE), which are better served by unit and e2e tests. The two properties below test pure logic — the Joi validation schema and the env documentation completeness invariant — making them ideal candidates for PBT.

### Property 1: Missing required environment variable always fails validation

*For any* required environment variable defined in the Joi validation schema, removing it from an otherwise fully valid configuration object SHALL cause the schema validation to return an error with a descriptive message identifying the missing field.

**Validates: Requirements 3.3**

**Rationale:** This property ensures the validation schema is correctly configured for every required field. Running it across all required fields (and combinations) catches cases where a field is accidentally marked optional or has an unintended default. The test generates a valid config, then removes each required key in turn and asserts that validation fails.

---

### Property 2: Validation schema keys are documented in `.env.example`

*For any* environment variable key that appears in the Joi validation schema, that key SHALL also appear as a documented entry in `.env.example`.

**Validates: Requirements 8.3**

**Rationale:** This property enforces that the schema and the documentation file stay in sync. When a developer adds a new required variable to the schema, this property will fail until `.env.example` is updated. It is a pure string-matching check — cost-free to run many times.

---

## Error Handling

### Startup Errors

| Scenario | Behavior |
|---|---|
| Required env var missing | Joi throws at `ConfigModule` initialization; NestJS logs the error and exits with a non-zero code |
| Invalid env var type/value | Same as above — Joi provides a descriptive message identifying the field and constraint |
| Port already in use | Node.js `EADDRINUSE` error is thrown; the process exits |

### HTTP Errors

All HTTP errors are handled by the global `HttpExceptionFilter`. It catches any `HttpException` (and subclasses) and returns a consistent JSON shape:

```json
{
  "statusCode": 400,
  "message": "Validation failed: name must be a string",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "path": "/api/resource"
}
```

Unhandled exceptions (non-`HttpException`) are caught by NestJS's built-in fallback and return a `500 Internal Server Error`. Internal error details are never exposed to the client.

### Validation Errors

The global `ValidationPipe` is configured with:
- `whitelist: true` — strips unknown properties from request bodies silently.
- `forbidNonWhitelisted: true` — throws `BadRequestException` if unknown properties are present.
- `transform: true` — automatically transforms plain objects to DTO class instances.

This means invalid request bodies produce a `400 Bad Request` with a descriptive message before the request reaches the controller.

### Graceful Shutdown

`app.enableShutdownHooks()` is called in `main.ts`. When `SIGTERM` or `SIGINT` is received, NestJS:
1. Stops accepting new connections.
2. Calls `onModuleDestroy()` on all modules that implement it.
3. Exits cleanly.

This is essential for zero-downtime deployments in container orchestration environments (Kubernetes, ECS).

---

## Testing Strategy

### Overview

The template uses a dual testing approach:
- **Unit tests** (`*.spec.ts` in `src/`) — test individual services and pure logic in isolation.
- **E2E tests** (`test/*.e2e-spec.ts`) — test the full HTTP request/response cycle.

Property-based tests are used for the two universal properties identified above, using [fast-check](https://github.com/dubzzz/fast-check) as the PBT library. Fast-check integrates cleanly with Jest and supports TypeScript natively.

### Unit Tests

**`HealthService`** (`src/modules/health/health.service.spec.ts`):
- `check()` returns `{ status: 'ok' }`.

**`HttpExceptionFilter`** (`src/common/filters/http-exception.filter.spec.ts`):
- Given an `HttpException`, the filter returns the correct JSON shape with `statusCode`, `message`, `timestamp`, and `path`.
- Given a `NotFoundException`, the filter returns `statusCode: 404`.

**Joi Validation Schema** (`src/config/validation.schema.spec.ts`):
- Valid complete config passes validation.
- Config with all required fields present passes.
- **Property 1 (PBT)**: For each required key, removing it from a valid config causes validation to fail with a message referencing that key. Run with `fast-check` generating all required key names.
- **Property 2 (PBT)**: For each key in the Joi schema, it appears in `.env.example`. Run with `fast-check` generating schema key names.

### E2E Tests

**`GET /health`** (`test/app.e2e-spec.ts`):
- Returns HTTP `200`.
- Response body is `{ status: 'ok' }`.
- Response time is under 500ms.

### Property-Based Test Configuration

```typescript
// Example: Property 1 — missing required env var fails validation
import fc from 'fast-check';

it('Property 1: missing required env var always fails validation', () => {
  // Feature: nestjs-docker-template, Property 1: missing required env var always fails validation
  const requiredKeys = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  fc.assert(
    fc.property(fc.constantFrom(...requiredKeys), (missingKey) => {
      const validConfig = buildValidConfig();
      delete validConfig[missingKey];
      const { error } = validationSchema.validate(validConfig, { abortEarly: false });
      expect(error).toBeDefined();
      expect(error!.message).toContain(missingKey.toLowerCase().replace(/_/g, '.') /* or key name */);
    }),
    { numRuns: 100 }
  );
});
```

Each property test runs a minimum of **100 iterations** (`numRuns: 100`).

Tag format for each property test comment:
```
// Feature: nestjs-docker-template, Property {N}: {property_text}
```

### Test Configuration Files

**`package.json` jest config** (unit tests):
```json
{
  "rootDir": "src",
  "testRegex": ".*\\.spec\\.ts$",
  "collectCoverageFrom": ["**/*.(t|j)s"],
  "coverageDirectory": "../coverage"
}
```

**`test/jest-e2e.json`** (e2e tests):
```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": ".e2e-spec.ts$",
  "transform": { "^.+\\.(t|j)s$": "ts-jest" }
}
```

Running `npm run test` executes only unit tests (rootDir is `src`). Running `npm run test:e2e` executes only e2e tests via the separate config.

### Testing Conventions

- Test behavior, not implementation details.
- Use descriptive `it()` names that read as sentences.
- Mock external dependencies (database, external APIs) in unit tests.
- Do not mock the module under test.
- Use factory helpers for test data when the same shape is needed in multiple tests.
- Avoid brittle assertions on internal state — assert on observable outputs.
