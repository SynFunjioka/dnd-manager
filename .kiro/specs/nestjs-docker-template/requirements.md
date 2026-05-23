# Requirements Document

## Introduction

This feature defines the requirements for a reusable NestJS backend template optimized for Docker-based development and production deployment. The template serves as a starting point for real production APIs, providing a clean modular architecture, centralized configuration with validation, Docker support for both local development and production, and comprehensive documentation. The goal is simplicity, readability, and scalability without overengineering.

## Glossary

- **Template**: The NestJS project scaffold that developers clone as a starting point for new backend APIs.
- **Application**: The NestJS server process that handles HTTP requests.
- **Configuration_Module**: The NestJS module responsible for loading and validating environment variables using `@nestjs/config`.
- **Health_Module**: The NestJS feature module that exposes a health check endpoint.
- **Common_Layer**: The `src/common` directory containing shared, reusable code such as filters, guards, interceptors, pipes, decorators, DTOs, and utilities.
- **Feature_Module**: A self-contained NestJS module placed under `src/modules/<feature>` that encapsulates a specific domain concern.
- **Dockerfile**: The multi-stage Docker build file used to produce a production-ready container image.
- **Dockerfile_Dev**: The Docker build file optimized for local development with hot-reload support.
- **Compose_File**: The `docker-compose.yml` file that orchestrates the API and supporting services for local development.
- **Environment_File**: The `.env` file containing runtime environment variable values, not committed to version control.
- **Env_Example**: The `.env.example` file documenting all required and optional environment variables with descriptions.
- **Non_Root_User**: A Linux user account inside the Docker container that does not have root privileges, used for security in production.
- **Controller**: A NestJS class decorated with `@Controller` that handles HTTP routing and delegates to services.
- **Service**: A NestJS injectable class that contains business logic and use cases.
- **DTO**: A Data Transfer Object class that uses `class-validator` decorators to validate incoming request data.

---

## Requirements

### Requirement 1: Application Bootstrap

**User Story:** As a developer cloning the template, I want the application to start successfully in both development and production modes, so that I can verify the setup works before adding my own features.

#### Acceptance Criteria

1. WHEN the `npm run start:dev` command is executed, THE Application SHALL start and listen on the port defined by the `PORT` environment variable.
2. IF the `PORT` environment variable is not set, THEN THE Application SHALL default to port `3000`.
3. WHEN the application starts, THE Application SHALL log the port it is listening on.
4. WHEN the `npm run start:prod` command is executed against the compiled output, THE Application SHALL start successfully without TypeScript compilation errors.
5. THE Application SHALL enable graceful shutdown by listening for termination signals (`SIGTERM`, `SIGINT`).

---

### Requirement 2: Health Check Endpoint

**User Story:** As a developer or infrastructure operator, I want a health check endpoint, so that I can verify the application is running and integrate it with container orchestration readiness probes.

#### Acceptance Criteria

1. THE Health_Module SHALL expose a `GET /health` endpoint.
2. WHEN a `GET /health` request is received, THE Health_Module SHALL respond with HTTP status `200` and a JSON body containing a `status` field with the value `"ok"`.
3. WHEN a `GET /health` request is received, THE Health_Module SHALL respond within 500ms under normal operating conditions.
4. THE Health_Module SHALL be placed under `src/modules/health` following the Feature_Module convention.

---

### Requirement 3: Environment-Based Configuration

**User Story:** As a developer, I want all environment variables to be centralized and validated at startup, so that the application fails fast with a clear error when required configuration is missing or invalid.

#### Acceptance Criteria

1. THE Configuration_Module SHALL use `@nestjs/config` to load environment variables from the `Environment_File`.
2. WHEN the application starts, THE Configuration_Module SHALL validate all required environment variables using a schema defined with `joi` or `class-validator`/`class-transformer`.
3. IF a required environment variable is missing or invalid at startup, THEN THE Configuration_Module SHALL throw a descriptive error and prevent the application from starting.
4. THE Configuration_Module SHALL be placed under `src/config` and registered globally in `AppModule`.
5. THE Application SHALL access environment variables exclusively through the `ConfigService` provided by `@nestjs/config`.
6. IF any module accesses `process.env` directly outside of `src/config`, THEN THE Application SHALL be considered non-compliant with this requirement.

---

### Requirement 4: Modular Project Architecture

**User Story:** As a developer using the template, I want a clear and consistent folder structure, so that I know exactly where to place new code as the project grows.

#### Acceptance Criteria

1. THE Template SHALL organize shared reusable code under `src/common`, with subdirectories for `decorators`, `dto`, `exceptions`, `filters`, `guards`, `interceptors`, `interfaces`, `pipes`, and `utils`.
2. THE Template SHALL organize feature-specific code under `src/modules/<feature-name>`, with each Feature_Module containing its own controller, service, module file, and DTOs.
3. THE Template SHALL place all configuration logic under `src/config`.
4. THE Template SHALL place all database-related configuration and setup under `src/database`.
5. THE Template SHALL place API documentation setup under `src/docs`.
6. WHEN a Controller is implemented, THE Controller SHALL contain only HTTP routing logic and SHALL delegate all business logic to the corresponding Service.
7. WHEN a Service is implemented, THE Service SHALL contain business logic and use cases and SHALL NOT contain HTTP-specific logic.
8. WHEN a DTO is implemented, THE DTO SHALL use `class-validator` decorators to validate all input fields.

