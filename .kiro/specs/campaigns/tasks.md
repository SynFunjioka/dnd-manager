# Implementation Plan: Campaigns Module

## Overview

Implementación del módulo `campaigns` en `src/modules/campaigns` siguiendo los patrones establecidos por `auth` y `users`. El módulo expone 9 endpoints protegidos con `JwtAuthGuard`, gestiona el ciclo de vida completo de campañas (crear, editar, estado, transferir propiedad, miembros) y un dashboard de campañas agrupadas por rol. Las operaciones `create` y `transferOwnership` son atómicas mediante `dataSource.transaction()`.

## Tasks

- [x] 1. Crear enumeraciones del dominio
  - Crear `src/modules/campaigns/enums/campaign-role.enum.ts` con `CampaignRole.DUNGEON_MASTER = 'dungeon_master'` y `CampaignRole.PLAYER = 'player'`
  - Crear `src/modules/campaigns/enums/campaign-status.enum.ts` con `CampaignStatus.ACTIVE = 'active'`, `PAUSED = 'paused'`, `FINISHED = 'finished'`
  - _Requirements: 5.2, 10.1_

- [x] 2. Crear entidades TypeORM
  - [x] 2.1 Crear entidad `Campaign` en `src/modules/campaigns/entities/campaign.entity.ts`
    - Definir `@Entity('campaigns')` con campos: `id` (uuid PK), `name` (varchar NOT NULL), `description` (varchar nullable), `gameSystem` con `@Column({ name: 'game_system', default: 'dnd_5e' })`, `status` con `@Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.ACTIVE })`, `imageUrl` con `@Column({ name: 'image_url', nullable: true })`, `createdAt`, `updatedAt`
    - Agregar relación `@OneToMany(() => CampaignMember, (m) => m.campaign)` con campo `members`
    - _Requirements: 2.2, 10.1_

  - [x] 2.2 Crear entidad `CampaignMember` en `src/modules/campaigns/entities/campaign-member.entity.ts`
    - Definir `@Entity('campaign_members')` con `@Unique(['campaignId', 'userId'])`, `@Index(['campaignId'])`, `@Index(['userId'])`
    - Campos: `id` (uuid PK), `campaignId` con `@Column({ name: 'campaign_id', type: 'uuid' })`, `userId` con `@Column({ name: 'user_id', type: 'uuid' })`, `role` con `@Column({ type: 'enum', enum: CampaignRole })`, `joinedAt` con `@CreateDateColumn({ name: 'joined_at' })`
    - Relación `@ManyToOne(() => Campaign, (c) => c.members, { onDelete: 'CASCADE' })` con `@JoinColumn({ name: 'campaign_id' })`
    - Relación `@ManyToOne(() => User, { onDelete: 'CASCADE' })` con `@JoinColumn({ name: 'user_id' })`
    - _Requirements: 2.1, 7.1, 10.1_

  - [x] 2.3 Actualizar entidad `User` para agregar relación con `CampaignMember`
    - En `src/modules/users/entities/user.entity.ts`, agregar `@OneToMany(() => CampaignMember, (m) => m.user)` con campo `campaignMemberships` siguiendo el mismo patrón que `refreshTokens`
    - _Requirements: 2.1_

- [x] 3. Crear DTOs del módulo
  - [x] 3.1 Crear DTOs de entrada en `src/modules/campaigns/dto/`
    - Crear `create-campaign.dto.ts`: `name` (`@IsString @IsNotEmpty`), `description` (opcional, `@IsString`), `imageUrl` (opcional, `@IsUrl`)
    - Crear `update-campaign.dto.ts`: todos los campos opcionales — `name` (`@IsOptional @IsString @IsNotEmpty`), `description` (`@IsOptional @IsString`), `imageUrl` (`@IsOptional @IsUrl`)
    - Crear `update-campaign-status.dto.ts`: `status` (`@IsEnum(CampaignStatus)`)
    - Crear `transfer-ownership.dto.ts`: `targetUserId` (`@IsUUID`)
    - Crear `add-member.dto.ts`: `userId` (`@IsUUID`)
    - _Requirements: 2.3, 4.1, 5.1, 5.2, 5.3, 6.1, 7.1_

  - [x] 3.2 Crear DTOs de respuesta en `src/modules/campaigns/dto/`
    - Crear `campaign-summary.dto.ts` con: `id`, `name`, `description`, `imageUrl`, `status`, `userRole`
    - Crear `dashboard-response.dto.ts` con: `asDungeonMaster: CampaignSummaryDto[]`, `asPlayer: CampaignSummaryDto[]`
    - Crear `campaign-response.dto.ts` con: `id`, `name`, `description`, `gameSystem`, `status`, `imageUrl`, `createdAt`, `updatedAt`, `members?: MemberResponseDto[]`
    - Crear `member-response.dto.ts` con: `userId`, `username`, `email`, `role`, `joinedAt`
    - _Requirements: 1.3, 2.4, 8.1_

