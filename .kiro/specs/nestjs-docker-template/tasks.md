# Implementation Plan: NestJS Docker Template

## Overview

Incrementally build the NestJS Docker template from the ground up: dependencies and configuration first, then the health module, then global middleware, then Docker artifacts, and finally documentation and tests. Each task wires its output into the running application before moving on.

## Tasks

- [x] 1. Install dependencies and configure TypeScript
  - Install runtime dependencies: `@nestjs/config`, `joi`, `class-validator`, `class-transformer`
  - Install dev dependency: `fast-check`
  - Enable `strict: true` in `tsconfig.json` and remove the weaker overrides (`noImplicitAny: false`, `strictBindCallApply: false`)
  - Verify `emitDecoratorMetadata` and `experimentalDecorators` remain enabled
  - _Requirements: 3.1, 3.2, 10.3_

- [x] 2. Scaffold directory structure and empty placeholder files
  - Create the following empty index/barrel or placeholder files so later tasks can import from them without errors:
    - `src/config/validation.schema.ts`
    - `src/common/filters/http-exception.filter.ts`
    - `src/common/decorators/.gitkeep`
    - `src/common/dto/.gitkeep`
    - `src/common/exceptions/.gitkeep`
    - `src/common/guards/.gitkeep`
    - `src/common/interceptors/.gitkeep`
    - `src/common/interfaces/.gitkeep`
    - `src/common/pipes/.gitkeep`
    - `src/common/utils/.gitkeep`
    - `src/database/database.module.ts` (scaffold only — empty NestJS module)
    - `src/docs/swagger.ts` (scaffold only — empty export)
  - _Requirements: 4.1, 4.3, 4.4, 4.5_

- [x] 3. Implement the Joi validation schema and register ConfigModule
  - [x] 3.1 Write `src/config/validation.schema.ts`
    - Define and export `validationSchema` as a `Joi.object` covering all 7 variables:
      `NODE_ENV` (string, valid: `'development' | 'production' | 'test'`, default `'development'`),
      `PORT` (number, default `3000`),
      `DB_HOST` (string, required),
      `DB_PORT` (number, default `5432`),
      `DB_NAME` (string, required),
      `DB_USER` (string, required),
      `DB_PASSWORD` (string, required)
    - Use flat `ConfigService.get()` keys — no namespace config files (`app.config.ts`, `database.config.ts`)
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 3.2 Register `ConfigModule` globally in `AppModule`
    - Import `ConfigModule.forRoot({ isGlobal: true, validationSchema })` in `src/app.module.ts`
    - Remove the default `AppController` and `AppService` imports if they are not needed for the template
    - _Requirements: 3.1, 3.4_

  - [ ]* 3.3 Write property tests for the validation schema (`src/config/validation.schema.spec.ts`)
    - Import `fast-check` and `validationSchema`
    - Write a `buildValidConfig()` helper with return type `Record<string, unknown>` that returns a fully valid config object
    - **Property 1: Missing required env var always fails validation**
      - `// Feature: nestjs-docker-template, Property 1: missing required env var always fails validation`
      - Use `fc.constantFrom('DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD')` as the arbitrary
      - For each sampled key, delete it from `buildValidConfig()` result and assert `error` is defined and `error.message` contains the key name (use `toContain` with the lowercase dot-notation form, e.g. `'db.host'` for `DB_HOST`)
      - Run with `{ numRuns: 100 }`
      - **Validates: Requirements 3.3**
    - **Property 2: Validation schema keys are documented in `.env.example`**
      - `// Feature: nestjs-docker-template, Property 2: validation schema keys are documented in .env.example`
      - Read `.env.example` as a string; use `fc.constantFrom(...schemaKeys)` where `schemaKeys` is derived from `validationSchema.describe().keys`
      - For each sampled key, assert `envExampleContent` contains the key using `toContain(key)`
      - Run with `{ numRuns: 100 }`
      - **Validates: Requirements 8.3**
    - Also write example-based tests: valid complete config passes; config missing a required field fails
    - _Requirements: 3.2, 3.3, 8.3_

- [x] 4. Implement the Health module
  - [x] 4.1 Create `src/modules/health/health.service.ts`
    - Define `HealthCheckResult` as `{ status: 'ok' }` (no `'error'` union member)
    - Implement `HealthService` with a single `check(): HealthCheckResult` method that returns `{ status: 'ok' }`
    - _Requirements: 2.1, 2.2, 2.4_

  - [ ]* 4.2 Write unit test for `HealthService` (`src/modules/health/health.service.spec.ts`)
    - Test that `check()` returns `{ status: 'ok' }`
    - _Requirements: 2.2, 10.1_

  - [x] 4.3 Create `src/modules/health/health.controller.ts`
    - Thin controller with `@Get()` on `@Controller('health')`
    - Inject `HealthService` and return `this.healthService.check()` directly
    - _Requirements: 2.1, 2.2, 4.6_

  - [x] 4.4 Create `src/modules/health/health.module.ts`
    - Declare `HealthController` and `HealthService`; do not export `HealthService` (not needed by other modules)
    - _Requirements: 2.4, 4.2_

  - [x] 4.5 Register `HealthModule` in `AppModule`
    - Add `HealthModule` to the `imports` array in `src/app.module.ts`
    - _Requirements: 2.1_

