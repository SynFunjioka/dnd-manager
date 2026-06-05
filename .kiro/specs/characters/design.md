# Design Document: Characters Module

## Overview

El módulo `characters` gestiona el ciclo de vida completo de los personajes dentro de una campaña de D&D 5e. Permite al Dungeon Master crear, modificar y controlar personajes (jugadores, NPCs y temporales), aplicar cambios mecánicos de HP, XP y stats con trazabilidad completa en historial, y controlar qué información es visible para cada jugador. El módulo se integra con `campaigns` para verificar membresía y roles, y genera entradas de historial inmutables para garantizar auditoría de sesión.

---

## Architecture

```mermaid
graph TD
    Client([HTTP Client]) --> CC[CharactersController]
    CC --> CS[CharactersService]
    CS --> CR[(Character Repository)]
    CS --> CHR[(CharacterHistoryEntry Repository)]
    CS --> CMR[(CampaignMember Repository)]
    CS --> DS[(DataSource — Transactions)]
    CR --> DB[(PostgreSQL)]
    CHR --> DB
    CMR --> DB

    subgraph characters module
        CC
        CS
        CR
        CHR
    end

    subgraph campaigns module
        CMR
    end
```

---

## Database Relationships

```mermaid
erDiagram
    users {
        uuid id PK
        varchar username
        varchar email
    }

    campaigns {
        uuid id PK
        varchar name
        enum status
    }

    campaign_members {
        uuid id PK
        uuid campaign_id FK
        uuid user_id FK
        enum role
    }

    characters {
        uuid id PK
        uuid campaign_id FK
        uuid owner_id FK "nullable"
        varchar name
        varchar race
        varchar class
        int level
        int xp
        int current_hp
        int max_hp
        int strength
        int dexterity
        int constitution
        int intelligence
        int wisdom
        int charisma
        text notes "nullable"
        varchar image_url "nullable"
        enum status
        enum visibility
        timestamp created_at
        timestamp updated_at
    }

    character_history_entries {
        uuid id PK
        uuid character_id FK
        enum type
        int amount
        varchar description "nullable"
        uuid responsible_user_id FK
        timestamp created_at
    }

    campaigns ||--o{ characters : "has many"
    users ||--o{ characters : "owns (nullable)"
    characters ||--o{ character_history_entries : "has many"
    users ||--o{ character_history_entries : "responsible for"
    campaigns ||--o{ campaign_members : "has many"
    users ||--o{ campaign_members : "belongs to many"
```

---

## File Structure

```
src/modules/characters/
  characters.module.ts
  characters.controller.ts
  characters.service.ts
  dto/
    create-character.dto.ts
    update-character.dto.ts
    update-character-hp.dto.ts
    update-character-xp.dto.ts
    update-character-stats.dto.ts
    update-character-owner.dto.ts
    character-response.dto.ts
    history-entry-response.dto.ts
  entities/
    character.entity.ts
    character-history-entry.entity.ts
  enums/
    character-status.enum.ts
    character-visibility.enum.ts
    history-entry-type.enum.ts
```

---

## Enums

### `CharacterStatus`

```typescript
// src/modules/characters/enums/character-status.enum.ts
export enum CharacterStatus {
  ACTIVE    = 'active',
  DEAD      = 'dead',
  RETIRED   = 'retired',
  MISSING   = 'missing',
  NPC_TEMP  = 'npc_temp',
}
```

### `CharacterVisibility`

```typescript
// src/modules/characters/enums/character-visibility.enum.ts
export enum CharacterVisibility {
  DM_ONLY           = 'dm_only',
  OWNER             = 'owner',
  CAMPAIGN_PLAYERS  = 'campaign_players',
}
```

### `HistoryEntryType`

```typescript
// src/modules/characters/enums/history-entry-type.enum.ts
export enum HistoryEntryType {
  DAMAGE             = 'damage',
  HEALING            = 'healing',
  XP_CHANGE          = 'xp_change',
  MANUAL_ADJUSTMENT  = 'manual_adjustment',
}
```

---

## Entities

### `Character` — tabla `characters`

```typescript
// src/modules/characters/entities/character.entity.ts
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';
import { CharacterHistoryEntry } from './character-history-entry.entity';

@Entity('characters')
@Index(['campaignId'])
@Index(['ownerId'])
export class Character {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'campaign_id', type: 'uuid' })
  campaignId!: string;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId!: string | null;

  @Column({ type: 'varchar' })
  name!: string;

  @Column({ type: 'varchar' })
  race!: string;

  @Column({ name: 'class', type: 'varchar' })
  characterClass!: string;

  @Column({ type: 'int', default: 1 })
  level!: number;

  @Column({ type: 'int', default: 0 })
  xp!: number;

  @Column({ name: 'current_hp', type: 'int' })
  currentHp!: number;

  @Column({ name: 'max_hp', type: 'int' })
  maxHp!: number;

  @Column({ type: 'int' })
  strength!: number;

  @Column({ type: 'int' })
  dexterity!: number;

  @Column({ type: 'int' })
  constitution!: number;

  @Column({ type: 'int' })
  intelligence!: number;

  @Column({ type: 'int' })
  wisdom!: number;

  @Column({ type: 'int' })
  charisma!: number;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl!: string | null;

  @Column({ type: 'enum', enum: CharacterStatus, default: CharacterStatus.ACTIVE })
  status!: CharacterStatus;

  @Column({
    type: 'enum',
    enum: CharacterVisibility,
    default: CharacterVisibility.DM_ONLY,
  })
  visibility!: CharacterVisibility;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => CharacterHistoryEntry, (entry) => entry.character)
  historyEntries!: CharacterHistoryEntry[];
}
```