- [x] 4. Implementar `CampaignsService`
  - [x] 4.1 Crear estructura base del servicio en `src/modules/campaigns/campaigns.service.ts`
    - Decorar con `@Injectable()`; inyectar `@InjectRepository(Campaign)`, `@InjectRepository(CampaignMember)` (ambos de `@nestjs/typeorm`), `DataSource` de `typeorm` via `@InjectDataSource()` de `@nestjs/typeorm` para transacciones atómicas, y `UsersService`
    - Implementar método privado `findMember(campaignId, userId): Promise<CampaignMember | null>` como abstracción reutilizable
    - _Requirements: 10.3_

  - [x] 4.2 Implementar `getDashboard(userId)` y `findOne(campaignId, userId)`
    - `getDashboard`: consultar todos los `CampaignMember` del usuario con relación a `Campaign`; separar por `role` en `asDungeonMaster` / `asPlayer`; mapear a `CampaignSummaryDto`; nunca lanzar excepción (retornar colecciones vacías)
    - `findOne`: verificar membresía → `ForbiddenException` si no existe; verificar campaña → `NotFoundException`; retornar `CampaignResponseDto` completo
    - _Requirements: 1.1, 1.2, 1.3, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 4.3 Implementar `create(userId, dto)` con transacción atómica
    - Crear `Campaign` con `gameSystem = 'dnd_5e'` y `status = CampaignStatus.ACTIVE`
    - Dentro de `dataSource.transaction()`: crear `Campaign` y `CampaignMember` con `role = DUNGEON_MASTER` de forma atómica
    - Retornar `CampaignResponseDto` con la campaña y el miembro DM
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 10.1_

  - [x] 4.4 Implementar `update(campaignId, userId, dto)` y `updateStatus(campaignId, userId, dto)`
    - `update`: verificar que `userId` sea DM → `ForbiddenException`; verificar existencia → `NotFoundException`; aplicar solo los campos presentes en `dto`; nunca modificar `gameSystem`
    - `updateStatus`: verificar DM → `ForbiddenException`; verificar existencia → `NotFoundException`; actualizar `status`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4_

  - [x] 4.5 Implementar `transferOwnership(campaignId, userId, dto)` con transacción atómica
    - Verificar que `userId` sea DM → `ForbiddenException`; verificar que `targetUserId` sea miembro → `BadRequestException`
    - Dentro de `dataSource.transaction()`: actualizar DM actual a `PLAYER` y target a `DUNGEON_MASTER` de forma atómica
    - Retornar `CampaignResponseDto` actualizado
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 10.1, 10.2_

  - [x] 4.6 Implementar `addMember(campaignId, userId, dto)`, `getMembers(campaignId, userId)` y `removeMember(campaignId, userId, targetUserId)`
    - `addMember`: verificar DM → `ForbiddenException`; verificar que target existe via `UsersService.findById` → `NotFoundException`; verificar no duplicado → `ConflictException`; crear `CampaignMember` con `PLAYER`
    - `getMembers`: verificar membresía primero → `ForbiddenException`; verificar existencia → `NotFoundException`; retornar `MemberResponseDto[]` con datos del `User`
    - `removeMember`: verificar DM → `ForbiddenException`; verificar `targetUserId !== userId` → `BadRequestException`; buscar miembro → `NotFoundException`; eliminar
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 9.1, 9.2, 9.3, 9.4_

- [x] 5. Checkpoint — Verificar lógica de negocio del servicio
  - Asegurarse de que los tests unitarios del servicio pasen. Consultar al usuario si hay dudas.