---

### Requirement 5: Production-Ready Dockerfile

**User Story:** As a developer deploying the template, I want a production-ready Dockerfile, so that I can build a secure, minimal container image suitable for production environments.

#### Acceptance Criteria

1. THE Dockerfile SHALL use a multi-stage build with at least a `builder` stage and a `production` stage.
2. WHEN the production image is built, THE Dockerfile SHALL install only production dependencies, excluding `devDependencies`.
3. WHEN the production container runs, THE Dockerfile SHALL execute the application as a Non_Root_User.
4. THE Dockerfile SHALL use an official Node.js LTS Alpine base image to minimize image size.
5. WHEN the production image is built, THE Dockerfile SHALL copy only the compiled `dist` output and `node_modules` into the production stage.
6. THE Dockerfile SHALL expose the port defined by the `PORT` build argument, defaulting to `3000`.

---

### Requirement 6: Development Dockerfile

**User Story:** As a developer, I want a development-specific Dockerfile, so that I can run the application inside Docker with hot-reload during local development.

#### Acceptance Criteria

1. THE Dockerfile_Dev SHALL install all dependencies including `devDependencies`.
2. WHEN the development container starts, THE Dockerfile_Dev SHALL run the application in watch mode using `npm run start:dev`.
3. THE Dockerfile_Dev SHALL support bind mounts so that local source code changes are reflected inside the container without rebuilding the image.

---

### Requirement 7: Docker Compose for Local Development

**User Story:** As a developer, I want a single `docker compose up` command to start the full local development environment, so that I can get started without manual setup steps.

#### Acceptance Criteria

1. THE Compose_File SHALL define an `api` service that builds from `Dockerfile_Dev` and mounts the project source directory.
2. THE Compose_File SHALL define a `postgres` service using an official PostgreSQL image.
3. WHEN `docker compose up` is executed, THE Compose_File SHALL start both the `api` and `postgres` services.
4. THE Compose_File SHALL load environment variables from the `Environment_File` for all services.
5. THE Compose_File SHALL define a named volume for PostgreSQL data persistence across container restarts.
6. THE `api` service SHALL declare a dependency on the `postgres` service so that the database starts before the API.
7. THE Compose_File SHALL expose the `api` service port to the host machine.

---

### Requirement 8: Environment Variable Documentation

**User Story:** As a developer cloning the template, I want a documented `.env.example` file, so that I know exactly which environment variables to configure before running the application.

#### Acceptance Criteria

1. THE Env_Example SHALL document every environment variable used by the Application, the Compose_File, and the Configuration_Module.
2. WHEN a new environment variable is added to the Application, THE Env_Example SHALL be updated to include it with a descriptive comment.
3. THE Env_Example SHALL include variables for: application port, Node.js environment (`NODE_ENV`), database host, database port, database name, database user, and database password.
4. THE Env_Example SHALL use placeholder values that are safe to commit to version control and SHALL NOT contain real credentials.

---

### Requirement 9: npm Scripts

**User Story:** As a developer, I want a complete set of npm scripts, so that I can perform all common development tasks without memorizing long commands.

#### Acceptance Criteria

1. THE Template SHALL provide a `start:dev` script that starts the application in watch mode.
2. THE Template SHALL provide a `start:prod` script that runs the compiled production output.
3. THE Template SHALL provide a `build` script that compiles TypeScript to the `dist` directory.
4. THE Template SHALL provide a `test` script that runs all unit tests once.
5. THE Template SHALL provide a `test:e2e` script that runs all end-to-end tests once.
6. THE Template SHALL provide a `test:cov` script that runs tests and generates a coverage report.
7. THE Template SHALL provide a `lint` script that runs ESLint with auto-fix.
8. THE Template SHALL provide a `format` script that runs Prettier on all source files.

---

### Requirement 10: Testing Structure

**User Story:** As a developer, I want a testing structure already in place, so that I can write tests immediately without configuring Jest or setting up test utilities.

#### Acceptance Criteria

1. THE Template SHALL include a unit test for the Health_Module service verifying that the health check returns `{ status: "ok" }`.
2. THE Template SHALL include an end-to-end test for the `GET /health` endpoint verifying the HTTP status code is `200` and the response body contains `{ status: "ok" }`.
3. THE Template SHALL configure Jest to collect coverage from all TypeScript source files under `src`.
4. THE Template SHALL configure a separate Jest configuration for end-to-end tests under `test/jest-e2e.json`.
5. WHEN `npm run test` is executed, THE Template SHALL run only unit tests and SHALL NOT run end-to-end tests.

---

### Requirement 11: Project Documentation

**User Story:** As a developer cloning the template for the first time, I want a comprehensive README, so that I can understand the project, set it up, and start developing without needing to ask questions.

#### Acceptance Criteria

1. THE Template SHALL include a `README.md` that contains the following sections: project description, requirements, installation, environment variables, running locally without Docker, running with Docker Compose, running tests, project structure, development conventions, and common troubleshooting.
2. WHEN the project structure changes, THE README SHALL be updated to reflect the current directory layout.
3. THE README SHALL include the exact commands required to start the application in development mode both with and without Docker.
4. THE README SHALL document the purpose of each top-level directory under `src`.
5. THE README SHALL include a troubleshooting section covering at least: port conflicts, missing environment variables, and Docker permission issues.
