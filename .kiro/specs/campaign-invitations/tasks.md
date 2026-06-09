# Implementation Plan: Campaign Invitations Module

## Overview

Implementación del módulo `campaign-invitations` para el sistema D&D 5e Manager. El módulo gestiona el ciclo de vida completo de invitaciones de campaña: el Dungeon Master envía una invitación a un usuario registrado por email; el usuario la acepta o rechaza; solo al aceptar se crea el `CampaignMember` con rol `PLAYER`.

Stack: NestJS + TypeORM + PostgreSQL. Tests unitarios con Jest; property-based tests con fast-check.

**Notas de implementación a aplicar:**
1. El endpoint existente `POST /campaigns/:id/members` (`addMember` en `CampaignsService`) se conserva — el flujo de invitaciones es aditivo, no un reemplazo en esta implementación
2. `CampaignsModule` ya exporta `CampaignsService` — importarlo directamente, **no** re-registrar `Campaign` en `forFeature` de este módulo
3. `UsersModule` ya exporta `UsersService` — importarlo directamente; `UsersService.findByEmail` ya existe, no hace falta añadirlo
4. Para verificar si el usuario es DM de una campaña, inyectar `Repository<CampaignMember>` directamente vía `TypeOrmModule.forFeature([CampaignInvitation, CampaignMember])` (TypeORM permite registrar la misma entidad en múltiples módulos)
5. El flujo `accept` usa `DataSource.transaction()` igual que `CampaignsService`
6. Los campos de entidad usan `!` non-null assertions igual que las entidades existentes
7. Registrar `CampaignInvitationsModule` en `AppModule`

---

## Tasks

- [x] 1. Crear enum e infraestructura base del módulo
  - Crear `src/modules/campaign-invitations/enums/invitation-status.enum.ts` con valores `pending`, `accepted`, `rejected`
  - Crear la estructura de directorios: `entities/`, `enums/`, `dto/`
  - _Requirements: 7.1, 7.4_

- [x] 2. Crear entidad `CampaignInvitation`
  - [x] 2.1 Crear `src/modules/campaign-invitations/entities/campaign-invitation.entity.ts`
    - Columnas: `id` (uuid PK), `campaign_id` (uuid), `invited_user_id` (uuid), `status` (enum `InvitationStatus`, default `pending`), `created_at`
    - Índice compuesto en `['campaignId', 'invitedUserId']`
    - Relaciones `ManyToOne` hacia `Campaign` y `User` con `onDelete: 'CASCADE'`
    - Todos los campos con `!` non-null assertion
    - _Requirements: 7.1, 7.2, 7.3_

  - [ ]* 2.2 Escribir property test — Propiedad 1: El estado de una invitación siempre es un valor válido del enum
    - **Propiedad 1: Invitation status is always a valid enum value**
    - **Validates: Requirements 7.1, 7.4**
    - _Requirements: 7.1, 7.4_

- [x] 3. Crear DTOs de request y response
  - [x] 3.1 Crear `src/modules/campaign-invitations/dto/send-invitation.dto.ts`
    - Campo `email` con `@IsEmail()` y decoradores `@ApiProperty`
    - _Requirements: 1.1, 1.2_

  - [x] 3.2 Crear `src/modules/campaign-invitations/dto/invitation-response.dto.ts`
    - Campos: `id`, `campaignId`, `invitedUserId`, `invitedUsername`, `status` (`InvitationStatus`), `createdAt`
    - Decoradores `@ApiProperty` en todos los campos
    - _Requirements: 1.1, 2.3_

  - [x] 3.3 Crear `src/modules/campaign-invitations/dto/received-invitation.dto.ts`
    - Campos: `id`, `campaignId`, `campaignName`, `campaignStatus` (`CampaignStatus`), `status` (`InvitationStatus`), `createdAt`
    - Decoradores `@ApiProperty` en todos los campos
    - _Requirements: 3.2_