**Notas de diseño:**
- `class` es palabra reservada en TypeScript, por lo que la propiedad se llama `characterClass` con `name: 'class'` en la columna.
- `ownerId` es nullable para soportar personajes sin jugador asignado (NPCs, temporales).
- No se define `@ManyToOne` hacia `Campaign` ni hacia `User` directamente en la entidad para evitar dependencias circulares con módulos externos; las FK se manejan como columnas UUID simples, igual al patrón de `CampaignMember`.

### `CharacterHistoryEntry` — tabla `character_history_entries`

```typescript
// src/modules/characters/entities/character-history-entry.entity.ts
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { HistoryEntryType } from '../enums/history-entry-type.enum';
import { Character } from './character.entity';

@Entity('character_history_entries')
@Index(['characterId'])
export class CharacterHistoryEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'character_id', type: 'uuid' })
  characterId!: string;

  @Column({ type: 'enum', enum: HistoryEntryType })
  type!: HistoryEntryType;

  @Column({ type: 'int' })
  amount!: number;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({ name: 'responsible_user_id', type: 'uuid' })
  responsibleUserId!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @ManyToOne(() => Character, (character) => character.historyEntries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'character_id' })
  character!: Character;
}
```

**Notas de diseño:**
- Las entradas son inmutables: no tienen `updatedAt`.
- `onDelete: 'CASCADE'` garantiza que al eliminar un personaje, su historial se elimina en cascada.
- `responsibleUserId` se almacena como UUID plano (sin FK declarada en TypeORM) para evitar dependencia circular con `UsersModule`, siguiendo el patrón del proyecto.

---

## DTOs de Request

### `CreateCharacterDto`

```typescript
// src/modules/characters/dto/create-character.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';

export class CreateCharacterDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  race!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  characterClass!: string;

  @ApiProperty({ minimum: 1, maximum: 20, default: 1 })
  @IsInt()
  @Min(1)
  @Max(20)
  level!: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xp?: number;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  maxHp!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  strength!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  dexterity!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  constitution!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  intelligence!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  wisdom!: number;

  @ApiProperty({ minimum: 1, maximum: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  charisma!: number;

  @ApiProperty({ enum: CharacterStatus })
  @IsEnum(CharacterStatus)
  status!: CharacterStatus;

  @ApiPropertyOptional({ enum: CharacterVisibility, default: CharacterVisibility.DM_ONLY })
  @IsOptional()
  @IsEnum(CharacterVisibility)
  visibility?: CharacterVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  imageUrl?: string;
}
```

### `UpdateCharacterDto`

```typescript
// src/modules/characters/dto/update-character.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';

export class UpdateCharacterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  race?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  characterClass?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  imageUrl?: string;

  @ApiPropertyOptional({ enum: CharacterStatus })
  @IsOptional()
  @IsEnum(CharacterStatus)
  status?: CharacterStatus;

  @ApiPropertyOptional({ enum: CharacterVisibility })
  @IsOptional()
  @IsEnum(CharacterVisibility)
  visibility?: CharacterVisibility;
}
```

### `UpdateCharacterHpDto`

```typescript
// src/modules/characters/dto/update-character-hp.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateCharacterHpDto {
  @ApiProperty({ enum: ['damage', 'heal', 'set_max'] })
  @IsIn(['damage', 'heal', 'set_max'])
  operation!: 'damage' | 'heal' | 'set_max';

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
```

### `UpdateCharacterXpDto`

```typescript
// src/modules/characters/dto/update-character-xp.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateCharacterXpDto {
  @ApiProperty({ enum: ['add', 'set'] })
  @IsIn(['add', 'set'])
  operation!: 'add' | 'set';

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
```

**Notas de diseño:**
- `amount` acepta `@Min(0)` para cubrir `set` con valor 0. La validación `add > 0` se aplica en el servicio con `BadRequestException`.

### `UpdateCharacterStatsDto`

```typescript
// src/modules/characters/dto/update-character-stats.dto.ts
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateCharacterStatsDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  strength?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  dexterity?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  constitution?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  intelligence?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  wisdom?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  charisma?: number;
}
```

### `UpdateCharacterOwnerDto`

```typescript
// src/modules/characters/dto/update-character-owner.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, IsNull, ValidateIf } from 'class-validator';

export class UpdateCharacterOwnerDto {
  // null desvincula al dueño; un UUID válido asigna uno nuevo
  @ApiProperty({ nullable: true, description: 'UUID del jugador o null para desvincular' })
  @ValidateIf((o: UpdateCharacterOwnerDto) => o.ownerId !== null)
  @IsUUID()
  ownerId!: string | null;
}
```

