# Implementation Plan: Characters Module

## Overview

Implementación del módulo `characters` para el sistema D&D 5e Manager. El módulo gestiona el ciclo de vida completo de personajes dentro de una campaña, incluyendo creación, consulta con visibilidad, actualización de datos narrativos, modificación de HP/XP/stats con historial de auditoría, y asignación de personajes a jugadores.

Stack: NestJS + TypeORM + PostgreSQL. Tests unitarios con Jest; property-based tests con fast-check.

**Notas de corrección a aplicar durante implementación:**
1. Eliminar la importación de `CampaignsModule` del `CharactersModule` (el módulo es redundante; `CampaignMember` se registra directamente en `forFeature`)
2. Eliminar `IsNull` del import en `UpdateCharacterOwnerDto` (no se usa)
3. Registrar `CharactersModule` en `src/app.module.ts`

---

## Tasks

- [x] 1. Crear enums del módulo de personajes
  - Crear `src/modules/characters/enums/character-status.enum.ts` con valores `active`, `dead`, `retired`, `missing`, `npc_temp`
  - Crear `src/modules/characters/enums/character-visibility.enum.ts` con valores `dm_only`, `owner`, `campaign_players`
  - Crear `src/modules/characters/enums/history-entry-type.enum.ts` con valores `damage`, `healing`, `xp_change`, `manual_adjustment`
  - _Requirements: 1.1, 3.2, 4.3, 5.4, 6.2, 10.1–10.4_

- [x] 2. Crear entidades TypeORM
  - [x] 2.1 Crear entidad `Character` en `src/modules/characters/entities/character.entity.ts`
    - Columnas: `id` (uuid PK), `campaign_id`, `owner_id` (nullable), `name`, `race`, `class` (propiedad `characterClass`), `level`, `xp`, `current_hp`, `max_hp`, seis stats, `notes`, `image_url`, `status` (enum), `visibility` (enum), `created_at`, `updated_at`
    - Relación `OneToMany` hacia `CharacterHistoryEntry`
    - Índices en `campaignId` y `ownerId`
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 11.1–11.6_

  - [x] 2.2 Crear entidad `CharacterHistoryEntry` en `src/modules/characters/entities/character-history-entry.entity.ts`
    - Columnas: `id` (uuid PK), `character_id`, `type` (enum), `amount`, `description` (nullable), `responsible_user_id`, `created_at` (sin `updated_at`)
    - Relación `ManyToOne` hacia `Character` con `onDelete: 'CASCADE'`
    - Índice en `characterId`
    - _Requirements: 8.1, 8.3, 11.7_

- [x] 3. Crear DTOs de request
  - [x] 3.1 Crear `CreateCharacterDto` en `src/modules/characters/dto/create-character.dto.ts`
    - Campos requeridos: `name`, `race`, `characterClass`, `level` [1–20], `maxHp` [≥1], seis stats [1–30], `status`
    - Campos opcionales: `xp` [≥0], `visibility`, `ownerId` (UUID), `notes`, `imageUrl`
    - Decoradores `@ApiProperty` / `@ApiPropertyOptional` y validadores de `class-validator`
    - _Requirements: 1.1, 1.9, 1.10, 1.11_

  - [x] 3.2 Crear `UpdateCharacterDto` en `src/modules/characters/dto/update-character.dto.ts`
    - Todos los campos opcionales: `name`, `race`, `characterClass`, `level` [1–20], `notes`, `imageUrl`, `status`, `visibility`
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 10.5_

  - [x] 3.3 Crear `UpdateCharacterHpDto` en `src/modules/characters/dto/update-character-hp.dto.ts`
    - `operation`: `'damage' | 'heal' | 'set_max'` (usar `@IsIn`)
    - `amount`: entero ≥1
    - `description`: opcional
    - _Requirements: 4.1, 4.2, 4.4, 4.6_

  - [x] 3.4 Crear `UpdateCharacterXpDto` en `src/modules/characters/dto/update-character-xp.dto.ts`
    - `operation`: `'add' | 'set'` (usar `@IsIn`)
    - `amount`: entero ≥0 (validación `add > 0` se aplica en el servicio)
    - `description`: opcional
    - _Requirements: 5.1, 5.2, 5.3, 5.5_

  - [x] 3.5 Crear `UpdateCharacterStatsDto` en `src/modules/characters/dto/update-character-stats.dto.ts`
    - Seis stats, todos opcionales, rango [1–30] con `@Min(1) @Max(30)`
    - _Requirements: 6.1, 6.3_

  - [x] 3.6 Crear `UpdateCharacterOwnerDto` en `src/modules/characters/dto/update-character-owner.dto.ts`
    - `ownerId`: `string | null`; usar `@ValidateIf` + `@IsUUID` para validar sólo cuando no sea `null`
    - **No incluir `IsNull` en el import** (no se necesita)
    - _Requirements: 7.1, 7.2, 7.3_