- [x] 4. Implementar `CampaignInvitationsService` — base e inyección de dependencias
  - [x] 4.1 Crear `src/modules/campaign-invitations/campaign-invitations.service.ts` con constructor e inyección de dependencias
    - Inyectar: `@InjectRepository(CampaignInvitation)`, `@InjectRepository(CampaignMember)`, `@InjectDataSource()`, `CampaignsService`, `UsersService`
    - Implementar helper privado `assertIsDungeonMaster(campaignId, userId)`: busca `CampaignMember` por `{ campaignId, userId }`, lanza `ForbiddenException('Solo el Dungeon Master puede gestionar invitaciones')` si no existe o `role !== DUNGEON_MASTER`
    - Implementar helper privado `findCampaignOrFail(campaignId)`: consulta directamente el `campaignRepository` (o usa `campaignRepository.existsBy({ id: campaignId })`); **no usar** `campaignsService.findOne` porque ese método requiere `userId` y verifica membresía — no es adecuado para una verificación de existencia pura. Lanza `NotFoundException('Campaña no encontrada')` si no existe
    - Implementar helper privado `mapToResponseDto(invitation, username)` → `InvitationResponseDto`
    - _Requirements: 1.3, 2.2, 7.1, 8.1, 8.4_

  - [x] 4.2 Implementar método `sendInvitation(campaignId, requestingUserId, dto)`
    - Verificar existencia de campaña → lanza 404 si no existe
    - Verificar que el solicitante es DM → lanza 403 si no lo es
    - Validar que `dto.email` no es el email del DM solicitante → lanza `BadRequestException('No puedes invitarte a ti mismo')`
    - Buscar usuario por email con `usersService.findByEmail` → el método retorna `User | null`; si retorna `null`, lanzar manualmente `NotFoundException('Cuenta no registrada')`
    - Verificar que el usuario objetivo no es ya miembro (`memberRepository.findOne({ where: { campaignId, userId } })`) → lanza `ConflictException('El usuario ya es miembro de esta campaña')` si existe
    - Verificar que no existe ya una invitación pendiente para el mismo `(campaignId, invitedUserId)` → lanza `ConflictException('Ya existe una invitación pendiente para este usuario')` si existe
    - Crear y persistir `CampaignInvitation` con `status = PENDING` → retornar `InvitationResponseDto`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [ ]* 4.3 Escribir property test — Propiedad 3: No pueden existir dos invitaciones pendientes para el mismo par `(campaignId, invitedUserId)`
    - **Propiedad 3: No two pending invitations can exist for the same (campaignId, invitedUserId) pair**
    - **Validates: Requirements 1.6, 7.2**
    - _Requirements: 1.6, 7.2_

  - [ ]* 4.4 Escribir property test — Propiedad 6: Autorización DM se aplica en todas las operaciones de campaña
    - **Propiedad 6: DM authorization is enforced on all campaign-scoped operations**
    - **Validates: Requirements 1.3, 2.2, 8.4**
    - _Requirements: 1.3, 2.2, 8.4_

- [x] 5. Implementar métodos de consulta en `CampaignInvitationsService`
  - [x] 5.1 Implementar método `listByCampaign(campaignId, requestingUserId)`
    - Verificar existencia de campaña → 404
    - Verificar que el solicitante es DM → 403
    - Consultar todas las invitaciones del `campaignId` con relación `invitedUser` cargada
    - Retornar array de `InvitationResponseDto` (vacío si no hay invitaciones)
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 5.2 Implementar método `listReceived(userId)`
    - Consultar invitaciones donde `invitedUserId = userId` AND `status = PENDING` con relación `campaign` cargada
    - Retornar array de `ReceivedInvitationDto` (vacío si no hay invitaciones pendientes)
    - _Requirements: 3.1, 3.2, 3.3_

  - [ ]* 5.3 Escribir property test — Propiedad 9: `listByCampaign` retorna todas las invitaciones de esa campaña
    - **Propiedad 9: List-by-campaign returns all invitations for that campaign**
    - **Validates: Requirements 2.1, 2.3**
    - _Requirements: 2.1, 2.3_

  - [ ]* 5.4 Escribir property test — Propiedad 10: `listReceived` retorna solo invitaciones pendientes del usuario solicitante
    - **Propiedad 10: List-received returns only pending invitations for the requesting user**
    - **Validates: Requirements 3.1, 3.2, 3.3**
    - _Requirements: 3.1, 3.2, 3.3_