- [x] 5. Implement the global `HttpExceptionFilter`
  - [x] 5.1 Write `src/common/filters/http-exception.filter.ts`
    - Implement `HttpExceptionFilter` with `@Catch(HttpException)`
    - Use an inline type (not an exported interface) for the error response shape: `{ statusCode, message, timestamp, path }`
    - Extract `statusCode` and `message` from the exception; set `timestamp` to `new Date().toISOString()` and `path` to `request.url`
    - _Requirements: 4.1_

  - [ ]* 5.2 Write unit tests for `HttpExceptionFilter` (`src/common/filters/http-exception.filter.spec.ts`)
    - Test that a generic `HttpException` produces the correct JSON shape with all four fields
    - Test that a `NotFoundException` produces `statusCode: 404`
    - Mock `ArgumentsHost` and the Express request/response objects
    - _Requirements: 4.1_

- [x] 6. Update `main.ts` — bootstrap with global middleware
  - Rewrite `src/main.ts` to:
    - Call `NestFactory.create(AppModule)` first
    - Retrieve `ConfigService` via `app.get(ConfigService)` after creation (not before)
    - Register `ValidationPipe` globally with `{ whitelist: true, forbidNonWhitelisted: true, transform: true }`
    - Register `HttpExceptionFilter` globally via `app.useGlobalFilters()`
    - Call `app.enableShutdownHooks()`
    - Read `PORT` from `ConfigService.get<number>('PORT', 3000)`
    - Call `await app.listen(port)` and log the port with `Logger.log()`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 7. Checkpoint — verify the application starts and health endpoint works
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Update npm scripts in `package.json`
  - Change `test` script to `jest --forceExit`
  - Change `test:cov` script to `jest --coverage --forceExit`
  - Change `lint` script to `eslint "src/**/*.ts" "test/**/*.ts" --fix`
  - Leave all other scripts unchanged
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

- [x] 9. Write the E2E test for `GET /health`
  - Update `test/app.e2e-spec.ts` to:
    - Bootstrap the full NestJS application using `Test.createTestingModule`
    - Send `GET /health` with `supertest`
    - Assert HTTP status `200`
    - Assert response body is `{ status: 'ok' }`
    - Assert response time is under 500ms
  - _Requirements: 2.2, 2.3, 10.2_

- [x] 10. Create Docker artifacts
  - [x] 10.1 Write `Dockerfile` (production, multi-stage)
    - Stage 1 (`builder`): `FROM node:22-alpine`, `WORKDIR /app`, `COPY package*.json ./`, `RUN npm ci`, `COPY . .`, `RUN npm run build`
    - Stage 2 (`production`): `FROM node:22-alpine`, `WORKDIR /app`, create non-root user with `addgroup`/`adduser`, `COPY --from=builder` for `dist/`, `node_modules/`, and `package*.json`
    - In the production stage use `RUN npm ci --omit=dev` to install only production dependencies (do not copy `node_modules` from builder)
    - Use `ARG PORT=3000` followed by `EXPOSE $PORT` (not `EXPOSE ${PORT:-3000}`)
    - Set `USER appuser` before `CMD ["node", "dist/main"]`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 10.2 Write `Dockerfile.dev` (development, single-stage)
    - `FROM node:22-alpine`, `WORKDIR /app`, `COPY package*.json ./`, `RUN npm install`, `COPY . .`
    - `CMD ["npm", "run", "start:dev"]`
    - Source directory is bind-mounted at runtime; the `COPY . .` is a fallback
    - _Requirements: 6.1, 6.2, 6.3_

  - [x] 10.3 Write `docker-compose.yml`
    - `api` service: build from `Dockerfile.dev`, bind mount `.:/app`, anonymous volume `/app/node_modules`, port mapping `${PORT:-3000}:${PORT:-3000}`, `env_file: .env`, `depends_on: postgres: condition: service_healthy`
    - `postgres` service: `image: postgres:16-alpine`, `env_file: .env`, environment mapping for `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, named volume `postgres_data:/var/lib/postgresql/data`, healthcheck using `pg_isready`
    - Named volume `postgres_data` declared at the top level
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 10.4 Write `.dockerignore`
    - Exclude: `node_modules`, `dist`, `.git`, `.env*` (covers all env file variants), `*.md`, `coverage`, `.kiro`
    - _Requirements: 5.5_

- [x] 11. Create `.env.example`
  - Document all 7 variables with inline comments explaining each one
  - Include a comment on `NODE_ENV` listing the valid values: `development`, `production`, `test`
  - Use safe placeholder values (no real credentials)
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 12. Update `README.md`
  - Rewrite `README.md` to include all 10 required sections:
    1. Project description
    2. Requirements (Node.js version, Docker version)
    3. Installation (`git clone`, `npm install`, copy `.env.example`)
    4. Environment variables (table of all 7 variables)
    5. Running locally without Docker (`npm run start:dev`)
    6. Running with Docker Compose (`docker compose up`)
    7. Running tests (`npm run test`, `npm run test:e2e`, `npm run test:cov`)
    8. Project structure (annotated directory tree)
    9. Development conventions (module placement, config access, DTO usage)
    10. Common troubleshooting (port conflicts, missing env vars, Docker permission issues)
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [x] 13. Final checkpoint — full test suite passes
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `fast-check` with `numRuns: 100`
- `buildValidConfig()` must return `Record<string, unknown>` to allow key deletion without TypeScript errors
- The `logging.interceptor.ts` scaffold is intentionally omitted — add it only when implementing it fully
- `HealthCheckResult` uses only `{ status: 'ok' }` — the `'error'` union member is removed per design review
- `HttpErrorResponse` is an inline type inside the filter, not an exported interface
