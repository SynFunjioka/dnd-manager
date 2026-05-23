# NestJS Standards

When generating NestJS code, follow these rules:

## Controllers

Controllers must:

- Be thin.
- Use DTOs for request bodies and query params.
- Use explicit route names.
- Return typed responses when reasonable.
- Avoid business logic.

Example:

```ts
@Post()
create(@Body() dto: CreateUserDto) {
  return this.usersService.create(dto);
}

## Services

Services must:

- Contain business logic.
- Be easy to test.
- Use dependency injection.
- Avoid direct access to environment variables.
- Avoid framework-specific logic unless necessary.

## DTOs

DTOs must:

- Use class-validator.
- Use class-transformer when needed.
- Be explicit.
- Avoid optional fields unless truly optional.

## Modules

Modules must:

- Export only what other modules need.
- Keep providers local by default.
- Avoid global modules unless justified.

## Error Handling

Use NestJS exceptions:

- BadRequestException
- NotFoundException
- ConflictException
- UnauthorizedException
- ForbiddenException
- InternalServerErrorException

Do not throw raw strings.
Do not expose internal implementation details in errors.

## Configuration

Use @nestjs/config.

Environment variables must be validated.

Do not access process.env directly outside configuration files.