- [x] 6. Implementar métodos de mutación en `CampaignInvitationsService`
  - [x] 6.1 Implementar método `accept(invitationId, userId)` con transacción
    - Buscar invitación → 404 si no existe
    - Verificar que `invitation.invitedUserId === userId` → 403 si no coincide
    - Verificar que `invitation.status === PENDING` → `BadRequestException('Solo se pueden aceptar o rechazar invitaciones pendientes')` si no lo es
    - Verificar que el usuario no es ya miembro de la campaña → 409 si ya lo es
    - Iniciar `dataSource.transaction`: actualizar `status = ACCEPTED` + crear `CampaignMember` con `role = PLAYER` atómicamente
    - Retornar `InvitationResponseDto` con estado actualizado
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 6.2 Escribir property test — Propiedad 2: Aceptar una invitación siempre crea exactamente un `CampaignMember` con rol `PLAYER`
    - **Propiedad 2: Accepting an invitation always creates exactly one CampaignMember with role PLAYER**
    - **Validates: Requirements 4.1**
    - _Requirements: 4.1_

  - [ ]* 6.3 Escribir property test — Propiedad 7: La propiedad del usuario invitado se aplica en aceptar y rechazar
    - **Propiedad 7: Invited user ownership is enforced on accept and reject**
    - **Validates: Requirements 4.3, 5.3, 8.3**
    - _Requirements: 4.3, 5.3, 8.3_

  - [x] 6.4 Implementar método `reject(invitationId, userId)`
    - Buscar invitación → 404 si no existe
    - Verificar que `invitation.invitedUserId === userId` → 403 si no coincide
    - Verificar que `invitation.status === PENDING` → `BadRequestException('Solo se pueden aceptar o rechazar invitaciones pendientes')` si no lo es
    - Actualizar `status = REJECTED` y persistir → retornar `InvitationResponseDto`
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [ ]* 6.5 Escribir property test — Propiedad 4: Rechazar una invitación nunca crea un `CampaignMember`
    - **Propiedad 4: Rejecting an invitation never results in a CampaignMember being created**
    - **Validates: Requirements 5.1**
    - _Requirements: 5.1_

  - [x] 6.6 Implementar método `cancel(invitationId, userId)`
    - Buscar invitación → 404 si no existe
    - Verificar que el usuario es DM de `invitation.campaignId` (usando `memberRepository`) → 403 si no lo es
    - Verificar que `invitation.status === PENDING` → `BadRequestException('Solo se pueden cancelar invitaciones pendientes')` si no lo es
    - Eliminar el registro de la invitación → retornar `void`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [ ]* 6.7 Escribir property test — Propiedad 5: Solo una invitación pendiente puede transicionar a aceptado o rechazado
    - **Propiedad 5: Only a pending invitation can transition to accepted or rejected**
    - **Validates: Requirements 4.4, 5.4, 6.4, 7.4**
    - _Requirements: 4.4, 5.4, 6.4, 7.4_

  - [ ]* 6.8 Escribir property test — Propiedad 8: Las invitaciones aceptadas y rechazadas se retienen y son consultables
    - **Propiedad 8: Accepted and rejected invitations are retained and queryable**
    - **Validates: Requirements 7.3**
    - _Requirements: 7.3_

