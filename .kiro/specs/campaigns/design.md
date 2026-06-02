# Documento de Diseño: Módulo de Campañas

## Overview

El módulo `campaigns` gestiona el ciclo de vida completo de las campañas de D&D 5e dentro del sistema. Expone un dashboard que agrupa las campañas del usuario por rol, y cubre operaciones de creación, edición, cambio de estado, transferencia de propiedad y gestión de miembros.

El módulo vive en `src/modules/campaigns` y sigue los mismos patrones de arquitectura NestJS ya establecidos por los módulos `auth` y `users`: controlador delgado, servicio con la lógica de negocio, DTOs validados con `class-validator`, entidades TypeORM con nombres de columna explícitos, y `JwtAuthGuard` en todos los endpoints.

---

## Architecture

### Posición dentro del sistema

```
AppModule
├── DatabaseModule
├── RedisModule
├── UsersModule        (exporta UsersService)
├── AuthModule         (importa UsersModule)
├── HealthModule
└── CampaignsModule    (importa UsersModule)
```

`CampaignsModule` importa `UsersModule` para poder usar `UsersService` y verificar que un `userId` existe antes de agregarlo como miembro.

### Flujo de una petición típica

```
HTTP Request
  → JwtAuthGuard  (valida JWT, puebla req.user)
  → CampaignsController  (extrae params, body, req.user.id → llama service)
  → CampaignsService     (lógica de negocio, autorización, persistencia)
  → TypeORM Repositories (Campaign, CampaignMember)
  → PostgreSQL
  → CampaignResponseDto / CampaignSummaryDto  (respuesta tipada)
```

### Diagrama de estructura del módulo

```
src/modules/campaigns/
├── campaigns.module.ts
├── campaigns.controller.ts
├── campaigns.service.ts
├── entities/
│   ├── campaign.entity.ts
│   └── campaign-member.entity.ts
├── enums/
│   ├── campaign-role.enum.ts
│   └── campaign-status.enum.ts
└── dto/
    ├── create-campaign.dto.ts
    ├── update-campaign.dto.ts
    ├── update-campaign-status.dto.ts
    ├── transfer-ownership.dto.ts
    ├── add-member.dto.ts
    ├── campaign-response.dto.ts
    ├── campaign-summary.dto.ts
    ├── dashboard-response.dto.ts
    └── member-response.dto.ts
```

---

## Components and Interfaces

### Enumeraciones

**`CampaignRole`** (`src/modules/campaigns/enums/campaign-role.enum.ts`):
```typescript
export enum CampaignRole {
  DUNGEON_MASTER = 'dungeon_master',
  PLAYER = 'player',
}
```

**`CampaignStatus`** (`src/modules/campaigns/enums/campaign-status.enum.ts`):
```typescript
export enum CampaignStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  FINISHED = 'finished',
}
```

---

### Módulo

**`CampaignsModule`** (`src/modules/campaigns/campaigns.module.ts`):

- `imports`: `TypeOrmModule.forFeature([Campaign, CampaignMember])`, `UsersModule`
- `controllers`: `CampaignsController`
- `providers`: `CampaignsService`
- `exports`: `CampaignsService`

`UsersModule` ya exporta `UsersService`, por lo que no se requiere ninguna configuración adicional.

---

### Controlador

**`CampaignsController`** (`src/modules/campaigns/campaigns.controller.ts`):

Aplica `@UseGuards(JwtAuthGuard)` a nivel de clase. Todos los endpoints se documentan con decoradores Swagger y están bajo `@ApiTags('campaigns')`. El controlador es delgado: extrae `req.user.id`, params y body, y delega en el servicio.

| Método   | Ruta                              | Método de servicio              | Status |
|----------|-----------------------------------|---------------------------------|--------|
| GET      | `/api/campaigns/dashboard`        | `getDashboard(userId)`          | 200    |
| POST     | `/api/campaigns`                  | `create(userId, dto)`           | 201    |
| GET      | `/api/campaigns/:id`              | `findOne(id, userId)`           | 200    |
| PATCH    | `/api/campaigns/:id`              | `update(id, userId, dto)`       | 200    |
| PATCH    | `/api/campaigns/:id/status`       | `updateStatus(id, userId, dto)` | 200    |
| POST     | `/api/campaigns/:id/transfer`     | `transferOwnership(id, userId, dto)` | 200 |
| POST     | `/api/campaigns/:id/members`      | `addMember(id, userId, dto)`    | 201    |
| GET      | `/api/campaigns/:id/members`      | `getMembers(id, userId)`        | 200    |
| DELETE   | `/api/campaigns/:id/members/:userId` | `removeMember(id, userId, params.userId)` | 200 |

