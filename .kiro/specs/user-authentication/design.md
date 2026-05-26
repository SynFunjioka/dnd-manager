# Design Document — User Authentication

## Overview

Este módulo implementa la autenticación y gestión de usuarios para el sistema de gestión de campañas de D&D 5e. Es el módulo fundacional del sistema: todos los demás módulos dependen de un usuario autenticado para operar.

La autenticación se basa en JWT con dos tokens:
- **Access Token**: JWT de corta duración (15 min) firmado con `JWT_SECRET`, enviado en cada solicitud protegida.
- **Refresh Token**: Token de larga duración (7 días) firmado con `JWT_REFRESH_SECRET`, almacenado en la base de datos para permitir rotación y revocación.

Los refresh tokens se persisten en la tabla `refresh_tokens` de PostgreSQL para rotación y revocación. Los access tokens se invalidan inmediatamente tras logout o cambio de contraseña mediante una **blacklist en Redis**: al hacer logout, el `jti` (JWT ID) del access token se almacena en Redis con un TTL igual al tiempo restante del token. El `JwtStrategy` verifica la blacklist en cada request protegido.

El módulo se divide en dos submódulos NestJS:
- `UsersModule` — gestión de entidades de usuario (CRUD de perfil).
- `AuthModule` — registro, login, refresh, logout, cambio de contraseña.

---

## Architecture

```
src/
├── modules/
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── strategies/
│   │   │   └── jwt.strategy.ts
│   │   └── dto/
│   │       ├── register.dto.ts
│   │       ├── login.dto.ts
│   │       ├── refresh-token.dto.ts
│   │       └── change-password.dto.ts
│   └── users/
│       ├── users.module.ts
│       ├── users.controller.ts
│       ├── users.service.ts
│       ├── entities/
│       │   ├── user.entity.ts
│       │   └── refresh-token.entity.ts
│       └── dto/
│           └── update-profile.dto.ts
├── common/
│   └── guards/
│       └── jwt-auth.guard.ts
├── config/
│   └── validation.schema.ts        ← agregar variables JWT
├── database/
│   └── seeds/
│       └── user.seed.ts
└── docs/
    └── swagger.ts
```

### Flujo de autenticación

```mermaid
sequenceDiagram
    participant C as Client
    participant G as JwtAuthGuard
    participant AC as AuthController
    participant AS as AuthService
    participant US as UsersService
    participant DB as PostgreSQL

    Note over C,DB: Registro
    C->>AC: POST /api/auth/register { email, username, password }
    AC->>AS: register(dto)
    AS->>DB: SELECT user WHERE email OR username
    DB-->>AS: null (no conflict)
    AS->>AS: bcrypt.hash(password, 10)
    AS->>DB: INSERT user
    AS->>AS: signTokens(userId)
    AS->>DB: INSERT refresh_token
    AS-->>AC: { accessToken, refreshToken, user }
    AC-->>C: 201 Created

    Note over C,DB: Login
    C->>AC: POST /api/auth/login { email, password }
    AC->>AS: login(dto)
    AS->>DB: SELECT user WHERE email
    AS->>AS: bcrypt.compare(password, hash)
    AS->>AS: signTokens(userId)
    AS->>DB: INSERT refresh_token
    AS-->>AC: { accessToken, refreshToken, user }
    AC-->>C: 200 OK

    Note over C,DB: Solicitud protegida
    C->>G: GET /api/users/me  Authorization: Bearer <accessToken>
    G->>G: JwtStrategy.validate(payload)
    G->>DB: SELECT user WHERE id = payload.sub
    G-->>AC: req.user = { id, email, username }
    AC->>US: getProfile(userId)
    US-->>AC: UserProfileDto
    AC-->>C: 200 OK

    Note over C,DB: Refresh
    C->>AC: POST /api/auth/refresh { refreshToken }
    AC->>AS: refresh(dto)
    AS->>AS: jwt.verify(refreshToken, JWT_REFRESH_SECRET)
    AS->>DB: SELECT refresh_token WHERE token = hash AND NOT revoked
    AS->>DB: UPDATE refresh_token SET revokedAt = now()
    AS->>AS: signTokens(userId)
    AS->>DB: INSERT new refresh_token
    AS-->>AC: { accessToken, refreshToken }
    AC-->>C: 200 OK

    Note over C,DB: Logout
    C->>G: POST /api/auth/logout  Authorization: Bearer <accessToken>
    G-->>AC: req.user validated
    AC->>AS: logout(userId)
    AS->>DB: UPDATE refresh_tokens SET revokedAt = now() WHERE userId AND NOT revoked
    AS-->>AC: void
    AC-->>C: 200 OK
```

