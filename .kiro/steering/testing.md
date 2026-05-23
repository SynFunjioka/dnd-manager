# Testing Standards

Testing should be practical and maintainable.

Use:

- Unit tests for services and pure logic.
- Integration tests for modules when needed.
- E2E tests for important API flows.

Testing rules:

- Tests must be readable.
- Test behavior, not implementation details.
- Use descriptive test names.
- Avoid brittle tests.
- Mock external dependencies.
- Prefer factories/builders for test data when needed.
- Do not overmock simple logic.

Every core module should have at least basic tests.