- [x] 6. Escribir tests del servicio
  - [x] 6.1 Escribir tests unitarios para `CampaignsService` en `src/modules/campaigns/campaigns.service.spec.ts`
    - Mockear `Repository<Campaign>`, `Repository<CampaignMember>`, y `UsersService` con `jest.fn()`
    - Mockear `DataSource` con `{ transaction: jest.fn().mockImplementation((cb) => cb(mockEntityManager)) }` donde `mockEntityManager` es un objeto con `save` y `update` mockeados — esto permite probar la lógica dentro de las transacciones
    - `getDashboard`: retorna colecciones vacías si no hay membresías; separa correctamente DM y Player
    - `create`: crea campaña con `gameSystem = 'dnd_5e'` y `status = ACTIVE`; asigna creador como DM
    - `findOne`: lanza `ForbiddenException` si el usuario no es miembro; lanza `NotFoundException` si la campaña no existe
    - `update`: lanza `ForbiddenException` para no-DM; no modifica `gameSystem`
    - `updateStatus`: lanza `ForbiddenException` para no-DM; actualiza correctamente el estado
    - `transferOwnership`: lanza `BadRequestException` si target no es miembro; intercambia roles correctamente
    - `addMember`: lanza `ConflictException` si el usuario ya es miembro; lanza `NotFoundException` si el usuario no existe
    - `getMembers`: verifica membresía antes de verificar existencia de campaña (orden correcto)
    - `removeMember`: lanza `BadRequestException` si DM intenta eliminarse a sí mismo; lanza `NotFoundException` si target no es miembro
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 5.1, 5.4, 6.1, 6.3, 7.2, 7.3, 7.4, 8.2, 9.2, 9.3, 9.4_

  - [ ]* 6.2 Escribir property test — Property 1: Creación produce exactamente un miembro DM
    - **Property 1: La creación de una campaña produce exactamente un miembro DM**
    - **Validates: Requirements 2.1, 10.1**
    - Usar `fc.record({ name: fc.string({ minLength: 1 }), ... })` y `fc.uuid()` como `userId`
    - Verificar que la lista de miembros tenga exactamente un elemento con `role == DUNGEON_MASTER` y `userId == creador`

  - [ ]* 6.3 Escribir property test — Property 2: Transferencia garantiza exactamente un DM activo
    - **Property 2: La transferencia de propiedad garantiza exactamente un DM activo**
    - **Validates: Requirements 6.1, 6.4, 10.1, 10.2**
    - Generar campaña con DM y al menos un Player con `fc.uuid()`
    - Verificar que tras `transferOwnership` hay exactamente un `DUNGEON_MASTER` (el target) y el DM anterior es `PLAYER`

  - [ ]* 6.4 Escribir property test — Property 3: addMember con miembro existente lanza ConflictException
    - **Property 3: No se puede agregar un miembro que ya pertenece a la campaña**
    - **Validates: Requirements 7.2**
    - Usar `fc.uuid()` para campaignId y userId; simular que el miembro ya existe en el mock
    - Verificar que `addMember` lanza `ConflictException` sin crear un nuevo `CampaignMember`

  - [ ]* 6.5 Escribir property test — Property 4: El DM no puede eliminarse a sí mismo
    - **Property 4: El DM activo no puede eliminarse a sí mismo**
    - **Validates: Requirements 9.4**
    - Usar `fc.uuid()` como `userId` y pasarlo también como `targetUserId`
    - Verificar que `removeMember` lanza `BadRequestException` sin ejecutar operación de eliminación

  - [ ]* 6.6 Escribir property test — Property 5: Dashboard agrupa correctamente N+M campañas
    - **Property 5: El dashboard agrupa correctamente todas las campañas del usuario**
    - **Validates: Requirements 1.1, 1.2, 1.3**
    - Usar `fc.uniqueArray(fc.uuid(), { minLength: 0, maxLength: 5 })` para IDs de campañas DM y Player
    - Verificar que `asDungeonMaster.length === N`, `asPlayer.length === M`, sin superposición

  - [ ]* 6.7 Escribir property test — Property 6: Campos por defecto persisten correctamente
    - **Property 6: Los campos de creación persisten con valores por defecto correctos**
    - **Validates: Requirements 2.2**
    - Usar `fc.record({ name: fc.string({ minLength: 1 }), ... })` como `CreateCampaignDto`
    - Verificar que la campaña creada tiene `gameSystem == 'dnd_5e'` y `status == 'active'`

  - [ ]* 6.8 Escribir property test — Property 7: Solo el DM puede modificar la campaña
    - **Property 7: Solo el DM puede modificar o gestionar la campaña**
    - **Validates: Requirements 4.2, 5.4, 6.3, 7.4, 9.3**
    - Simular usuario con rol `PLAYER` para cada operación DM-only
    - Verificar que `update`, `updateStatus`, `transferOwnership`, `addMember` y `removeMember` lanzan `ForbiddenException`

  - [ ]* 6.9 Escribir property test — Property 8: Agregar N jugadores distintos acumula membresías
    - **Property 8: Agregar múltiples jugadores distintos acumula membresías correctamente**
    - **Validates: Requirements 7.5**
    - Usar `fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 10 })` como lista de userIds
    - Verificar que tras N invocaciones exitosas hay N nuevos miembros con `role == PLAYER`