### Decisiones de diseño

- **Refresh tokens en DB + Access token blacklist en Redis**: Los refresh tokens se persisten en PostgreSQL para revocación y rotación. Los access tokens se invalidan inmediatamente en logout/cambio de contraseña usando Redis como blacklist con TTL automático. El trade-off es una consulta Redis extra por request protegido, aceptable para este sistema.
- **Hash del refresh token en DB**: Se almacena el hash SHA-256 del refresh token, no el token en texto plano, para proteger contra acceso directo a la base de datos.
- **Mismo mensaje de error para credenciales inválidas**: Previene enumeración de usuarios (Req 2.4).
- **`UsersModule` exporta `UsersService`**: `AuthModule` lo importa para validar usuarios en la estrategia JWT y en el servicio de autenticación.
- **`JwtAuthGuard` en `src/common/guards/`**: Es un guard compartido que otros módulos usarán. Se registra globalmente o se aplica por controlador según necesidad.
- **Seed separado con ts-node**: El seed no forma parte del ciclo de vida de la aplicación. Se ejecuta con `npm run seed` y es idempotente.

---

## Components and Interfaces

### AuthController — `POST /api/auth/*`

| Método | Ruta | Guard | DTO entrada | Respuesta |
|--------|------|-------|-------------|-----------|
| POST | `/api/auth/register` | — | `RegisterDto` | `AuthResponseDto` (201) |
| POST | `/api/auth/login` | — | `LoginDto` | `AuthResponseDto` (200) |
| POST | `/api/auth/refresh` | — | `RefreshTokenDto` | `TokensDto` (200) |
| POST | `/api/auth/logout` | `JwtAuthGuard` | — | `{ message: string }` (200) |
| PATCH | `/api/auth/change-password` | `JwtAuthGuard` | `ChangePasswordDto` | `{ message: string }` (200) |

### UsersController — `GET|PATCH /api/users/*`

| Método | Ruta | Guard | DTO entrada | Respuesta |
|--------|------|-------|-------------|-----------|
| GET | `/api/users/me` | `JwtAuthGuard` | — | `UserProfileDto` (200) |
| PATCH | `/api/users/me` | `JwtAuthGuard` | `UpdateProfileDto` | `UserProfileDto` (200) |

### DTOs

**RegisterDto**
```typescript
class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(3)
  @MaxLength(30)
  username: string;

  @IsString()
  @MinLength(8)
  password: string;
}
```

**LoginDto**
```typescript
class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;
}
```

**RefreshTokenDto**
```typescript
class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
```

**ChangePasswordDto**
```typescript
class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}
```

**UpdateProfileDto**
```typescript
class UpdateProfileDto {
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @IsOptional()
  username?: string;

  @IsString()
  @MaxLength(100)
  @IsOptional()
  fullName?: string;
}
```

**AuthResponseDto** (respuesta de register/login)
```typescript
class AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  user: UserProfileDto;
}
```