- [x] 7. Crear controladores
  - [x] 7.1 Crear `src/modules/campaign-invitations/campaign-invitations.controller.ts`
    - Prefijo: `campaigns/:campaignId/invitations`
    - Decorar clase con `@ApiTags('campaign-invitations')`, `@ApiBearerAuth()`, `@UseGuards(JwtAuthGuard)`
    - Implementar `POST /` → `sendInvitation` → 201 Created
    - Implementar `GET /` → `listByCampaign` → 200 OK
    - Extraer `req.user.id` del JWT en cada handler; sin lógica de negocio
    - _Requirements: 1.1, 2.1, 8.1, 8.2_

  - [x] 7.2 Crear `src/modules/campaign-invitations/invitations.controller.ts`
    - Prefijo: `invitations`
    - Decorar clase con `@ApiTags('invitations')`, `@ApiBearerAuth()`, `@UseGuards(JwtAuthGuard)`
    - Implementar `GET /received` → `listReceived` → 200 OK
    - Implementar `PATCH /:id/accept` → `accept` → 200 OK
    - Implementar `PATCH /:id/reject` → `reject` → 200 OK
    - Implementar `DELETE /:id` → `cancel` → 204 No Content
    - Extraer `req.user.id` del JWT en cada handler; sin lógica de negocio
    - _Requirements: 3.1, 4.1, 5.1, 6.1, 8.1, 8.2_

- [x] 8. Crear `CampaignInvitationsModule` y registrarlo en `AppModule`
  - Crear `src/modules/campaign-invitations/campaign-invitations.module.ts`
    - `TypeOrmModule.forFeature([CampaignInvitation, CampaignMember])` — TypeORM permite registrar `CampaignMember` en múltiples módulos; **no** añadir `Campaign` aquí
    - Importar `CampaignsModule` (para `CampaignsService`) y `UsersModule` (para `UsersService`)
    - Registrar `CampaignInvitationsController`, `InvitationsController` y `CampaignInvitationsService`
    - No exportar nada (ningún otro módulo depende de este)
  - Agregar `CampaignInvitationsModule` al array `imports` de `src/app.module.ts`
  - _Requirements: 8.1, 8.2_

- [x] 9. Checkpoint — Verificar compilación
  - Compilar el proyecto (`nest build`) para confirmar que no hay errores de TypeScript
  - Verificar que `CampaignInvitationsModule` está correctamente registrado en `AppModule`
  - Asegurarse de que todas las entidades están registradas y todos los imports son correctos
  - Preguntar al usuario si hay dudas antes de continuar con los tests

- [ ] 10. Crear migración de base de datos
  - [ ] 10.1 Generar migración TypeORM para la tabla `campaign_invitations`
    - Crear tabla con columnas: `id` (uuid PK), `campaign_id` (uuid FK → campaigns, ON DELETE CASCADE), `invited_user_id` (uuid FK → users, ON DELETE CASCADE), `status` (enum `pending/accepted/rejected`, default `pending`), `created_at`
    - Crear índice compuesto en `(campaign_id, invited_user_id)`
    - _Requirements: 7.1, 7.2_