- [x] 7. Checkpoint — Verificar que todos los tests del servicio pasen
  - Asegurarse de que los tests unitarios y los property tests del servicio pasen. Consultar al usuario si hay dudas.

- [x] 8. Crear `CampaignsController`
  - [x] 8.1 Crear `CampaignsController` en `src/modules/campaigns/campaigns.controller.ts`
    - Aplicar `@UseGuards(JwtAuthGuard)` y `@ApiTags('campaigns')` a nivel de clase; usar `@Controller('campaigns')`
    - Declarar `getDashboard` (GET `/dashboard`) **antes** que `findOne` (GET `/:id`) para evitar que Express interprete `dashboard` como param `:id`
    - Implementar los 9 endpoints delegando a `CampaignsService`: `getDashboard`, `create`, `findOne`, `update`, `updateStatus`, `transferOwnership`, `addMember`, `getMembers`, `removeMember`
    - En `DELETE /:id/members/:memberId`: usar `:memberId` como nombre del parámetro de ruta (no `:userId`) y pasarlo como `targetUserId` al servicio para evitar conflicto con `req.user.id`
    - Extraer `req.user.id` usando `@Request() req: AuthenticatedRequest` en cada endpoint protegido
    - Agregar decoradores Swagger (`@ApiOperation`, `@ApiResponse`) en cada endpoint
    - _Requirements: 1.4, 10.3_

- [x] 9. Crear `CampaignsModule` y registrar en `AppModule`
  - [x] 9.1 Crear `CampaignsModule` en `src/modules/campaigns/campaigns.module.ts`
    - Importar `TypeOrmModule.forFeature([Campaign, CampaignMember])` y `UsersModule`
    - Registrar `CampaignsController` en `controllers` y `CampaignsService` en `providers`
    - Exportar `CampaignsService` para uso futuro por otros módulos
    - _Requirements: 10.3_

  - [x] 9.2 Registrar `CampaignsModule` en `AppModule`
    - Agregar `CampaignsModule` a los `imports` de `AppModule` después de `AuthModule`
    - _Requirements: 10.3_

- [ ] 10. Checkpoint final — Build y tests completos
  - Verificar que la aplicación compila sin errores con `npm run build`
  - Verificar que todos los tests pasan con `npm test`
  - Consultar al usuario si hay dudas antes de dar por completada la implementación.

## Notes

- Las tareas marcadas con `*` son opcionales y pueden omitirse para un MVP más rápido.
- `fast-check` ya está instalado como devDependency (`^4.8.0`) — no requiere instalación.
- Los property tests van en `src/modules/campaigns/campaigns.service.properties.spec.ts`, colocados junto al servicio.
- Los tests unitarios van en `src/modules/campaigns/campaigns.service.spec.ts`.
- Tests E2E bajo `test/campaigns.e2e-spec.ts` (fuera del alcance de estas tareas, pueden agregarse como tarea opcional adicional).
- La ruta `GET /dashboard` DEBE declararse antes de `GET /:id` en el controlador — esto es crítico para el routing correcto.
- El parámetro `:memberId` en `DELETE /:id/members/:memberId` evita la colisión con `req.user.id`.
- `create()` y `transferOwnership()` usan `dataSource.transaction()` para garantizar atomicidad (RB-01, RB-02).
- `getMembers` verifica membresía antes de existencia de campaña (evita revelar si la campaña existe a no-miembros).
- Cada tarea referencia requisitos específicos para trazabilidad.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "3.1", "3.2"] },
    { "id": 2, "tasks": ["2.3", "4.1"] },
    { "id": 3, "tasks": ["4.2", "4.3"] },
    { "id": 4, "tasks": ["4.4", "4.5"] },
    { "id": 5, "tasks": ["4.6"] },
    { "id": 6, "tasks": ["5"] },
    { "id": 7, "tasks": ["6.1"] },
    { "id": 8, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1"] },
    { "id": 11, "tasks": ["9.1"] },
    { "id": 12, "tasks": ["9.2"] },
    { "id": 13, "tasks": ["10"] }
  ]
}
```