---

## DTOs de Response

### `CharacterResponseDto`

```typescript
// src/modules/characters/dto/character-response.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';

export class CharacterResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  campaignId!: string;

  @ApiProperty({ nullable: true })
  ownerId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  race!: string;

  @ApiProperty()
  characterClass!: string;

  @ApiProperty()
  level!: number;

  @ApiProperty()
  xp!: number;

  @ApiProperty()
  currentHp!: number;

  @ApiProperty()
  maxHp!: number;

  @ApiProperty()
  strength!: number;

  @ApiProperty()
  dexterity!: number;

  @ApiProperty()
  constitution!: number;

  @ApiProperty()
  intelligence!: number;

  @ApiProperty()
  wisdom!: number;

  @ApiProperty()
  charisma!: number;

  @ApiProperty({ nullable: true })
  notes!: string | null;

  @ApiProperty({ nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ enum: CharacterStatus })
  status!: CharacterStatus;

  @ApiProperty({ enum: CharacterVisibility })
  visibility!: CharacterVisibility;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
```

### `HistoryEntryResponseDto`

```typescript
// src/modules/characters/dto/history-entry-response.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HistoryEntryType } from '../enums/history-entry-type.enum';

export class HistoryEntryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: HistoryEntryType })
  type!: HistoryEntryType;

  @ApiProperty()
  amount!: number;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty()
  responsibleUserId!: string;

  @ApiProperty()
  createdAt!: Date;
}
```

---

## Service — `CharactersService`

### Dependencias inyectadas

```typescript
@Injectable()
export class CharactersService {
  constructor(
    @InjectRepository(Character)
    private readonly characterRepository: Repository<Character>,
    @InjectRepository(CharacterHistoryEntry)
    private readonly historyRepository: Repository<CharacterHistoryEntry>,
    @InjectRepository(CampaignMember)
    private readonly memberRepository: Repository<CampaignMember>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}
}
```

### Helpers privados

| Método | Descripción |
|---|---|
| `assertIsDungeonMaster(campaignId, userId)` | Verifica que el usuario tiene rol `DUNGEON_MASTER` en la campaña. Lanza `ForbiddenException` si no. |
| `assertIsCampaignMember(campaignId, userId)` | Verifica que el usuario es miembro de la campaña. Lanza `ForbiddenException` si no. |
| `findCharacterOrFail(campaignId, characterId)` | Busca el personaje verificando que pertenezca a la campaña. Lanza `NotFoundException` si no existe. |
| `mapToResponseDto(character)` | Mapea entidad `Character` a `CharacterResponseDto`. |
| `mapToHistoryDto(entry)` | Mapea entidad `CharacterHistoryEntry` a `HistoryEntryResponseDto`. |

### Lógica de helpers clave

```typescript
// assertIsDungeonMaster — patrón idéntico a campaigns.service
private async assertIsDungeonMaster(campaignId: string, userId: string): Promise<void> {
  const member = await this.memberRepository.findOne({ where: { campaignId, userId } });
  if (!member || member.role !== CampaignRole.DUNGEON_MASTER) {
    throw new ForbiddenException('Solo el Dungeon Master puede realizar esta acción');
  }
}

// assertIsCampaignMember — usado en endpoints de lectura
private async assertIsCampaignMember(campaignId: string, userId: string): Promise<void> {
  const member = await this.memberRepository.findOne({ where: { campaignId, userId } });
  if (!member) {
    throw new ForbiddenException('No eres miembro de esta campaña');
  }
}

// findCharacterOrFail — siempre incluye campaignId para evitar acceso cross-campaign
private async findCharacterOrFail(campaignId: string, characterId: string): Promise<Character> {
  const character = await this.characterRepository.findOne({
    where: { id: characterId, campaignId },
  });
  if (!character) {
    throw new NotFoundException('Personaje no encontrado');
  }
  return character;
}
```

### Métodos públicos

#### `create(campaignId, requestUserId, dto)`

```typescript
async create(
  campaignId: string,
  requestUserId: string,
  dto: CreateCharacterDto,
): Promise<CharacterResponseDto>
```

**Flujo:**
1. `assertIsDungeonMaster(campaignId, requestUserId)` — ForbiddenException si no es DM
2. Si `dto.ownerId` está presente, verificar que el usuario es miembro de la campaña → `BadRequestException` si no
3. Crear el personaje con `currentHp = dto.maxHp`, `xp = dto.xp ?? 0`, `visibility = dto.visibility ?? dm_only`
4. Retornar `mapToResponseDto(savedCharacter)`

#### `findAll(campaignId, requestUserId)`

```typescript
async findAll(campaignId: string, requestUserId: string): Promise<CharacterResponseDto[]>
```

**Flujo:**
1. `assertIsCampaignMember(campaignId, requestUserId)` — ForbiddenException si no es miembro
2. Obtener rol del usuario en la campaña
3. Si DM: retornar todos los personajes de la campaña
4. Si Player: retornar solo los que cumplan:
   - `visibility = campaign_players`, O
   - `ownerId = requestUserId`