- [x] 4. Crear DTOs de response
  - [x] 4.1 Crear `CharacterResponseDto` en `src/modules/characters/dto/character-response.dto.ts`
    - Todos los campos del personaje: `id`, `campaignId`, `ownerId`, `name`, `race`, `characterClass`, `level`, `xp`, `currentHp`, `maxHp`, seis stats, `notes`, `imageUrl`, `status`, `visibility`, `createdAt`, `updatedAt`
    - Decoradores `@ApiProperty` para Swagger
    - _Requirements: 1.1, 2.1, 2.2_

  - [x] 4.2 Crear `HistoryEntryResponseDto` en `src/modules/characters/dto/history-entry-response.dto.ts`
    - Campos: `id`, `type`, `amount`, `description`, `responsibleUserId`, `createdAt`
    - _Requirements: 8.2, 8.3_

- [x] 5. Implementar `CharactersService`
  - [x] 5.1 Crear `src/modules/characters/characters.service.ts` con constructor e inyección de dependencias
    - Inyectar: `@InjectRepository(Character)`, `@InjectRepository(CharacterHistoryEntry)`, `@InjectRepository(CampaignMember)`, `@InjectDataSource()`
    - _Requirements: 1.7, 2.4, 3.3, 4.7, 5.6, 6.4, 7.4, 8.4_

  - [x] 5.2 Implementar helpers privados: `assertIsDungeonMaster`, `assertIsCampaignMember`, `findCharacterOrFail`, `mapToResponseDto`, `mapToHistoryDto`
    - `assertIsDungeonMaster`: busca `CampaignMember` por `{ campaignId, userId }`, lanza `ForbiddenException` si no existe o `role !== DUNGEON_MASTER`
    - `assertIsCampaignMember`: lanza `ForbiddenException` si no existe como miembro
    - `findCharacterOrFail`: busca por `{ id: characterId, campaignId }`, lanza `NotFoundException` si no existe
    - `mapToResponseDto`: mapea `Character` → `CharacterResponseDto` (campo `class` → `characterClass`)
    - `mapToHistoryDto`: mapea `CharacterHistoryEntry` → `HistoryEntryResponseDto`
    - _Requirements: 1.6, 1.7, 2.4, 2.5, 8.4, 8.5_

  - [x] 5.3 Implementar método `create(campaignId, requestUserId, dto)`
    - Verificar DM → si `dto.ownerId` presente, verificar membresía → crear personaje con `currentHp = dto.maxHp`, `xp = dto.xp ?? 0`, `visibility = dto.visibility ?? dm_only` → persistir y retornar DTO
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [x] 5.4 Implementar métodos de consulta: `findAll` y `findOne`
    - `findAll`: verificar membresía → obtener rol → DM retorna todos; Player filtra por `visibility = campaign_players` OR `ownerId = userId`
    - `findOne`: verificar membresía → buscar personaje → DM retorna sin filtro; Player aplica reglas de visibilidad (`dm_only` → `ForbiddenException`, `owner` + ownerId≠userId → `ForbiddenException`)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 10.1, 10.2, 10.3_

  - [x] 5.5 Implementar método `update(campaignId, characterId, requestUserId, dto)`
    - Verificar DM → buscar personaje → aplicar patch parcial (solo campos presentes) → persistir → retornar DTO (sin historial)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 5.6 Implementar método `updateHp(campaignId, characterId, requestUserId, dto)` dentro de transacción
    - Verificar DM → iniciar transacción → buscar personaje → calcular nuevo HP según operación (`damage`: clamp a 0, `heal`: clamp a maxHp, `set_max`: actualizar maxHp y recortar currentHp) → persistir personaje → crear `CharacterHistoryEntry` siempre (aunque HP no cambie) → retornar DTO
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 9.1, 9.2, 9.3, 11.1, 11.2, 11.6_

  - [x] 5.7 Implementar método `updateXp(campaignId, characterId, requestUserId, dto)` dentro de transacción
    - Verificar DM → iniciar transacción → buscar personaje → calcular delta y nuevo xp (`add`: si amount ≤ 0 → `BadRequestException`; `set`: si amount < 0 → `BadRequestException`) → persistir → crear `CharacterHistoryEntry` con `type = xp_change`, `amount = delta` → retornar DTO
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 9.1, 9.2, 9.3, 11.3_

  - [x] 5.8 Implementar método `updateStats(campaignId, characterId, requestUserId, dto)` dentro de transacción
    - Verificar DM → iniciar transacción → buscar personaje → para cada stat presente en dto: guardar valor anterior, actualizar personaje, crear `CharacterHistoryEntry` con `type = manual_adjustment`, `amount = dto[stat]`, `description = "{stat}: {oldValue} → {newValue}"` → persistir personaje → retornar DTO
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 11.5_

  - [x] 5.9 Implementar métodos `updateOwner` y `getHistory`
    - `updateOwner`: verificar DM → buscar personaje → si `dto.ownerId !== null` verificar membresía del nuevo dueño → actualizar `ownerId` → persistir → retornar DTO (sin historial)
    - `getHistory`: verificar DM primero (antes de buscar personaje) → buscar personaje → consultar historial `{ where: { characterId }, order: { createdAt: 'DESC' } }` → retornar array de DTOs
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