- [ ] 11. Escribir unit tests para `CampaignInvitationsService`
  - [ ] 11.1 Crear `src/modules/campaign-invitations/campaign-invitations.service.spec.ts` con setup de mocks
    - Usar `Test.createTestingModule` con repositorios mockeados (`jest.fn()`) y `DataSource` mockeado
    - Mockear `CampaignsService` y `UsersService`
    - Definir builders/helpers para crear objetos `CampaignInvitation`, `CampaignMember` y `User` de prueba
    - _Requirements: 1.1, 4.1, 5.1, 6.1, 7.1_

  - [ ]* 11.2 Escribir tests unitarios para `sendInvitation`
    - Happy path: crea invitación y retorna DTO con status `pending`
    - Lanza `NotFoundException('Campaña no encontrada')` si la campaña no existe
    - Lanza `ForbiddenException` si el solicitante no es DM
    - Lanza `BadRequestException` si el email pertenece al DM solicitante
    - Lanza `NotFoundException('Cuenta no registrada')` si el email no está registrado
    - Lanza `ConflictException` si el usuario ya es miembro de la campaña
    - Lanza `ConflictException` si ya existe una invitación pendiente para el mismo par
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [ ]* 11.3 Escribir tests unitarios para `listByCampaign` y `listReceived`
    - `listByCampaign`: retorna lista vacía si no hay invitaciones
    - `listByCampaign`: lanza 403 si el solicitante no es DM
    - `listByCampaign`: retorna todas las invitaciones con los campos correctos
    - `listReceived`: retorna solo invitaciones `pending` del usuario solicitante
    - `listReceived`: retorna lista vacía si no hay invitaciones pendientes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3_

  - [ ]* 11.4 Escribir tests unitarios para `accept`
    - Happy path: actualiza status a `accepted` y crea `CampaignMember` con `role = PLAYER` en transacción
    - Lanza `NotFoundException` si la invitación no existe
    - Lanza `ForbiddenException` si el `userId` no coincide con `invitedUserId`
    - Lanza `BadRequestException` si la invitación no está `pending`
    - Lanza `ConflictException` si el usuario ya es miembro al momento de aceptar
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 11.5 Escribir tests unitarios para `reject` y `cancel`
    - `reject`: actualiza status a `rejected` sin crear `CampaignMember`
    - `reject`: lanza `ForbiddenException` si el `userId` no coincide con `invitedUserId`
    - `reject`: lanza `BadRequestException` si la invitación no está `pending`
    - `cancel`: elimina el registro de la invitación
    - `cancel`: lanza `ForbiddenException` si el solicitante no es DM de la campaña
    - `cancel`: lanza `BadRequestException` si la invitación no está `pending`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.1, 6.2, 6.3, 6.4_

- [ ] 12. Checkpoint final — Ejecutar toda la suite de tests
  - Ejecutar `npx jest --testPathPattern=campaign-invitations --run` para validar unit tests y PBT
  - Asegurarse de que todos los tests pasan; pedir al usuario que resuelva dudas si alguno falla

---

## Notes

- Las tareas marcadas con `*` son opcionales y pueden saltarse para un MVP más rápido
- Cada tarea referencia los criterios de aceptación específicos del requirements.md para trazabilidad
- Los checkpoints (tareas 9 y 12) validan el progreso incremental antes de continuar
- `UsersService.findByEmail` ya existe — no es necesario añadirlo como tarea
- `CampaignMember` se registra en `forFeature` de `CampaignInvitationsModule` para inyectar el repositorio directamente; esto es independiente de su registro en `CampaignsModule`
- El flujo `accept` usa `DataSource.transaction()` para garantizar atomicidad entre la actualización del estado y la creación del `CampaignMember`
- Las invitaciones aceptadas y rechazadas se retienen en base de datos; solo las canceladas (pending) se eliminan
- El endpoint `POST /campaigns/:id/members` de `CampaignsService` se conserva; el flujo de invitaciones es aditivo
- La restricción de unicidad `(campaignId, invitedUserId)` para invitaciones `pending` se aplica a nivel de aplicación (verificación previa al insert), consistente con el patrón de `CampaignMember`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "3.2", "3.3"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2"] },
    { "id": 5, "tasks": ["4.3", "4.4", "5.1", "5.2"] },
    { "id": 6, "tasks": ["5.3", "5.4", "6.1"] },
    { "id": 7, "tasks": ["6.2", "6.3", "6.4"] },
    { "id": 8, "tasks": ["6.5", "6.6"] },
    { "id": 9, "tasks": ["6.7", "6.8", "7.1", "7.2"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["11.2", "11.3", "11.4", "11.5"] }
  ]
}
```