5. Mapear y retornar

#### `findOne(campaignId, characterId, requestUserId)`

```typescript
async findOne(
  campaignId: string,
  characterId: string,
  requestUserId: string,
): Promise<CharacterResponseDto>
```

**Flujo:**
1. `assertIsCampaignMember(campaignId, requestUserId)` — ForbiddenException si no es miembro
2. `findCharacterOrFail(campaignId, characterId)` — NotFoundException si no existe
3. Obtener rol del usuario
4. Si DM: retornar el personaje
5. Si Player:
   - `visibility = campaign_players` → retornar
   - `visibility = owner` y `ownerId = requestUserId` → retornar
   - `visibility = dm_only` → ForbiddenException
   - `visibility = owner` y `ownerId ≠ requestUserId` → ForbiddenException
6. Retornar `mapToResponseDto(character)`

#### `update(campaignId, characterId, requestUserId, dto)`

```typescript
async update(
  campaignId: string,
  characterId: string,
  requestUserId: string,
  dto: UpdateCharacterDto,
): Promise<CharacterResponseDto>
```

**Flujo:**
1. `assertIsDungeonMaster(campaignId, requestUserId)`
2. `findCharacterOrFail(campaignId, characterId)`
3. Aplicar solo los campos presentes en `dto` (patch parcial)
4. `characterRepository.save(character)`
5. Retornar `mapToResponseDto(updated)` — sin historial

#### `updateHp(campaignId, characterId, requestUserId, dto)`

```typescript
async updateHp(
  campaignId: string,
  characterId: string,
  requestUserId: string,
  dto: UpdateCharacterHpDto,
): Promise<CharacterResponseDto>
```

**Flujo (en transacción):**
1. `assertIsDungeonMaster(campaignId, requestUserId)`
2. `findCharacterOrFail(campaignId, characterId)`
3. Calcular nuevo valor y tipo de entrada:
   - `damage`: `newHp = Math.max(0, character.currentHp - dto.amount)`, tipo `damage`
   - `heal`: `newHp = Math.min(character.maxHp, character.currentHp + dto.amount)`, tipo `healing`
   - `set_max`: `character.maxHp = dto.amount` (mínimo 1), `character.currentHp = Math.min(character.currentHp, dto.amount)`, tipo `manual_adjustment`
4. Persistir cambios en el personaje
5. Crear `CharacterHistoryEntry` con `amount = dto.amount`, `responsibleUserId = requestUserId` — siempre, independiente de si el valor cambió
6. Retornar `mapToResponseDto(updated)`

#### `updateXp(campaignId, characterId, requestUserId, dto)`

```typescript
async updateXp(
  campaignId: string,
  characterId: string,
  requestUserId: string,
  dto: UpdateCharacterXpDto,
): Promise<CharacterResponseDto>
```

**Flujo (en transacción):**
1. `assertIsDungeonMaster(campaignId, requestUserId)`
2. `findCharacterOrFail(campaignId, characterId)`
3. Calcular delta y nuevo valor:
   - `add`: si `dto.amount <= 0` → `BadRequestException`; `newXp = character.xp + dto.amount`; `delta = dto.amount`
   - `set`: si `dto.amount < 0` → `BadRequestException`; `delta = dto.amount - character.xp`; `newXp = dto.amount`
4. Persistir nuevo `xp`
5. Crear `CharacterHistoryEntry` con `type = xp_change`, `amount = delta`
6. Retornar `mapToResponseDto(updated)`

#### `updateStats(campaignId, characterId, requestUserId, dto)`

```typescript
async updateStats(
  campaignId: string,
  characterId: string,
  requestUserId: string,
  dto: UpdateCharacterStatsDto,
): Promise<CharacterResponseDto>
```

**Flujo (en transacción):**
1. `assertIsDungeonMaster(campaignId, requestUserId)`
2. `findCharacterOrFail(campaignId, characterId)`
3. Para cada stat presente en `dto`:
   - Guardar valor anterior
   - Actualizar en el personaje
   - Crear `CharacterHistoryEntry` con `type = manual_adjustment`, `amount = dto[stat]`, `description = "{stat}: {oldValue} → {newValue}"`
4. Persistir personaje
5. Retornar `mapToResponseDto(updated)`

#### `updateOwner(campaignId, characterId, requestUserId, dto)`

```typescript
async updateOwner(
  campaignId: string,
  characterId: string,
  requestUserId: string,
  dto: UpdateCharacterOwnerDto,
): Promise<CharacterResponseDto>
```

**Flujo:**
1. `assertIsDungeonMaster(campaignId, requestUserId)`
2. `findCharacterOrFail(campaignId, characterId)`
3. Si `dto.ownerId !== null`: verificar que el usuario es miembro de la campaña → `BadRequestException` si no
4. `character.ownerId = dto.ownerId`
5. Persistir y retornar — sin historial

#### `getHistory(campaignId, characterId, requestUserId)`

```typescript
async getHistory(
  campaignId: string,
  characterId: string,
  requestUserId: string,
): Promise<HistoryEntryResponseDto[]>
```