- [x] 6. Crear `CharactersController`
  - Crear `src/modules/characters/characters.controller.ts`
  - Decorar la clase con `@ApiTags('characters')`, `@ApiBearerAuth()`, `@UseGuards(JwtAuthGuard)`, `@Controller('campaigns/:campaignId/characters')`
  - Implementar los 9 handlers delegando al servicio:
    - `POST /` → `create` → `201 Created`
    - `GET /` → `findAll` → `200 OK`
    - `GET /:characterId` → `findOne` → `200 OK`
    - `PATCH /:characterId` → `update` → `200 OK`
    - `PATCH /:characterId/hp` → `updateHp` → `200 OK`
    - `PATCH /:characterId/xp` → `updateXp` → `200 OK`
    - `PATCH /:characterId/stats` → `updateStats` → `200 OK`
    - `PATCH /:characterId/owner` → `updateOwner` → `200 OK`
    - `GET /:characterId/history` → `getHistory` → `200 OK`
  - Extraer `req.user.id` del JWT en cada handler; sin lógica de negocio
  - _Requirements: 1.12, 2.7, 2.8, 3.7, 4.9, 5.7, 6.5, 7.5, 8.6_

- [x] 7. Crear `CharactersModule` y registrarlo en `AppModule`
  - Crear `src/modules/characters/characters.module.ts`
    - `TypeOrmModule.forFeature([Character, CharacterHistoryEntry, CampaignMember])`
    - **No importar `CampaignsModule`** (eliminar esa importación del diseño; no es necesaria)
    - Registrar `CharactersController` y `CharactersService`; exportar `CharactersService`
  - Agregar `CharactersModule` al array `imports` de `src/app.module.ts`
  - _Requirements: 1.12, 2.7, 2.8, 3.7, 4.9, 5.7, 6.5, 7.5, 8.6_

