# Code Quality Standards

Prioritize:

1. Readability
2. Simplicity
3. Reusability
4. Scalability
5. Performance

Rules:

- Use descriptive names.
- Avoid abbreviations unless widely understood.
- Avoid large files.
- Avoid functions with too many responsibilities.
- Avoid premature abstraction.
- Avoid magic values.
- Extract constants when values have business meaning.
- Prefer small services and focused modules.
- Keep code consistent with existing project style.
- Use strict TypeScript when possible.
- Do not use `any` unless absolutely necessary.
- Prefer explicit interfaces/types for public contracts.
- Avoid deeply nested conditionals.
- Prefer early returns.

Design patterns may be used, but only when they solve a real problem.

Allowed patterns when appropriate:

- Repository pattern
- Factory pattern
- Strategy pattern
- Adapter pattern
- Facade pattern
- Decorator pattern
- Dependency Injection
- Specification pattern

Do not force patterns into simple code.
If a simple function is enough, use a simple function.