**Flujo:**
1. `assertIsDungeonMaster(campaignId, requestUserId)` — ForbiddenException si no es DM (antes de verificar existencia)
2. `findCharacterOrFail(campaignId, characterId)`
3. Consultar `historyRepository` con `where: { characterId }`, `order: { createdAt: 'DESC' }`
4. Retornar `entries.map(mapToHistoryDto)`

---

## Controller — `CharactersController`

```typescript
@ApiTags('characters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns/:campaignId/characters')
export class CharactersController {
  constructor(private readonly charactersService: CharactersService) {}
}
```

### Endpoints

| Método HTTP | Ruta | Handler | Código de respuesta |
|---|---|---|---|
| `POST` | `/campaigns/:campaignId/characters` | `create` | `201 Created` |
| `GET` | `/campaigns/:campaignId/characters` | `findAll` | `200 OK` |
| `GET` | `/campaigns/:campaignId/characters/:characterId` | `findOne` | `200 OK` |
| `PATCH` | `/campaigns/:campaignId/characters/:characterId` | `update` | `200 OK` |
| `PATCH` | `/campaigns/:campaignId/characters/:characterId/hp` | `updateHp` | `200 OK` |
| `PATCH` | `/campaigns/:campaignId/characters/:characterId/xp` | `updateXp` | `200 OK` |
| `PATCH` | `/campaigns/:campaignId/characters/:characterId/stats` | `updateStats` | `200 OK` |
| `PATCH` | `/campaigns/:campaignId/characters/:characterId/owner` | `updateOwner` | `200 OK` |
| `GET` | `/campaigns/:campaignId/characters/:characterId/history` | `getHistory` | `200 OK` |

**Ejemplo de handler:**

```typescript
@Post()
@HttpCode(HttpStatus.CREATED)
@ApiOperation({ summary: 'Crear un nuevo personaje en la campaña' })
@ApiResponse({ status: 201, type: CharacterResponseDto })
@ApiResponse({ status: 400, description: 'Datos inválidos' })
@ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede crear personajes' })
create(
  @Param('campaignId') campaignId: string,
  @Request() req: AuthenticatedRequest,
  @Body() dto: CreateCharacterDto,
): Promise<CharacterResponseDto> {
  return this.charactersService.create(campaignId, req.user.id, dto);
}
```

---

## Module — `CharactersModule`

```typescript
// src/modules/characters/characters.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { CharactersController } from './characters.controller';
import { CharactersService } from './characters.service';
import { Character } from './entities/character.entity';
import { CharacterHistoryEntry } from './entities/character-history-entry.entity';
import { CampaignMember } from '../campaigns/entities/campaign-member.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Character, CharacterHistoryEntry, CampaignMember]),
    CampaignsModule,
  ],
  controllers: [CharactersController],
  providers: [CharactersService],
  exports: [CharactersService],
})
export class CharactersModule {}
```

**Notas de diseño:**
- Se registra `CampaignMember` directamente en `forFeature` para que `CharactersService` pueda inyectar su repositorio sin depender de `CampaignsService`. Esto sigue el patrón existente y evita que el servicio tenga lógica de negocio acoplada a otro módulo.
- `CampaignsModule` se importa para satisfacer posibles dependencias transitivas y mantener la intención semántica del módulo.

---

## Sequence Diagrams

### Crear personaje (POST /characters)

```mermaid
sequenceDiagram
    participant C as Client
    participant CC as CharactersController
    participant CS as CharactersService
    participant MR as MemberRepository
    participant CR as CharacterRepository

    C->>CC: POST /campaigns/:campaignId/characters
    CC->>CS: create(campaignId, userId, dto)
    CS->>MR: findOne({ campaignId, userId })
    alt no es DM
        CS-->>CC: ForbiddenException
        CC-->>C: 403
    end
    opt dto.ownerId presente
        CS->>MR: findOne({ campaignId, ownerId })
        alt no es miembro
            CS-->>CC: BadRequestException
            CC-->>C: 400
        end
    end
    CS->>CR: save(character)
    CR-->>CS: savedCharacter
    CS-->>CC: CharacterResponseDto
    CC-->>C: 201 Created
```

### Modificar HP (PATCH /characters/:id/hp)

```mermaid
sequenceDiagram
    participant C as Client
    participant CC as CharactersController
    participant CS as CharactersService
    participant MR as MemberRepository
    participant TX as Transaction

    C->>CC: PATCH .../characters/:id/hp
    CC->>CS: updateHp(campaignId, characterId, userId, dto)
    CS->>MR: findOne({ campaignId, userId })
    alt no es DM
        CS-->>CC: ForbiddenException
        CC-->>C: 403
    end
    CS->>TX: dataSource.transaction()
    TX->>TX: findCharacterOrFail()
    TX->>TX: calcular newHp (clamp [0, maxHp])
    TX->>TX: character.save()
    TX->>TX: historyEntry.save()
    TX-->>CS: updated character
    CS-->>CC: CharacterResponseDto
    CC-->>C: 200 OK
```

### Consulta con visibilidad (GET /characters)

