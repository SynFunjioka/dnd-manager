# Architecture Guidelines

Use a modular NestJS architecture.

Prefer this structure:

src/
  app.module.ts
  main.ts
  config/
  common/
    decorators/
    dto/
    exceptions/
    filters/
    guards/
    interceptors/
    interfaces/
    pipes/
    utils/
  modules/
    health/
    users/
    auth/
  database/
  docs/

Architecture rules:

- Each feature must live inside `src/modules/<feature>`.
- Shared reusable code must live inside `src/common`.
- Global configuration must live inside `src/config`.
- Database-related configuration must live inside `src/database`.
- Avoid circular dependencies.
- Avoid putting business logic in controllers.
- Controllers should only handle HTTP concerns.
- Services should contain use cases and business logic.
- DTOs must validate input using `class-validator`.
- Use dependency injection consistently.
- Prefer composition over inheritance.
- Do not create abstractions before there is a clear need.