**Nota sobre la ruta del dashboard**: La ruta `/api/campaigns/dashboard` debe registrarse antes de `/api/campaigns/:id` para evitar que Express/Fastify interprete `dashboard` como un parámetro `:id`. En NestJS esto se garantiza declarando el método `getDashboard` antes que `findOne` en el controlador.

---

### Servicio

**`CampaignsService`** (`src/modules/campaigns/campaigns.service.ts`):

Inyecta `Repository<Campaign>`, `Repository<CampaignMember>` (via `@InjectRepository`), `DataSource` (via `@InjectDataSource`, para transacciones atómicas) y `UsersService`.

#### Métodos públicos

**`getDashboard(userId: string): Promise<DashboardResponseDto>`**
- Consulta todos los `CampaignMember` del `userId` con relación a `Campaign`.
- Separa los miembros según `role`: `DUNGEON_MASTER` → `asDungeonMaster`, `PLAYER` → `asPlayer`.
- Mapea cada campaña a `CampaignSummaryDto` incluyendo `userRole`.
- Nunca lanza excepción; retorna colecciones vacías si no hay membresías.

**`create(userId: string, dto: CreateCampaignDto): Promise<CampaignResponseDto>`**
- Crea `Campaign` con `gameSystem = 'dnd_5e'` y `status = CampaignStatus.ACTIVE`.
- Dentro de la misma transacción (`dataSource.transaction`), crea `CampaignMember` con `role = CampaignRole.DUNGEON_MASTER` y `userId`.
- Retorna `CampaignResponseDto` con la campaña y el miembro DM.
- La validación de `name` vacío es manejada por `class-validator` en el DTO antes de llegar al servicio.

**`findOne(campaignId: string, userId: string): Promise<CampaignResponseDto>`**
- Busca `CampaignMember` con `{ campaignId, userId }`. Si no existe → `ForbiddenException`.
- Busca `Campaign` por `campaignId`. Si no existe → `NotFoundException`.
- Si el miembro es `DUNGEON_MASTER` → retorna `CampaignResponseDto` completo.
- Si el miembro es `PLAYER` → retorna `CampaignResponseDto` con visibilidad de jugador (en MVP: mismo contenido; el sistema de visibilidad se refinará en módulos posteriores).

**`update(campaignId: string, userId: string, dto: UpdateCampaignDto): Promise<CampaignResponseDto>`**
- Verifica que `userId` sea DM de la campaña → `ForbiddenException` si no.
- Verifica que la campaña exista → `NotFoundException` si no.
- Aplica los campos presentes en `dto` (nombre, descripción, imageUrl). `gameSystem` nunca se toca.
- Retorna la campaña actualizada.

**`updateStatus(campaignId: string, userId: string, dto: UpdateCampaignStatusDto): Promise<CampaignResponseDto>`**
- Verifica que `userId` sea DM de la campaña → `ForbiddenException` si no es miembro, `NotFoundException` si la campaña no existe.
- Actualiza `status` con el valor del DTO (validado por `@IsEnum`).
- Retorna la campaña actualizada.

**`transferOwnership(campaignId: string, userId: string, dto: TransferOwnershipDto): Promise<CampaignResponseDto>`**
- Verifica que `userId` sea DM → `ForbiddenException` si no.
- Verifica que `dto.targetUserId` sea miembro de la campaña → `BadRequestException` si no.
- Dentro de una transacción: actualiza el miembro del DM actual a `PLAYER` y el del target a `DUNGEON_MASTER`.
- La atomicidad garantiza que en ningún momento la campaña quede sin DM o con dos DMs.
- Retorna la campaña actualizada.

**`addMember(campaignId: string, userId: string, dto: AddMemberDto): Promise<MemberResponseDto>`**
- Verifica que `userId` sea DM → `ForbiddenException` si no.
- Verifica que el usuario en `dto.userId` exista via `UsersService.findById` → `NotFoundException` si no.
- Verifica que no sea ya miembro → `ConflictException` si sí.
- Crea `CampaignMember` con `role = CampaignRole.PLAYER`.
- Retorna `MemberResponseDto`.