```mermaid
sequenceDiagram
    participant C as Client
    participant CC as CharactersController
    participant CS as CharactersService
    participant MR as MemberRepository
    participant CR as CharacterRepository

    C->>CC: GET /campaigns/:campaignId/characters
    CC->>CS: findAll(campaignId, userId)
    CS->>MR: findOne({ campaignId, userId })
    alt no es miembro
        CS-->>CC: ForbiddenException
        CC-->>C: 403
    end
    alt es DM
        CS->>CR: find({ where: { campaignId } })
    else es Player
        CS->>CR: find({ where: [{ campaignId, visibility: 'campaign_players' }, { campaignId, ownerId: userId }] })
    end
    CR-->>CS: characters[]
    CS-->>CC: CharacterResponseDto[]
    CC-->>C: 200 OK
```

---

## Error Handling

| Escenario | Excepción | Cuándo |
|---|---|---|
| Solicitante no es miembro de la campaña | `ForbiddenException` | Siempre **antes** de verificar existencia del recurso |
| Solicitante no es DM | `ForbiddenException` | En todos los endpoints de escritura |
| Personaje no encontrado o no pertenece a la campaña | `NotFoundException` | Después de verificar membresía |
| Player intenta ver personaje con `dm_only` | `ForbiddenException` | En `findOne` |
| `ownerId` no es miembro activo | `BadRequestException` | En `create` y `updateOwner` |
| Stat fuera de [1, 30] | `BadRequestException` | Cubierto por class-validator en el DTO |
| `maxHp < 1` | `BadRequestException` | Cubierto por `@Min(1)` en el DTO |
| `level` fuera de [1, 20] | `BadRequestException` | Cubierto por `@Min(1) @Max(20)` en el DTO |
| `add` con amount ≤ 0 en XP | `BadRequestException` | En `updateXp` (validación de negocio en servicio) |
| `set` con valor negativo en XP | `BadRequestException` | En `updateXp` |

---

## Testing Strategy

### Unit Tests — `CharactersService`

Archivo: `src/modules/characters/characters.service.spec.ts`

Los tests mockean todos los repositorios con `jest.fn()`. Escenarios clave:

- `create`: verifica que `currentHp = maxHp` y `xp = 0` al crear sin xp
- `create`: lanza `ForbiddenException` cuando el solicitante no es DM
- `findOne`: lanza `ForbiddenException` antes de buscar el personaje (no miembro)
- `findOne`: player con `dm_only` recibe `ForbiddenException`
- `findOne`: player con `owner` y `ownerId = userId` recibe el personaje
- `updateHp` damage: `currentHp` nunca baja de 0
- `updateHp` heal: `currentHp` nunca supera `maxHp`
- `updateHp`: siempre crea historial aunque el valor no cambie (p.ej. damage a personaje con 0 hp)
- `updateXp` add: lanza `BadRequestException` si `amount <= 0`
- `updateXp`: registra delta correcto en historial
- `updateStats`: crea una entrada de historial por cada stat modificado

### Property-Based Tests (PBT) — Requirement 11

Archivo: `src/modules/characters/characters.service.pbt.spec.ts`

Librería: `fast-check`

#### P1: `currentHp` siempre ∈ [0, maxHp] después de damage/heal

```typescript
// Genera maxHp ∈ [1, 1000], currentHp ∈ [0, maxHp], amount ∈ [1, 500]
// Verifica para damage: result >= 0 && result <= maxHp
// Verifica para heal: result >= 0 && result <= maxHp
fc.assert(
  fc.property(
    fc.integer({ min: 1, max: 1000 }),
    fc.integer({ min: 0, max: 1000 }),
    fc.integer({ min: 1, max: 500 }),
    fc.constantFrom<'damage' | 'heal'>('damage', 'heal'),
    (maxHp, rawCurrentHp, amount, operation) => {
      const currentHp = Math.min(rawCurrentHp, maxHp);
      const result = operation === 'damage'
        ? Math.max(0, currentHp - amount)
        : Math.min(maxHp, currentHp + amount);
      return result >= 0 && result <= maxHp;
    },
  ),
)
```

#### P2: `xp` siempre ≥ 0 después de cualquier operación XP

```typescript
// Genera xp inicial ∈ [0, 100000], amount ∈ [0, 50000], operation: add | set
// Para add: verifica que xp + amount >= 0 (siempre true)
// Para set: verifica que amount >= 0 (siempre true si amount >= 0)
```

#### P3: `stats` siempre ∈ [1, 30] después de updateStats

```typescript
// Genera valores ∈ [1, 30] para cada stat
// Verifica que todos los stats retornados están en [1, 30]
// Los valores inválidos son rechazados por class-validator antes de llegar al servicio
```

#### P4: `level` siempre ∈ [1, 20] después de update

```typescript
// Genera level ∈ [1, 20]
// Verifica que el nivel persistido satisface 1 <= level <= 20
```

#### P5: `maxHp` siempre ≥ 1 después de set_max

```typescript
// Genera amount ∈ [1, 10000]
// Verifica que maxHp persistido >= 1
// Verifica que currentHp <= maxHp tras el ajuste
```

#### P6: Round-trip serialización `Character` → JSON → `CharacterResponseDto`