- [x] 8. Checkpoint — Verificar compilación y smoke test manual
  - Compilar el proyecto (`nest build`) para confirmar que no hay errores de TypeScript
  - Verificar que `CharactersModule` está correctamente registrado en `AppModule`
  - Asegurarse de que todos los archivos están importados y las entidades registradas
  - Preguntar al usuario si hay dudas antes de continuar con los tests

- [ ] 9. Escribir unit tests para `CharactersService`
  - [ ] 9.1 Crear `src/modules/characters/characters.service.spec.ts` con setup de mocks
    - Usar `Test.createTestingModule` con repositorios mockeados (`jest.fn()`) y `DataSource` mockeado
    - Definir helpers/builders para crear objetos `Character` y `CharacterHistoryEntry` de prueba
    - _Requirements: 1.1, 1.7, 2.1, 2.4, 4.1, 4.3, 5.1, 6.1_

  - [ ]* 9.2 Escribir tests unitarios para `create`
    - Verifica que `currentHp = maxHp` al crear sin `currentHp` explícito
    - Verifica que `xp = 0` si no se pasa `xp`
    - Verifica que `visibility = dm_only` por defecto
    - Lanza `ForbiddenException` si el solicitante no es DM
    - Lanza `BadRequestException` si `ownerId` no es miembro de la campaña
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.7, 1.8_

  - [ ]* 9.3 Escribir tests unitarios para `findOne` y `findAll`
    - `findOne`: lanza `ForbiddenException` antes de buscar el personaje si no es miembro
    - `findOne`: player con `dm_only` recibe `ForbiddenException`
    - `findOne`: player con `owner` y `ownerId = userId` recibe el personaje
    - `findOne`: player con `owner` y `ownerId ≠ userId` recibe `ForbiddenException`
    - `findAll`: DM recibe todos; player solo recibe `campaign_players` y propios
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6, 10.1, 10.2, 10.3_

  - [ ]* 9.4 Escribir tests unitarios para `updateHp`
    - `damage`: `currentHp` nunca baja de 0 (aplicar daño mayor que HP actual)
    - `heal`: `currentHp` nunca supera `maxHp` (curar más que el déficit)
    - Siempre crea entrada de historial aunque el valor no cambie (daño a personaje con 0 HP)
    - `set_max`: actualiza `maxHp` y recorta `currentHp` si supera el nuevo máximo
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 11.1, 11.2, 11.6_

  - [ ]* 9.5 Escribir tests unitarios para `updateXp`
    - `add` con `amount <= 0` lanza `BadRequestException`
    - `add` registra delta correcto en historial
    - `set` con valor negativo lanza `BadRequestException`
    - `set` registra el delta (valor nuevo − valor anterior) en historial
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 11.3_

  - [ ]* 9.6 Escribir tests unitarios para `updateStats` y `getHistory`
    - `updateStats`: crea exactamente una entrada de historial por cada stat modificado
    - `updateStats`: la descripción de historial refleja el valor anterior y nuevo
    - `getHistory`: lanza `ForbiddenException` antes de verificar existencia del personaje
    - `getHistory`: retorna entradas en orden descendente
    - _Requirements: 6.1, 6.2, 8.2, 8.4_

