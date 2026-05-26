# Implementation Plan: User Authentication

## Overview

Implementación del módulo de autenticación y gestión de usuarios para el sistema de gestión de campañas de D&D 5e. El módulo se divide en `UsersModule` y `AuthModule`, con JWT de doble token (access + refresh), bcrypt para hashing de contraseñas, y refresh tokens persistidos en PostgreSQL para permitir rotación y revocación explícita.

## Tasks

- [x] 1. Instalar dependencias y configurar variables de entorno
  - Instalar dependencias de producción: `npm install @nestjs/passport passport passport-jwt @nestjs/jwt bcrypt typeorm @nestjs/typeorm pg ioredis uuid`
  - Instalar dependencias de desarrollo: `npm install --save-dev @types/passport-jwt @types/bcrypt @types/uuid`
  - Agregar script `seed` en `package.json`: `"seed": "ts-node --transpile-only -r tsconfig-paths/register src/database/seeds/user.seed.ts"`
  - Agregar variables JWT y Redis a `.env.example`: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN=15m`, `JWT_REFRESH_EXPIRES_IN=7d`, `REDIS_HOST`, `REDIS_PORT=6379`, `REDIS_PASSWORD` (opcional)
  - Agregar validación de variables en `src/config/validation.schema.ts`: JWT (required/defaults) + Redis (`REDIS_HOST` required, `REDIS_PORT` default 6379, `REDIS_PASSWORD` optional)
  - _Requirements: 2.5, 2.6_

- [x] 2. Configurar DatabaseModule con TypeORM
  - [x] 2.1 Implementar `DatabaseModule` con `TypeOrmModule.forRootAsync()`
    - Reemplazar el scaffold vacío en `src/database/database.module.ts` con `TypeOrmModule.forRootAsync()` usando `ConfigService`
    - Configurar `host`, `port`, `database`, `username`, `password` desde variables de entorno
    - Establecer `autoLoadEntities: true` y `synchronize: true` (solo para desarrollo)
    - Registrar `DatabaseModule` en `AppModule`
    - _Requirements: 1.1_

- [x] 2.2 Crear `RedisModule` y `TokenBlacklistService`
  - Crear `src/redis/redis.module.ts` como módulo global que provee un cliente `ioredis` configurado con `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`
  - Crear `src/redis/token-blacklist.service.ts` con métodos `blacklist(jti, ttlSeconds)` e `isBlacklisted(jti)`
  - Registrar `RedisModule` en `AppModule` antes de `AuthModule`
  - _Requirements: 4.1, 5.1_

- [x] 3. Crear entidades TypeORM
  - [x] 3.1 Crear entidad `User` en `src/modules/users/entities/user.entity.ts`
    - Definir `@Entity('users')` con campos: `id` (uuid), `email` (unique), `username` (unique), `passwordHash` con `@Column({ name: 'password_hash' })` explícito, `fullName` con `@Column({ nullable: true, name: 'full_name' })`, `createdAt`, `updatedAt`
    - Agregar relación `@OneToMany` hacia `RefreshToken`
    - _Requirements: 1.1, 1.7_

  - [x] 3.2 Crear entidad `RefreshToken` en `src/modules/auth/entities/refresh-token.entity.ts`
    - Definir `@Entity('refresh_tokens')` con campos: `id` (uuid), `tokenHash` con `@Column({ name: 'token_hash' })`, `userId` con `@Column({ name: 'user_id' })`, `expiresAt` con `@Column({ name: 'expires_at' })`, `revokedAt` con `@Column({ name: 'revoked_at', nullable: true })`, `createdAt`
    - Agregar relación `@ManyToOne` hacia `User` con `@JoinColumn({ name: 'user_id' })` y `onDelete: 'CASCADE'`
    - Agregar índices `@Index` sobre `tokenHash` y `userId`
    - **IMPORTANTE**: Esta entidad vive en `src/modules/auth/entities/`, NO en `src/modules/users/entities/`
    - _Requirements: 3.1, 3.4, 4.1_

- [x] 4. Crear módulo y servicio de usuarios
  - [x] 4.1 Crear `UsersModule` y `UsersService`
    - Crear `src/modules/users/users.module.ts` importando `TypeOrmModule.forFeature([User])` y exportando `UsersService`
    - Crear `src/modules/users/users.service.ts` con métodos: `findById`, `findByEmail`, `getProfile`, `updateProfile`
    - `getProfile` debe retornar `UserProfileDto` sin `passwordHash` ni datos de refresh tokens
    - `updateProfile` solo permite modificar `username` y `fullName`; lanza `ConflictException` si el nuevo username ya existe en otro usuario
    - `findById` lanza `NotFoundException` si el usuario no existe
    - _Requirements: 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 7.4_

  - [x]* 4.2 Escribir tests unitarios para `UsersService`
    - Test: `getProfile` retorna campos públicos sin `passwordHash`
    - Test: `getProfile` con usuario inexistente lanza `NotFoundException`
    - Test: `updateProfile` actualiza solo `username` y `fullName`
    - Test: `updateProfile` con username duplicado lanza `ConflictException`
    - Test: `updateProfile` ignora campos `email` y `password` en el payload
    - _Requirements: 6.1, 6.2, 6.3, 7.1, 7.2, 7.4_

- [x] 5. Crear DTOs de usuarios y autenticación
  - [x] 5.1 Crear DTOs de usuarios en `src/modules/users/dto/`
    - Crear `update-profile.dto.ts` con `username` (opcional, 3-30 chars) y `fullName` (opcional, max 100 chars) usando `class-validator`
    - Crear `user-profile.dto.ts` con campos públicos: `id`, `username`, `email`, `fullName`, `createdAt`, `updatedAt`
    - _Requirements: 7.1, 7.3, 6.1_

  - [x] 5.2 Crear DTOs de autenticación en `src/modules/auth/dto/`
    - Crear `register.dto.ts`: `email` (`@IsEmail`), `username` (3-30 chars), `password` (min 8 chars)
    - Crear `login.dto.ts`: `email` (`@IsEmail`), `password` (min 1 char)
    - Crear `refresh-token.dto.ts`: `refreshToken` (`@IsString`, `@IsNotEmpty`)
    - Crear `change-password.dto.ts`: `currentPassword` (min 1 char), `newPassword` (min 8 chars)
    - Crear `auth-response.dto.ts` con `accessToken`, `refreshToken`, `user: UserProfileDto`
    - Crear `tokens.dto.ts` con `accessToken` y `refreshToken`
    - _Requirements: 1.5, 1.6, 8.4_

  - [ ]* 5.3 Escribir property tests para validación de DTOs (P3, P4)
    - **Property 3: La validación de contraseña rechaza cualquier string de menos de 8 caracteres**
    - **Validates: Requirements 1.5, 8.4**
    - **Property 4: La validación de email rechaza cualquier string con formato inválido**
    - **Validates: Requirements 1.6**
    - Usar `fc.string({ maxLength: 7 })` para P3 y `fc.string()` filtrado para P4
    - _Requirements: 1.5, 1.6, 8.4_

- [x] 6. Implementar `JwtAuthGuard` y `JwtStrategy`
  - [x] 6.1 Crear `JwtAuthGuard` en `src/common/guards/jwt-auth.guard.ts`
    - Extender `AuthGuard('jwt')` de `@nestjs/passport`
    - Sobrescribir `handleRequest` para lanzar mensajes específicos según tipo de fallo: ausente → "Token de acceso requerido", expirado → "Token de acceso expirado", firma inválida → "Token de acceso inválido"
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [x] 6.2 Crear `JwtStrategy` en `src/modules/auth/strategies/jwt.strategy.ts`
    - Extender `PassportStrategy(Strategy)` de `passport-jwt`
    - Extraer token del header `Authorization: Bearer`
    - Validar payload y consultar usuario en DB para confirmar existencia
    - Inyectar `{ id, email, username }` en `req.user`
    - _Requirements: 5.5_

  - [ ]* 6.3 Escribir tests unitarios para `JwtAuthGuard` y `JwtStrategy`
    - Test: token válido inyecta `req.user` correctamente
    - Test: token ausente lanza `UnauthorizedException` con "Token de acceso requerido"
    - Test: token expirado lanza `UnauthorizedException` con "Token de acceso expirado"
    - Test: token con firma inválida lanza `UnauthorizedException` con "Token de acceso inválido"
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 6.4 Escribir property test para guard con tokens inválidos (P9)
    - **Property 9: El guard rechaza cualquier token inválido en rutas protegidas**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
    - Usar `fc.string()` como tokens malformados aleatorios
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 7. Implementar `AuthModule` y `AuthService`
  - [x] 7.1 Crear `AuthService` en `src/modules/auth/auth.service.ts`
    - Implementar `register(dto)`: verificar duplicados de email/username, hashear contraseña con `bcrypt.hash(password, 10)`, crear usuario, generar tokens, almacenar hash SHA-256 del refresh token en `refresh_tokens`
    - Implementar `login(dto)`: buscar usuario por email, comparar contraseña con `bcrypt.compare`, generar tokens, almacenar refresh token
    - Implementar `refresh(dto)`: verificar JWT con `JWT_REFRESH_SECRET`, buscar hash en DB (no revocado), revocar token anterior, emitir nuevos tokens
    - Implementar `logout(userId)`: revocar todos los refresh tokens activos del usuario
    - Implementar `changePassword(userId, dto)`: verificar contraseña actual, validar que nueva ≠ actual, actualizar hash, revocar todos los refresh tokens activos
    - Método privado `signTokens(userId)`: genera access token (15m) y refresh token (7d)
    - Usar mismo mensaje "Credenciales inválidas" para email inexistente y contraseña incorrecta
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 7.2 Crear `AuthModule` en `src/modules/auth/auth.module.ts`
    - Importar `TypeOrmModule.forFeature([RefreshToken])`, `JwtModule.registerAsync()` con `ConfigService`, `PassportModule`, `UsersModule`
    - Registrar `AuthService`, `JwtStrategy` como providers
    - _Requirements: 1.1, 2.1_

  - [ ]* 7.3 Escribir tests unitarios para `AuthService`
    - Test: registro exitoso retorna tokens y perfil
    - Test: registro con email duplicado lanza `ConflictException`
    - Test: registro con username duplicado lanza `ConflictException`
    - Test: login con credenciales válidas retorna tokens
    - Test: login con email inexistente lanza `UnauthorizedException` con mensaje genérico
    - Test: login con contraseña incorrecta lanza `UnauthorizedException` con mismo mensaje genérico
    - Test: refresh con token válido retorna nuevos tokens e invalida el anterior
    - Test: refresh con token expirado lanza `UnauthorizedException`
    - Test: logout invalida el refresh token activo
    - Test: cambio de contraseña exitoso actualiza hash e invalida todos los refresh tokens
    - Test: cambio de contraseña con contraseña actual incorrecta lanza `UnauthorizedException`
    - Test: cambio de contraseña con nueva igual a actual lanza `BadRequestException`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.4, 4.1, 8.1, 8.2, 8.3, 8.5_

  - [ ]* 7.4 Escribir property tests para `AuthService` (P1, P2, P5, P6, P7, P8, P13)
    - **Property 1: Registro con datos válidos siempre hashea la contraseña**
    - **Validates: Requirements 1.1, 1.7**
    - **Property 2: El registro exitoso siempre retorna tokens y datos públicos del usuario**
    - **Validates: Requirements 1.2, 6.2**
    - **Property 5: Las credenciales inválidas siempre retornan el mismo mensaje de error**
    - **Validates: Requirements 2.2, 2.3, 2.4**
    - **Property 6: El login con credenciales válidas siempre retorna tokens y datos del usuario**
    - **Validates: Requirements 2.1**
    - **Property 7: El refresh token anterior queda invalidado tras la rotación**
    - **Validates: Requirements 3.1, 3.4**
    - **Property 8: El logout invalida el refresh token de la sesión activa**
    - **Validates: Requirements 4.1**
    - **Property 13: El cambio de contraseña exitoso invalida todos los refresh tokens activos**
    - **Validates: Requirements 8.1, 8.2**
    - _Requirements: 1.1, 1.2, 1.7, 2.1, 2.2, 2.3, 2.4, 3.1, 3.4, 4.1, 8.1, 8.2_

- [x] 8. Checkpoint — Verificar lógica de negocio
  - Asegurarse de que todos los tests unitarios y property tests de `AuthService` y `UsersService` pasen. Consultar al usuario si hay dudas.

- [x] 9. Crear controladores y conectar módulos
  - [x] 9.1 Crear `AuthController` en `src/modules/auth/auth.controller.ts`
    - `POST /api/auth/register` → `authService.register(dto)` → 201
    - `POST /api/auth/login` → `authService.login(dto)` → 200
    - `POST /api/auth/refresh` → `authService.refresh(dto)` → 200
    - `POST /api/auth/logout` (guard: `JwtAuthGuard`) → `authService.logout(req.user.id)` → 200
    - `PATCH /api/auth/change-password` (guard: `JwtAuthGuard`) → `authService.changePassword(req.user.id, dto)` → 200
    - Decorar con `@ApiTags('auth')` y decoradores Swagger apropiados
    - _Requirements: 1.1, 1.2, 2.1, 3.1, 4.1, 4.2, 8.1_

  - [x] 9.2 Crear `UsersController` en `src/modules/users/users.controller.ts`
    - `GET /api/users/me` (guard: `JwtAuthGuard`) → `usersService.getProfile(req.user.id)` → 200
    - `PATCH /api/users/me` (guard: `JwtAuthGuard`) → `usersService.updateProfile(req.user.id, dto)` → 200
    - Decorar con `@ApiTags('users')` y decoradores Swagger apropiados
    - _Requirements: 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 7.4_

  - [x] 9.3 Registrar `AuthModule`, `UsersModule` y `DatabaseModule` en `AppModule`
    - Importar `DatabaseModule` antes que cualquier módulo que use entidades
    - Asegurarse de que `DatabaseModule` usa `TypeOrmModule.forRootAsync()` (tarea 2.1)
    - _Requirements: 1.1_

  - [ ]* 9.4 Escribir property tests para perfil de usuario (P10, P11, P12)
    - **Property 10: El token válido inyecta los datos correctos del usuario en el contexto**
    - **Validates: Requirements 5.5**
    - **Property 11: El perfil retorna los campos públicos correctos y nunca datos sensibles**
    - **Validates: Requirements 6.1, 6.2**
    - **Property 12: La actualización de perfil solo modifica los campos permitidos**
    - **Validates: Requirements 7.1, 7.4**
    - _Requirements: 5.5, 6.1, 6.2, 7.1, 7.4_

- [x] 10. Actualizar Swagger y documentación
  - [x] 10.1 Actualizar `src/docs/swagger.ts` con título y descripción del proyecto real
    - Cambiar título a `'D&D Manager API'`
    - Cambiar descripción a `'API documentation for the D&D 5e Campaign Manager'`
    - Agregar `addBearerAuth()` al `DocumentBuilder` para soportar autenticación JWT en Swagger UI
    - _Requirements: 5.1_

- [x] 11. Crear seed de usuarios
  - [x] 11.1 Crear `src/database/seeds/user.seed.ts`
    - Crear al menos 3 usuarios de prueba con contraseñas conocidas hasheadas con bcrypt
    - Incluir al menos 1 usuario con rol conceptual de administrador y 2 usuarios regulares
    - Implementar lógica idempotente: usar `findOne` por email antes de insertar; si ya existe, omitir y loguear
    - Abortar con error claro si `NODE_ENV === 'production'`
    - Loguear en consola los usuarios creados o ya existentes
    - El script se ejecuta con `npm run seed` (usa `--transpile-only` según observación del hook)
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ]* 11.2 Escribir property test para idempotencia del seed (P14)
    - **Property 14: El seed es idempotente**
    - **Validates: Requirements 9.2**
    - Verificar que N ejecuciones (N ≥ 2) producen el mismo conteo de usuarios que la primera ejecución
    - _Requirements: 9.2_

- [x] 12. Checkpoint final — Verificar integración completa
  - Asegurarse de que todos los tests pasen con `npm test`. Verificar que la aplicación compila con `npm run build`. Consultar al usuario si hay dudas.

## Notes

- Las tareas marcadas con `*` son opcionales y pueden omitirse para un MVP más rápido.
- Cada tarea referencia requisitos específicos para trazabilidad.
- Los checkpoints garantizan validación incremental.
- **Observaciones del hook de revisión incorporadas**:
  - `RefreshToken` entity vive en `src/modules/auth/entities/` (tarea 3.2)
  - `DatabaseModule` usa `TypeOrmModule.forRootAsync()` (tarea 2.1)
  - `swagger.ts` actualizado con título y descripción del proyecto real (tarea 10.1)
  - `User` entity tiene `@Column({ name: 'password_hash' })` explícito (tarea 3.1)
  - Script `seed` usa `--transpile-only` (tarea 1)
  - Variables JWT en `.env.example` y `validation.schema.ts` (tarea 1)
  - Dependencias listadas explícitamente (tarea 1)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1"] },
    { "id": 1, "tasks": ["3.1", "3.2"] },
    { "id": 2, "tasks": ["4.1", "5.1", "5.2", "6.1", "6.2"] },
    { "id": 3, "tasks": ["4.2", "5.3", "6.3", "6.4", "7.1", "7.2"] },
    { "id": 4, "tasks": ["7.3", "7.4"] },
    { "id": 5, "tasks": ["9.1", "9.2", "9.3", "10.1", "11.1"] },
    { "id": 6, "tasks": ["9.4", "11.2"] }
  ]
}
```