**UserProfileDto** (datos públicos del usuario)
```typescript
class UserProfileDto {
  id: string;
  username: string;
  email: string;
  fullName: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

### JwtAuthGuard

Ubicado en `src/common/guards/jwt-auth.guard.ts`. Extiende `AuthGuard('jwt')` de `@nestjs/passport`. Sobrescribe `handleRequest` para lanzar mensajes de error específicos según el tipo de fallo (ausente, expirado, firma inválida).

### JwtStrategy

Ubicado en `src/modules/auth/strategies/jwt.strategy.ts`. Extiende `PassportStrategy(Strategy)` de `passport-jwt`. Extrae el token del header `Authorization: Bearer`. Valida el payload y consulta el usuario en DB para confirmar que existe.

### AuthService — métodos principales

```typescript
interface AuthService {
  register(dto: RegisterDto): Promise<AuthResponseDto>;
  login(dto: LoginDto): Promise<AuthResponseDto>;
  refresh(dto: RefreshTokenDto): Promise<TokensDto>;
  logout(userId: string): Promise<void>;
  changePassword(userId: string, dto: ChangePasswordDto): Promise<void>;
}
```

### UsersService — métodos principales

```typescript
interface UsersService {
  findById(id: string): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
  getProfile(userId: string): Promise<UserProfileDto>;
  updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserProfileDto>;
}
```

---

## Data Models

### Entidad `User`

```typescript
@Entity('users')
class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  username: string;

  @Column()
  passwordHash: string;

  @Column({ nullable: true, name: 'full_name' })
  fullName: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => RefreshToken, (rt) => rt.user)
  refreshTokens: RefreshToken[];
}
```

### Entidad `RefreshToken`

```typescript
@Entity('refresh_tokens')
class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // SHA-256 hash del token JWT, no el token en texto plano
  @Column({ name: 'token_hash' })
  tokenHash: string;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, (user) => user.refreshTokens, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'expires_at' })
  expiresAt: Date;

  @Column({ name: 'revoked_at', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
```

**Índices recomendados:**
- `refresh_tokens.token_hash` — búsqueda por hash en cada refresh.
- `refresh_tokens.user_id` — revocación masiva en logout/cambio de contraseña.
- `users.email` — ya cubierto por `unique`.
- `users.username` — ya cubierto por `unique`.

### Schema SQL equivalente

```sql
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       VARCHAR(255) NOT NULL UNIQUE,
  username    VARCHAR(30)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name   VARCHAR(100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash  VARCHAR(64) NOT NULL,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_refresh_tokens_token_hash ON refresh_tokens(token_hash);
CREATE INDEX idx_refresh_tokens_user_id    ON refresh_tokens(user_id);
```

### Variables de entorno a agregar

**`.env.example`** — nuevas variables:
```dotenv
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=nest_db
DB_USER=nest_user
DB_PASSWORD=nest_password

# Redis — used for access token blacklisting after logout/password change
REDIS_HOST=localhost
REDIS_PORT=6379
# REDIS_PASSWORD=  # Leave empty if no auth is configured

# JWT
JWT_SECRET=change_me_in_production
JWT_REFRESH_SECRET=change_me_refresh_in_production
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
```

**`validation.schema.ts`** — nuevas reglas:
```typescript
DB_HOST: Joi.string().required(),
DB_PORT: Joi.number().default(5432),
DB_NAME: Joi.string().required(),
DB_USER: Joi.string().required(),
DB_PASSWORD: Joi.string().required(),
REDIS_HOST: Joi.string().required(),
REDIS_PORT: Joi.number().default(6379),
REDIS_PASSWORD: Joi.string().optional().allow(''),
JWT_SECRET: Joi.string().required(),
JWT_REFRESH_SECRET: Joi.string().required(),
JWT_EXPIRES_IN: Joi.string().default('15m'),
JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
```

### Dependencias a instalar

```bash
npm install @nestjs/passport passport passport-jwt @nestjs/jwt bcrypt typeorm @nestjs/typeorm pg
npm install --save-dev @types/passport-jwt @types/bcrypt
```

**`package.json`** — nuevo script:
```json
"seed": "ts-node -r tsconfig-paths/register src/database/seeds/user.seed.ts"
```

---

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe mantenerse verdadero en todas las ejecuciones válidas del sistema — esencialmente, una declaración formal sobre lo que el sistema debe hacer. Las propiedades sirven como puente entre las especificaciones legibles por humanos y las garantías de corrección verificables por máquina.*

Este módulo es adecuado para property-based testing porque contiene lógica de negocio pura (hashing, validación, generación de tokens, rotación de tokens) que varía significativamente con los inputs y donde 100 iteraciones con inputs aleatorios revelan más bugs que 2-3 ejemplos fijos.

La librería de PBT utilizada es **fast-check** (ya instalada en el proyecto como devDependency).

---

### Property 1: Registro con datos válidos siempre hashea la contraseña

*Para cualquier* combinación válida de email, username y contraseña (≥8 caracteres), el registro debe almacenar un hash bcrypt válido que verifique correctamente contra la contraseña original, y nunca almacenar la contraseña en texto plano.

**Validates: Requirements 1.1, 1.7**

---

### Property 2: El registro exitoso siempre retorna tokens y datos públicos del usuario

*Para cualquier* input de registro válido, la respuesta debe contener `accessToken`, `refreshToken` y un objeto `user` con `id`, `username`, `email`, `createdAt`, `updatedAt`, sin incluir `passwordHash` ni datos de refresh tokens.

**Validates: Requirements 1.2, 6.2**

---

### Property 3: La validación de contraseña rechaza cualquier string de menos de 8 caracteres

*Para cualquier* string de longitud 0 a 7 (incluyendo strings vacíos y de solo espacios), el DTO de registro y el DTO de cambio de contraseña deben rechazarlo con un error de validación HTTP 400.

**Validates: Requirements 1.5, 8.4**

---

### Property 4: La validación de email rechaza cualquier string con formato inválido

*Para cualquier* string que no sea un email válido según RFC 5322, el DTO de registro debe rechazarlo con un error de validación HTTP 400.

**Validates: Requirements 1.6**

---

### Property 5: Las credenciales inválidas siempre retornan el mismo mensaje de error

*Para cualquier* par de credenciales inválidas — ya sea un email inexistente o una contraseña incorrecta para un email existente — el servicio de autenticación debe retornar exactamente el mismo mensaje de error ("Credenciales inválidas") y el mismo código HTTP 401, sin revelar cuál de los dos campos es incorrecto.

**Validates: Requirements 2.2, 2.3, 2.4**

---

### Property 6: El login con credenciales válidas siempre retorna tokens y datos del usuario

*Para cualquier* usuario registrado, hacer login con sus credenciales correctas debe retornar un `accessToken`, un `refreshToken` y los datos públicos del usuario, sin errores.

**Validates: Requirements 2.1**

---

### Property 7: El refresh token anterior queda invalidado tras la rotación

*Para cualquier* usuario autenticado, después de llamar al endpoint de refresh con un refresh token válido, intentar usar el refresh token anterior debe fallar con HTTP 401. El nuevo refresh token emitido debe ser diferente al anterior.

**Validates: Requirements 3.1, 3.4**

---

### Property 8: El logout invalida el refresh token de la sesión activa

*Para cualquier* usuario autenticado, después de hacer logout, intentar usar el refresh token de esa sesión debe fallar con HTTP 401.

**Validates: Requirements 4.1**

---

### Property 9: El guard rechaza cualquier token inválido en rutas protegidas

*Para cualquier* ruta protegida y cualquier token inválido (malformado, expirado, firma incorrecta, ausente), el `JwtAuthGuard` debe rechazar la solicitud con HTTP 401 antes de que llegue al controlador.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

---

### Property 10: El token válido inyecta los datos correctos del usuario en el contexto

*Para cualquier* usuario registrado, un access token válido emitido para ese usuario debe resultar en que `req.user` contenga el `id`, `email` y `username` correctos de ese usuario al acceder a una ruta protegida.

**Validates: Requirements 5.5**

---

### Property 11: El perfil retorna los campos públicos correctos y nunca datos sensibles

*Para cualquier* usuario autenticado, la respuesta de `GET /api/users/me` debe contener exactamente `id`, `username`, `email`, `fullName`, `createdAt`, `updatedAt`, y nunca debe contener `passwordHash`, `tokenHash` ni ningún dato de refresh tokens.

**Validates: Requirements 6.1, 6.2**

---

### Property 12: La actualización de perfil solo modifica los campos permitidos

*Para cualquier* usuario autenticado y cualquier payload de actualización que incluya campos no permitidos (email, password), esos campos deben ser ignorados y permanecer sin cambios en la base de datos. Solo `username` y `fullName` pueden cambiar.

**Validates: Requirements 7.1, 7.4**

---

### Property 13: El cambio de contraseña exitoso invalida todos los refresh tokens activos

*Para cualquier* usuario con una o más sesiones activas (refresh tokens válidos), después de un cambio de contraseña exitoso, todos sus refresh tokens anteriores deben quedar invalidados y retornar HTTP 401 al intentar usarlos.

**Validates: Requirements 8.1, 8.2**

---

### Property 14: El seed es idempotente

*Para cualquier* número de ejecuciones del seed (≥2), el número de usuarios en la base de datos debe ser el mismo después de la primera ejecución que después de cualquier ejecución posterior. No deben crearse duplicados.

**Validates: Requirements 9.2**

---

## Error Handling

### Estrategia general

Todos los errores siguen el formato del `HttpExceptionFilter` ya existente:

```json
{
  "statusCode": 401,
  "message": "Credenciales inválidas",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/api/auth/login"
}
```

### Tabla de errores por escenario

| Escenario | Excepción NestJS | HTTP | Mensaje |
|-----------|-----------------|------|---------|
| Email ya registrado | `ConflictException` | 409 | "El correo electrónico ya está registrado" |
| Username ya en uso (registro) | `ConflictException` | 409 | "El nombre de usuario ya está en uso" |
| Credenciales inválidas (login) | `UnauthorizedException` | 401 | "Credenciales inválidas" |
| Refresh token expirado | `UnauthorizedException` | 401 | "Sesión expirada, inicia sesión nuevamente" |
| Refresh token inválido/malformado | `UnauthorizedException` | 401 | "Token de refresco inválido" |
| Token de acceso ausente | `UnauthorizedException` | 401 | "Token de acceso requerido" |
| Token de acceso expirado | `UnauthorizedException` | 401 | "Token de acceso expirado" |
| Token de acceso con firma inválida | `UnauthorizedException` | 401 | "Token de acceso inválido" |
| Usuario no encontrado (JWT válido pero user eliminado) | `NotFoundException` | 404 | "Usuario no encontrado" |
| Username ya en uso (actualización) | `ConflictException` | 409 | "El nombre de usuario ya está en uso" |
| Contraseña actual incorrecta | `UnauthorizedException` | 401 | "Contraseña actual incorrecta" |
| Nueva contraseña igual a la actual | `BadRequestException` | 400 | "La nueva contraseña debe ser diferente a la actual" |
| Seed ejecutado en producción | Error + abort | — | "Seed no permitido en entorno de producción" |

### Principios de seguridad

- **No exponer detalles internos**: Los errores de autenticación nunca revelan si el email existe o no.
- **No exponer stack traces**: El `HttpExceptionFilter` ya maneja esto.
- **Bcrypt timing-safe**: `bcrypt.compare` es timing-safe por diseño.
- **Hash de refresh tokens**: Se almacena SHA-256 del token, no el token en texto plano.

---

## Testing Strategy

### Enfoque dual

Se combinan tests unitarios (lógica de negocio aislada) y property-based tests (propiedades universales con fast-check).

### Tests unitarios — `AuthService`

Cubren escenarios específicos con mocks de TypeORM y bcrypt:

- Registro exitoso retorna tokens y perfil.
- Registro con email duplicado lanza `ConflictException`.
- Registro con username duplicado lanza `ConflictException`.
- Login con credenciales válidas retorna tokens.
- Login con email inexistente lanza `UnauthorizedException` con mensaje genérico.
- Login con contraseña incorrecta lanza `UnauthorizedException` con mismo mensaje genérico.
- Refresh con token válido retorna nuevos tokens e invalida el anterior.
- Refresh con token expirado lanza `UnauthorizedException`.
- Logout invalida el refresh token activo.
- Cambio de contraseña exitoso actualiza hash e invalida todos los refresh tokens.
- Cambio de contraseña con contraseña actual incorrecta lanza `UnauthorizedException`.
- Cambio de contraseña con nueva igual a actual lanza `BadRequestException`.

### Tests unitarios — `UsersService`

- `getProfile` retorna campos públicos sin `passwordHash`.
- `getProfile` con usuario inexistente lanza `NotFoundException`.
- `updateProfile` actualiza solo `username` y `fullName`.
- `updateProfile` con username duplicado lanza `ConflictException`.
- `updateProfile` ignora campos `email` y `password` en el payload.

### Tests unitarios — `JwtAuthGuard` / `JwtStrategy`

- Token válido inyecta `req.user` correctamente.
- Token ausente lanza `UnauthorizedException` con "Token de acceso requerido".
- Token expirado lanza `UnauthorizedException` con "Token de acceso expirado".
- Token con firma inválida lanza `UnauthorizedException` con "Token de acceso inválido".

### Property-based tests — fast-check

Cada property test ejecuta mínimo **100 iteraciones**. Se etiquetan con el formato:
`Feature: user-authentication, Property N: <descripción>`

| Property | Generadores | Verificación |
|----------|-------------|--------------|
| P1: Hash de contraseña | `fc.emailAddress()`, `fc.string({ minLength: 3, maxLength: 30 })`, `fc.string({ minLength: 8 })` | `bcrypt.compare(password, storedHash) === true` y `storedHash !== password` |
| P2: Respuesta de registro | Mismos generadores que P1 | Respuesta contiene `accessToken`, `refreshToken`, `user` sin `passwordHash` |
| P3: Validación de contraseña corta | `fc.string({ maxLength: 7 })` | DTO lanza error de validación |
| P4: Validación de email inválido | `fc.string()` filtrado para excluir emails válidos | DTO lanza error de validación |
| P5: Mensaje de error uniforme | Credenciales inválidas generadas aleatoriamente | Ambos casos retornan mismo mensaje y código |
| P6: Login con credenciales válidas | Usuarios generados aleatoriamente | Respuesta contiene tokens y datos del usuario |
| P7: Rotación de refresh token | Usuarios y sesiones generados aleatoriamente | Token anterior falla, nuevo token es diferente |
| P8: Logout invalida refresh token | Usuarios generados aleatoriamente | Refresh token post-logout retorna 401 |
| P9: Guard rechaza tokens inválidos | `fc.string()` como tokens malformados | Guard retorna 401 antes del controlador |
| P10: Token válido inyecta usuario correcto | Usuarios generados aleatoriamente | `req.user` contiene datos correctos |
| P11: Perfil sin datos sensibles | Usuarios generados aleatoriamente | Respuesta no contiene `passwordHash` ni tokens |
| P12: Update solo modifica campos permitidos | Payloads con campos prohibidos generados aleatoriamente | `email` y `password` no cambian en DB |
| P13: Cambio de contraseña invalida todos los tokens | Usuarios con múltiples sesiones | Todos los refresh tokens anteriores fallan |
| P14: Idempotencia del seed | N ejecuciones (N generado aleatoriamente ≥ 2) | Conteo de usuarios igual tras primera ejecución |

### Tests E2E

Flujos completos contra la API real (con base de datos de test):

1. Flujo completo de registro → login → acceso a perfil → logout.
2. Flujo de refresh token rotation.
3. Flujo de cambio de contraseña → invalidación de sesiones anteriores.
4. Acceso a ruta protegida sin token → 401.

### Configuración de Jest

Los property tests se ubican en archivos `*.spec.ts` dentro de `src/modules/auth/` y `src/modules/users/`, siguiendo la configuración Jest existente. fast-check ya está instalado como devDependency.