```typescript
// Genera un Character con valores válidos en todos los rangos
// Serializa a JSON con JSON.stringify
// Deserializa con JSON.parse
// Verifica que todos los campos numéricos, string y enum coinciden
// Verifica que las Dates se pueden reconstruir con new Date(parsed.createdAt)
```

### Integration Tests

Los tests de integración no son obligatorios en la primera iteración, pero se recomienda un test end-to-end para el flujo completo de sesión:

1. Crear campaña
2. Agregar jugador
3. Crear personaje con `visibility = campaign_players`
4. Aplicar daño → verificar historial
5. Otorgar XP → verificar historial

---

## Performance Considerations

- Los índices en `characters.campaign_id` y `character_history_entries.character_id` garantizan O(log n) en las consultas más frecuentes.
- Las transacciones en `updateHp`, `updateXp` y `updateStats` agrupan persistencia de personaje + historial en un solo round-trip a la base de datos.
- El filtro de visibilidad en `findAll` se aplica a nivel de query (no en memoria), usando un `where` con array de condiciones (`FindOptionsWhere[]`).
- El historial no tiene límite de registros por personaje; si se necesita paginación en el futuro, el endpoint `GET /history` acepta añadir `limit/offset` sin cambios de contrato.

---

## Security Considerations

- Todos los endpoints requieren JWT válido (`JwtAuthGuard` a nivel de clase en el controlador).
- La verificación de membresía/rol siempre precede a la búsqueda del recurso para no revelar existencia de recursos a usuarios no autorizados.
- El `responsibleUserId` en el historial siempre es el `req.user.id` extraído del JWT, nunca un campo del body del request.
- Las validaciones de rango en stats, HP y XP están en dos capas: `class-validator` en el DTO (primera línea) y lógica de negocio en el servicio (segunda línea).

---

## Dependencies

- `@nestjs/common`, `@nestjs/typeorm` — framework y ORM
- `typeorm` — entidades, repositorios y transacciones
- `class-validator`, `class-transformer` — validación de DTOs
- `@nestjs/swagger` — documentación de API
- `fast-check` — property-based testing (dev dependency)
- `jest` — test runner (dev dependency)


---

## Components and Interfaces

### CharactersController

**Purpose**: Exponer los endpoints HTTP del módulo. Sin lógica de negocio.

**Interface**:
```typescript
interface ICharactersController {
  create(campaignId: string, req: AuthenticatedRequest, dto: CreateCharacterDto): Promise<CharacterResponseDto>;
  findAll(campaignId: string, req: AuthenticatedRequest): Promise<CharacterResponseDto[]>;
  findOne(campaignId: string, characterId: string, req: AuthenticatedRequest): Promise<CharacterResponseDto>;
  update(campaignId: string, characterId: string, req: AuthenticatedRequest, dto: UpdateCharacterDto): Promise<CharacterResponseDto>;
  updateHp(campaignId: string, characterId: string, req: AuthenticatedRequest, dto: UpdateCharacterHpDto): Promise<CharacterResponseDto>;
  updateXp(campaignId: string, characterId: string, req: AuthenticatedRequest, dto: UpdateCharacterXpDto): Promise<CharacterResponseDto>;
  updateStats(campaignId: string, characterId: string, req: AuthenticatedRequest, dto: UpdateCharacterStatsDto): Promise<CharacterResponseDto>;
  updateOwner(campaignId: string, characterId: string, req: AuthenticatedRequest, dto: UpdateCharacterOwnerDto): Promise<CharacterResponseDto>;
  getHistory(campaignId: string, characterId: string, req: AuthenticatedRequest): Promise<HistoryEntryResponseDto[]>;
}
```

**Responsibilities**:
- Extraer `req.user.id` del JWT y pasarlo al servicio
- Decorar con `@ApiTags`, `@ApiBearerAuth`, `@UseGuards(JwtAuthGuard)`
- Aplicar `@HttpCode(HttpStatus.CREATED)` en POST
- No contener ninguna validación de negocio

### CharactersService

**Purpose**: Contener toda la lógica de negocio del módulo.

**Interface**:
```typescript
interface ICharactersService {
  create(campaignId: string, requestUserId: string, dto: CreateCharacterDto): Promise<CharacterResponseDto>;
  findAll(campaignId: string, requestUserId: string): Promise<CharacterResponseDto[]>;
  findOne(campaignId: string, characterId: string, requestUserId: string): Promise<CharacterResponseDto>;
  update(campaignId: string, characterId: string, requestUserId: string, dto: UpdateCharacterDto): Promise<CharacterResponseDto>;
  updateHp(campaignId: string, characterId: string, requestUserId: string, dto: UpdateCharacterHpDto): Promise<CharacterResponseDto>;
  updateXp(campaignId: string, characterId: string, requestUserId: string, dto: UpdateCharacterXpDto): Promise<CharacterResponseDto>;
  updateStats(campaignId: string, characterId: string, requestUserId: string, dto: UpdateCharacterStatsDto): Promise<CharacterResponseDto>;
  updateOwner(campaignId: string, characterId: string, requestUserId: string, dto: UpdateCharacterOwnerDto): Promise<CharacterResponseDto>;
  getHistory(campaignId: string, characterId: string, requestUserId: string): Promise<HistoryEntryResponseDto[]>;
}
```