- [ ] 10. Escribir property-based tests (PBT) para invariantes del Requirement 11
  - [ ] 10.1 Crear `src/modules/characters/characters.service.pbt.spec.ts` con setup compartido
    - Configurar `jest.setTimeout(60_000)` para acomodar múltiples runs de fast-check
    - Definir generadores `fc.integer` para rangos válidos e inválidos
    - _Requirements: 11.1–11.8_

  - [ ]* 10.2 Escribir property test — Property 1: HP Bounds
    - **Property 1: HP siempre ∈ [0, maxHp] tras damage/heal**
    - **Validates: Requirements 11.1, 11.2**
    - Generar `maxHp ∈ [1, 1000]`, `rawCurrentHp ∈ [0, 1000]`, `amount ∈ [1, 500]`, `op ∈ {damage, heal}`
    - Calcular `currentHp = Math.min(rawCurrentHp, maxHp)` para garantizar estado inicial válido
    - Verificar que el resultado de `applyHp` cumple `result >= 0 && result <= maxHp`
    - _Requirements: 11.1, 11.2_

  - [ ]* 10.3 Escribir property test — Property 2: XP Non-Negative
    - **Property 2: XP siempre ≥ 0 tras cualquier operación válida**
    - **Validates: Requirements 11.3**
    - Generar `xp ∈ [0, 100000]`, `amount ∈ [0, 50000]`, `op ∈ {add, set}`
    - Verificar que `applyXp(xp, op, amount) >= 0` para todas las combinaciones válidas
    - _Requirements: 11.3_

  - [ ]* 10.4 Escribir property test — Property 3: Stats Bounds
    - **Property 3: Stats siempre ∈ [1, 30] tras updateStats**
    - **Validates: Requirements 11.5**
    - Generar 6 stats con valores `∈ [1, 30]`
    - Verificar que cada stat persistido satisface `1 <= stat <= 30`
    - Nota: class-validator rechaza valores fuera de rango antes de llegar al servicio; el test valida la lógica de persistencia
    - _Requirements: 11.5_

  - [ ]* 10.5 Escribir property test — Property 4: Level Bounds
    - **Property 4: Level siempre ∈ [1, 20] tras update**
    - **Validates: Requirements 11.4**
    - Generar `level ∈ [1, 20]`
    - Verificar que el nivel persistido satisface `1 <= level <= 20`
    - _Requirements: 11.4_

  - [ ]* 10.6 Escribir property test — Property 5: MaxHp Minimum
    - **Property 5: maxHp siempre ≥ 1 y currentHp ≤ maxHp tras set_max**
    - **Validates: Requirements 11.6**
    - Generar `amount ∈ [1, 10000]` y `currentHp ∈ [0, 10000]`
    - Verificar que tras `set_max`: `maxHp >= 1` y `currentHp <= maxHp`
    - _Requirements: 11.6_

  - [ ]* 10.7 Escribir property test — Property 6: Serialization Round-Trip
    - **Property 6: CharacterResponseDto → JSON → parse produce valores equivalentes**
    - **Validates: Requirements 11.8**
    - Generar objetos `CharacterResponseDto` con valores válidos en todos los campos
    - Serializar con `JSON.stringify` y deserializar con `JSON.parse`
    - Verificar igualdad en campos escalares (id, name, level, xp, currentHp, maxHp, stats, status, visibility)
    - Verificar que fechas pueden reconstruirse con `new Date(parsed.createdAt)`
    - _Requirements: 11.8_

- [ ] 11. Checkpoint final — Ejecutar toda la suite de tests
  - Ejecutar `npx jest --testPathPattern=characters --run` para validar unit tests y PBT
  - Asegurarse de que todos los tests pasan; pedir al usuario que resuelva dudas si alguno falla

---

## Notes

- Las tareas marcadas con `*` son opcionales y pueden saltarse para un MVP más rápido
- Cada tarea referencia los criterios de aceptación específicos del requirements.md para trazabilidad
- Los checkpoints (tareas 8 y 11) validan el progreso incremental antes de continuar
- Las transacciones en `updateHp`, `updateXp` y `updateStats` garantizan consistencia entre la persistencia del personaje y la creación de historial
- El filtro de visibilidad en `findAll` se aplica a nivel de query (`FindOptionsWhere[]`), no en memoria
- La corrección crítica: `CharactersModule` **no debe importar `CampaignsModule`**; basta con registrar `CampaignMember` en `forFeature`
- `responsibleUserId` en el historial siempre proviene de `req.user.id` (JWT), nunca del body del request

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "4.1", "4.2"] },
    { "id": 3, "tasks": ["5.1"] },
    { "id": 4, "tasks": ["5.2"] },
    { "id": 5, "tasks": ["5.3", "5.4", "5.5"] },
    { "id": 6, "tasks": ["5.6", "5.7", "5.8"] },
    { "id": 7, "tasks": ["5.9"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["9.1", "10.1"] },
    { "id": 11, "tasks": ["9.2", "9.3", "9.4", "9.5", "9.6", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7"] }
  ]
}
```