**`getMembers(campaignId: string, userId: string): Promise<MemberResponseDto[]>`**
- Verifica primero que `userId` sea miembro → `ForbiddenException` si no (sin verificar existencia de campaña).
- Carga los miembros de la campaña con relación a `User`.
- Si la campaña no existe → `NotFoundException`.
- Mapea a `MemberResponseDto[]` con `userId`, `username`, `email`, `role`, `joinedAt`.

**`removeMember(campaignId: string, userId: string, targetUserId: string): Promise<void>`**
- Verifica que `userId` sea DM → `ForbiddenException` si no.
- Verifica que `targetUserId !== userId` → `BadRequestException` si el DM intenta eliminarse a sí mismo.
- Busca el miembro objetivo → `NotFoundException` si no existe.
- Elimina el `CampaignMember`.

#### Método privado auxiliar

**`private findMember(campaignId: string, userId: string): Promise<CampaignMember | null>`**
- Abstracción reutilizable para consultar `CampaignMember` por `campaignId` + `userId`. Usada internamente para verificar roles y membresías.

---

## Data Models

### Entidad `Campaign`

```typescript
// src/modules/campaigns/entities/campaign.entity.ts
@Entity('campaigns')
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', nullable: false })
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({ name: 'game_system', type: 'varchar', default: 'dnd_5e' })
  gameSystem!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: CampaignStatus,
    default: CampaignStatus.ACTIVE,
  })
  status!: CampaignStatus;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => CampaignMember, (member) => member.campaign)
  members!: CampaignMember[];
}
```

### Entidad `CampaignMember`

```typescript
// src/modules/campaigns/entities/campaign-member.entity.ts
@Entity('campaign_members')
@Unique(['campaignId', 'userId'])
@Index(['campaignId'])
@Index(['userId'])
export class CampaignMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({
    name: 'role',
    type: 'enum',
    enum: CampaignRole,
  })
  role!: CampaignRole;

  @CreateDateColumn({ name: 'joined_at' })
  joinedAt!: Date;

  @ManyToOne(() => Campaign, (campaign) => campaign.members, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'campaign_id' })
  campaign!: Campaign;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
}
```

### Relación con `User`

`User` agregará una relación `@OneToMany` hacia `CampaignMember` en su entidad, siguiendo el mismo patrón que `refreshTokens`.

### DTOs

**`CreateCampaignDto`**:
```typescript
export class CreateCampaignDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl()
  imageUrl?: string;
}
```

**`UpdateCampaignDto`** (todos opcionales):
```typescript
export class UpdateCampaignDto {
  @IsOptional() @IsString() @IsNotEmpty() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUrl() imageUrl?: string;
}
```

**`UpdateCampaignStatusDto`**:
```typescript
export class UpdateCampaignStatusDto {
  @IsEnum(CampaignStatus)
  status!: CampaignStatus;
}
```

**`TransferOwnershipDto`**:
```typescript
export class TransferOwnershipDto {
  @IsUUID()
  targetUserId!: string;
}
```

**`AddMemberDto`**:
```typescript
export class AddMemberDto {
  @IsUUID()
  userId!: string;
}
```

**`CampaignSummaryDto`** (para dashboard):
```typescript
export class CampaignSummaryDto {
  id!: string;
  name!: string;
  description!: string | null;
  imageUrl!: string | null;
  status!: CampaignStatus;
  userRole!: CampaignRole;
}
```

**`DashboardResponseDto`**:
```typescript
export class DashboardResponseDto {
  asDungeonMaster!: CampaignSummaryDto[];
  asPlayer!: CampaignSummaryDto[];
}
```

**`CampaignResponseDto`** (detalle completo):
```typescript
export class CampaignResponseDto {
  id!: string;
  name!: string;
  description!: string | null;
  gameSystem!: string;
  status!: CampaignStatus;
  imageUrl!: string | null;
  createdAt!: Date;
  updatedAt!: Date;
  members?: MemberResponseDto[];
}
```

**`MemberResponseDto`**:
```typescript
export class MemberResponseDto {
  userId!: string;
  username!: string;
  email!: string;
  role!: CampaignRole;
  joinedAt!: Date;
}
```

### Esquema de base de datos (resumen)

```
Table: campaigns
  id           UUID PK
  name         VARCHAR NOT NULL
  description  VARCHAR NULL
  game_system  VARCHAR DEFAULT 'dnd_5e'
  status       ENUM('active','paused','finished') DEFAULT 'active'
  image_url    VARCHAR NULL
  created_at   TIMESTAMP
  updated_at   TIMESTAMP

Table: campaign_members
  id           UUID PK
  campaign_id  UUID FK → campaigns.id ON DELETE CASCADE
  user_id      UUID FK → users.id ON DELETE CASCADE
  role         ENUM('dungeon_master','player')
  joined_at    TIMESTAMP
  UNIQUE (campaign_id, user_id)
  INDEX (campaign_id)
  INDEX (user_id)
```