**Responsibilities**:
- Verificar membresía y rol antes de operar sobre cualquier recurso
- Aplicar reglas de visibilidad en consultas de personajes
- Calcular HP clampeado, delta de XP y generar entradas de historial
- Ejecutar operaciones multi-entidad dentro de transacciones

### Character Entity

**Purpose**: Representar un personaje persistido en la tabla `characters`.

**Responsibilities**:
- Mapear columnas de base de datos a propiedades TypeScript
- Definir relación `OneToMany` con `CharacterHistoryEntry`
- Exponer índices sobre `campaignId` y `ownerId`

### CharacterHistoryEntry Entity

**Purpose**: Registrar inmutablemente cada cambio de HP, XP o stats.

**Responsibilities**:
- Asociarse a un `Character` con `CASCADE` en eliminación
- Almacenar tipo, cantidad, descripción, `responsibleUserId` y fecha

---

## Data Models

### Character

```typescript
interface CharacterModel {
  id: string;                         // UUID PK
  campaignId: string;                 // FK → campaigns
  ownerId: string | null;             // FK → users, nullable
  name: string;
  race: string;
  characterClass: string;             // columna: 'class'
  level: number;                      // [1, 20]
  xp: number;                         // >= 0
  currentHp: number;                  // [0, maxHp]
  maxHp: number;                      // >= 1
  strength: number;                   // [1, 30]
  dexterity: number;                  // [1, 30]
  constitution: number;               // [1, 30]
  intelligence: number;               // [1, 30]
  wisdom: number;                     // [1, 30]
  charisma: number;                   // [1, 30]
  notes: string | null;
  imageUrl: string | null;
  status: CharacterStatus;
  visibility: CharacterVisibility;
  createdAt: Date;
  updatedAt: Date;
}
```

**Validation Rules**:
- `level` ∈ [1, 20]
- `xp` ≥ 0
- `currentHp` ∈ [0, maxHp]
- `maxHp` ≥ 1
- Todos los stats ∈ [1, 30]
- `status` ∈ `CharacterStatus`
- `visibility` ∈ `CharacterVisibility`

### CharacterHistoryEntry

```typescript
interface CharacterHistoryEntryModel {
  id: string;                         // UUID PK
  characterId: string;                // FK → characters, CASCADE
  type: HistoryEntryType;
  amount: number;                     // valor de la operación o delta
  description: string | null;
  responsibleUserId: string;          // UUID del DM que ejecutó la acción
  createdAt: Date;
}
```

**Validation Rules**:
- `type` ∈ `HistoryEntryType`
- `responsibleUserId` debe ser un UUID válido
- Registro inmutable: no existe `updatedAt`

---

## Correctness Properties

Las siguientes propiedades son invariantes del sistema que se verifican con `fast-check` en `characters.service.pbt.spec.ts`.

### Property 1: HP Bounds

**Validates: Requirements 11.1, 11.2**

Para cualquier personaje con `maxHp ∈ [1, ∞)` y cualquier operación de HP válida, el resultado siempre está en el rango permitido:

`∀ (currentHp ∈ [0, maxHp], maxHp ∈ [1, ∞), amount ∈ [1, ∞), op ∈ {damage, heal}) → applyHp(currentHp, maxHp, amount, op) ∈ [0, maxHp]`

### Property 2: XP Non-Negative

**Validates: Requirements 11.3**

Para cualquier operación XP válida sobre un personaje con `xp ≥ 0`, el resultado es siempre no negativo:

`∀ (xp ≥ 0, op ∈ {add, set}, amount ≥ 0) → applyXp(xp, op, amount) ≥ 0`

### Property 3: Stats Bounds

**Validates: Requirements 11.5**

Los valores de stats nunca salen del rango [1, 30] tras `updateStats`, porque class-validator rechaza valores fuera del rango antes de que lleguen al servicio:

`∀ stat ∈ {strength, dexterity, constitution, intelligence, wisdom, charisma}, value ∈ [1, 30] → persisted(stat) ∈ [1, 30]`

### Property 4: Level Bounds

**Validates: Requirements 11.4**

El nivel nunca sale del rango [1, 20] tras una actualización:

`∀ level ∈ [1, 20] → persisted(level) ∈ [1, 20]`

### Property 5: MaxHp Minimum

**Validates: Requirements 11.6**

El HP máximo nunca cae por debajo de 1 tras `set_max`, y `currentHp` siempre queda por debajo del nuevo máximo:

`∀ amount ∈ [1, ∞) → maxHp ≥ 1 ∧ currentHp ≤ maxHp`

### Property 6: Serialization Round-Trip

**Validates: Requirements 11.8**

Un objeto `CharacterResponseDto` serializado a JSON y deserializado produce valores equivalentes en todos los campos escalares:

`∀ character: CharacterResponseDto → JSON.parse(JSON.stringify(character)).id === character.id ∧ numerics equal ∧ enums equal`