---

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas de un sistema — esencialmente, un enunciado formal sobre lo que el sistema debe hacer. Las propiedades sirven como puente entre las especificaciones legibles por humanos y las garantías de correctitud verificables por máquina.*

---

### Property 1: La creación de una campaña produce exactamente un miembro DM

*Para cualquier* `userId` válido y cualquier `CreateCampaignDto` con nombre no vacío, después de ejecutar `create()`, la lista de miembros de la campaña creada debe contener exactamente un `CampaignMember` con `userId == creador` y `role == dungeon_master`.

**Validates: Requirements 2.1, 10.1**

---

### Property 2: La transferencia de propiedad garantiza exactamente un DM activo

*Para cualquier* campaña con un DM activo y cualquier `targetUserId` que sea miembro con rol `player`, después de ejecutar `transferOwnership()`, la campaña debe tener exactamente un miembro con `role == dungeon_master` y ese miembro debe ser el `targetUserId`. El DM anterior debe tener `role == player`.

**Validates: Requirements 6.1, 6.4, 10.1, 10.2**

---

### Property 3: No se puede agregar un miembro que ya pertenece a la campaña

*Para cualquier* campaña y cualquier `userId` que ya sea miembro de esa campaña (con cualquier rol), intentar `addMember()` con ese `userId` debe lanzar `ConflictException` y no crear ningún `CampaignMember` adicional.

**Validates: Requirements 7.2**

---

### Property 4: El DM activo no puede eliminarse a sí mismo

*Para cualquier* campaña y su DM activo, intentar `removeMember()` donde `userId == targetUserId == dmUserId` debe lanzar `BadRequestException` y no eliminar ningún `CampaignMember`.

**Validates: Requirements 9.4**

---

### Property 5: El dashboard agrupa correctamente todas las campañas del usuario

*Para cualquier* usuario con N campañas como DM y M campañas como Player, `getDashboard()` debe retornar `asDungeonMaster` con exactamente N entradas y `asPlayer` con exactamente M entradas. Ninguna campaña debe aparecer en ambas colecciones simultáneamente.

**Validates: Requirements 1.1, 1.2, 1.3**

---

### Property 6: Los campos de creación persisten con valores por defecto correctos

*Para cualquier* `CreateCampaignDto` válido, la campaña creada debe tener `gameSystem == 'dnd_5e'`, `status == 'active'`, y los campos `name`, `description`, `imageUrl` deben coincidir con los del DTO.

**Validates: Requirements 2.2**

---

### Property 7: Solo el DM puede modificar o gestionar la campaña

*Para cualquier* campaña y cualquier `userId` con rol `player` (no DM), las operaciones `update()`, `updateStatus()`, `transferOwnership()`, `addMember()` y `removeMember()` deben lanzar `ForbiddenException` sin modificar ningún dato.

**Validates: Requirements 4.2, 5.4, 6.3, 7.4, 9.3**

---

### Property 8: Agregar múltiples jugadores distintos acumula membresías correctamente

*Para cualquier* lista de N `userId`s distintos (no miembros previos de la campaña), agregarlos en invocaciones sucesivas debe resultar en que todos y cada uno son miembros con `role == player`, y el número total de miembros con rol `player` aumenta en N.

**Validates: Requirements 7.5**

---

## Error Handling

El servicio sigue los estándares NestJS del proyecto. La tabla resume las excepciones lanzadas por operación:

| Operación            | Condición                                      | Excepción               |
|----------------------|------------------------------------------------|-------------------------|
| `create`             | `name` vacío o ausente                         | `BadRequestException`   |
| `findOne`            | Usuario no es miembro                          | `ForbiddenException`    |
| `findOne`            | Campaña no existe                              | `NotFoundException`     |
| `update`             | Usuario no es DM                               | `ForbiddenException`    |
| `update`             | Campaña no existe                              | `NotFoundException`     |
| `updateStatus`       | Usuario no es DM                               | `ForbiddenException`    |
| `updateStatus`       | Campaña no existe                              | `NotFoundException`     |
| `updateStatus`       | Estado inválido (manejado por DTO)             | `BadRequestException`   |
| `transferOwnership`  | Usuario no es DM                               | `ForbiddenException`    |
| `transferOwnership`  | Target no es miembro de la campaña             | `BadRequestException`   |
| `transferOwnership`  | Campaña sin DM activo (estado inconsistente)   | `ForbiddenException`    |
| `addMember`          | Usuario no es DM                               | `ForbiddenException`    |
| `addMember`          | Usuario a agregar no existe                    | `NotFoundException`     |
| `addMember`          | Usuario a agregar ya es miembro                | `ConflictException`     |
| `getMembers`         | Usuario no es miembro                          | `ForbiddenException`    |
| `getMembers`         | Campaña no existe                              | `NotFoundException`     |
| `removeMember`       | Usuario no es DM                               | `ForbiddenException`    |
| `removeMember`       | DM intenta eliminarse a sí mismo               | `BadRequestException`   |
| `removeMember`       | Target no es miembro                           | `NotFoundException`     |

**Decisiones de diseño sobre el orden de verificación:**
- En `getMembers`, se verifica membresía antes de existencia de campaña (Requisito 8.2). Esto evita revelar si una campaña existe a usuarios no autorizados.
- En todos los endpoints DM-only, se verifica la membresía/rol antes de verificar la existencia de la campaña, por la misma razón de seguridad.
- Las excepciones no exponen detalles internos de implementación (sin stack traces, sin nombres de tabla).

---

## Testing Strategy

### Enfoque dual

Siguiendo los estándares del proyecto (`testing.md`), el módulo combina:

1. **Tests unitarios** para comportamientos específicos, casos de error y condiciones de borde.
2. **Tests de propiedades** (property-based testing) para validar las propiedades de correctitud universales.

### Tests unitarios (`campaigns.service.spec.ts`)

Se mockean los repositorios TypeORM y `UsersService`. Los tests verifican:

- Comportamientos concretos con datos de ejemplo (campañas con nombre, DM conocido, etc.).
- Casos de error específicos: campaña inexistente, usuario no autorizado, miembro duplicado.
- Condiciones de borde: nombre vacío, DM intentando auto-eliminarse, estado inválido.
- Que el controlador delega correctamente y no contiene lógica de negocio.

### Tests de propiedades (`campaigns.service.properties.spec.ts`)

Se utiliza **[fast-check](https://github.com/dubzzz/fast-check)** como librería de property-based testing, consistente con el ecosistema TypeScript/Node.js del proyecto.

Configuración mínima: **100 iteraciones** por propiedad (default de fast-check).

Cada test de propiedad referencia su propiedad del documento de diseño con un comentario en el formato:

```typescript
// Feature: campaigns, Property 1: La creación produce exactamente un miembro DM
```

#### Propiedades a implementar:

| Test                                      | Propiedad del diseño |
|-------------------------------------------|----------------------|
| Creación → exactamente un DM              | Propiedad 1          |
| Transferencia → exactamente un DM activo  | Propiedad 2          |
| addMember con miembro existente → Conflict | Propiedad 3         |
| removeMember con propio DM → BadRequest   | Propiedad 4          |
| Dashboard agrupa N+M campañas             | Propiedad 5          |
| Campos por defecto en creación            | Propiedad 6          |
| Player no puede operar como DM            | Propiedad 7          |
| Agregar N jugadores distintos             | Propiedad 8          |

#### Generadores de datos para fast-check

```typescript
// Generador de CreateCampaignDto válido
fc.record({
  name: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
  description: fc.option(fc.string({ maxLength: 500 })),
  imageUrl: fc.option(fc.webUrl()),
})

// Generador de UUIDs
fc.uuid()

// Generador de CampaignStatus
fc.constantFrom(...Object.values(CampaignStatus))

// Generador de N userIds distintos
fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 10 })
```

### Tests de integración (`campaigns.e2e-spec.ts`)

Tests E2E contra la API REST real (con base de datos de test) para los flujos principales:

- Flujo completo: crear campaña → agregar miembro → consultar dashboard → transferir propiedad.
- Verificación de `JwtAuthGuard`: endpoints sin JWT retornan `401`.
- Verificación de que el endpoint `/dashboard` no es interceptado por el param `:id`.

### Estructura de archivos de test

```
src/modules/campaigns/
├── campaigns.service.spec.ts             (unit tests, colocado con el servicio)
└── campaigns.service.properties.spec.ts  (property tests con fast-check)

test/
└── campaigns.e2e-spec.ts                 (tests E2E)
```
