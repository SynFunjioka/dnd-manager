import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { CampaignRole } from '../campaigns/enums/campaign-role.enum';
import { CampaignMember } from '../campaigns/entities/campaign-member.entity';
import { CharacterResponseDto } from './dto/character-response.dto';
import { CreateCharacterDto } from './dto/create-character.dto';
import { HistoryEntryResponseDto } from './dto/history-entry-response.dto';
import { UpdateCharacterDto } from './dto/update-character.dto';
import { UpdateCharacterHpDto } from './dto/update-character-hp.dto';
import { UpdateCharacterOwnerDto } from './dto/update-character-owner.dto';
import { UpdateCharacterStatsDto } from './dto/update-character-stats.dto';
import { UpdateCharacterXpDto } from './dto/update-character-xp.dto';
import { Character } from './entities/character.entity';
import { CharacterHistoryEntry } from './entities/character-history-entry.entity';
import { CharacterVisibility } from './enums/character-visibility.enum';
import { HistoryEntryType } from './enums/history-entry-type.enum';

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

  // ── Public methods ───────────────────────────────────────────────────────────

  async create(
    campaignId: string,
    requestUserId: string,
    dto: CreateCharacterDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    if (dto.ownerId !== undefined && dto.ownerId !== null) {
      const ownerMember = await this.memberRepository.findOne({
        where: { campaignId, userId: dto.ownerId },
      });
      if (!ownerMember) {
        throw new BadRequestException(
          'El propietario indicado no es miembro de esta campaña',
        );
      }
    }

    const character = this.characterRepository.create({
      campaignId,
      ownerId: dto.ownerId ?? null,
      name: dto.name,
      race: dto.race,
      characterClass: dto.characterClass,
      level: dto.level,
      xp: dto.xp ?? 0,
      maxHp: dto.maxHp,
      currentHp: dto.maxHp,
      strength: dto.strength,
      dexterity: dto.dexterity,
      constitution: dto.constitution,
      intelligence: dto.intelligence,
      wisdom: dto.wisdom,
      charisma: dto.charisma,
      status: dto.status,
      visibility: dto.visibility ?? CharacterVisibility.DM_ONLY,
      notes: dto.notes ?? null,
      imageUrl: dto.imageUrl ?? null,
    });

    const saved = await this.characterRepository.save(character);
    return this.mapToResponseDto(saved);
  }

  async findAll(
    campaignId: string,
    requestUserId: string,
  ): Promise<CharacterResponseDto[]> {
    const member = await this.assertIsCampaignMember(campaignId, requestUserId);

    let characters: Character[];

    if (member.role === CampaignRole.DUNGEON_MASTER) {
      characters = await this.characterRepository.find({
        where: { campaignId },
      });
    } else {
      const where: FindOptionsWhere<Character>[] = [
        { campaignId, visibility: CharacterVisibility.CAMPAIGN_PLAYERS },
        { campaignId, ownerId: requestUserId },
      ];
      characters = await this.characterRepository.find({ where });
    }

    return characters.map((c) => this.mapToResponseDto(c));
  }

  async findOne(
    campaignId: string,
    characterId: string,
    requestUserId: string,
  ): Promise<CharacterResponseDto> {
    const member = await this.assertIsCampaignMember(campaignId, requestUserId);

    const character = await this.findCharacterOrFail(campaignId, characterId);

    if (member.role === CampaignRole.DUNGEON_MASTER) {
      return this.mapToResponseDto(character);
    }

    // Player visibility rules
    if (character.visibility === CharacterVisibility.CAMPAIGN_PLAYERS) {
      return this.mapToResponseDto(character);
    }

    if (
      character.visibility === CharacterVisibility.OWNER &&
      character.ownerId === requestUserId
    ) {
      return this.mapToResponseDto(character);
    }

    throw new ForbiddenException('No tienes permiso para ver este personaje');
  }

  async update(
    campaignId: string,
    characterId: string,
    requestUserId: string,
    dto: UpdateCharacterDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    const character = await this.findCharacterOrFail(campaignId, characterId);

    if (dto.name !== undefined) character.name = dto.name;
    if (dto.race !== undefined) character.race = dto.race;
    if (dto.characterClass !== undefined)
      character.characterClass = dto.characterClass;
    if (dto.level !== undefined) character.level = dto.level;
    if (dto.notes !== undefined) character.notes = dto.notes;
    if (dto.imageUrl !== undefined) character.imageUrl = dto.imageUrl;
    if (dto.status !== undefined) character.status = dto.status;
    if (dto.visibility !== undefined) character.visibility = dto.visibility;

    const updated = await this.characterRepository.save(character);
    return this.mapToResponseDto(updated);
  }

  async updateHp(
    campaignId: string,
    characterId: string,
    requestUserId: string,
    dto: UpdateCharacterHpDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    const updated = await this.dataSource.transaction(async (manager) => {
      const character = await this.findCharacterOrFail(
        campaignId,
        characterId,
        manager,
      );

      let historyType: HistoryEntryType;

      if (dto.operation === 'damage') {
        character.currentHp = Math.max(0, character.currentHp - dto.amount);
        historyType = HistoryEntryType.DAMAGE;
      } else if (dto.operation === 'heal') {
        character.currentHp = Math.min(
          character.maxHp,
          character.currentHp + dto.amount,
        );
        historyType = HistoryEntryType.HEALING;
      } else {
        // set_max: dto.amount is already validated @Min(1) by the DTO
        character.maxHp = dto.amount;
        character.currentHp = Math.min(character.currentHp, dto.amount);
        historyType = HistoryEntryType.MANUAL_ADJUSTMENT;
      }

      const savedCharacter = await manager.save(character);

      const historyEntry = manager.create(CharacterHistoryEntry, {
        characterId: character.id,
        type: historyType,
        amount: dto.amount,
        description: dto.description ?? null,
        responsibleUserId: requestUserId,
      });
      await manager.save(historyEntry);

      return savedCharacter;
    });

    return this.mapToResponseDto(updated);
  }

  async updateXp(
    campaignId: string,
    characterId: string,
    requestUserId: string,
    dto: UpdateCharacterXpDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    const updated = await this.dataSource.transaction(async (manager) => {
      const character = await this.findCharacterOrFail(
        campaignId,
        characterId,
        manager,
      );

      let delta: number;
      let newXp: number;

      if (dto.operation === 'add') {
        if (dto.amount <= 0) {
          throw new BadRequestException(
            'La cantidad de XP a agregar debe ser mayor a 0',
          );
        }
        newXp = character.xp + dto.amount;
        delta = dto.amount;
      } else {
        // set
        if (dto.amount < 0) {
          throw new BadRequestException('El valor de XP no puede ser negativo');
        }
        delta = dto.amount - character.xp;
        newXp = dto.amount;
      }

      character.xp = newXp;
      const savedCharacter = await manager.save(character);

      const historyEntry = manager.create(CharacterHistoryEntry, {
        characterId: character.id,
        type: HistoryEntryType.XP_CHANGE,
        amount: delta,
        description: dto.description ?? null,
        responsibleUserId: requestUserId,
      });
      await manager.save(historyEntry);

      return savedCharacter;
    });

    return this.mapToResponseDto(updated);
  }

  async updateStats(
    campaignId: string,
    characterId: string,
    requestUserId: string,
    dto: UpdateCharacterStatsDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    const stats = [
      'strength',
      'dexterity',
      'constitution',
      'intelligence',
      'wisdom',
      'charisma',
    ] as const;

    const updated = await this.dataSource.transaction(async (manager) => {
      const character = await this.findCharacterOrFail(
        campaignId,
        characterId,
        manager,
      );

      for (const stat of stats) {
        const newValue = dto[stat];
        if (newValue === undefined) continue;

        const oldValue = character[stat];
        character[stat] = newValue;

        const historyEntry = manager.create(CharacterHistoryEntry, {
          characterId: character.id,
          type: HistoryEntryType.MANUAL_ADJUSTMENT,
          amount: newValue,
          description: `${stat}: ${oldValue} → ${newValue}`,
          responsibleUserId: requestUserId,
        });
        await manager.save(historyEntry);
      }

      return manager.save(character);
    });

    return this.mapToResponseDto(updated);
  }

  async updateOwner(
    campaignId: string,
    characterId: string,
    requestUserId: string,
    dto: UpdateCharacterOwnerDto,
  ): Promise<CharacterResponseDto> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    const character = await this.findCharacterOrFail(campaignId, characterId);

    if (dto.ownerId !== null) {
      const ownerMember = await this.memberRepository.findOne({
        where: { campaignId, userId: dto.ownerId },
      });
      if (!ownerMember) {
        throw new BadRequestException(
          'El propietario indicado no es miembro de esta campaña',
        );
      }
    }

    character.ownerId = dto.ownerId;
    const updated = await this.characterRepository.save(character);
    return this.mapToResponseDto(updated);
  }

  async getHistory(
    campaignId: string,
    characterId: string,
    requestUserId: string,
  ): Promise<HistoryEntryResponseDto[]> {
    await this.assertIsDungeonMaster(campaignId, requestUserId);

    await this.findCharacterOrFail(campaignId, characterId);

    const entries = await this.historyRepository.find({
      where: { characterId },
      order: { createdAt: 'DESC' },
    });

    return entries.map((entry) => this.mapToHistoryDto(entry));
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  private async assertIsDungeonMaster(
    campaignId: string,
    userId: string,
  ): Promise<void> {
    const member = await this.memberRepository.findOne({
      where: { campaignId, userId },
    });

    if (!member || member.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede realizar esta acción',
      );
    }
  }

  private async assertIsCampaignMember(
    campaignId: string,
    userId: string,
  ): Promise<CampaignMember> {
    const member = await this.memberRepository.findOne({
      where: { campaignId, userId },
    });

    if (!member) {
      throw new ForbiddenException('No eres miembro de esta campaña');
    }

    return member;
  }

  private async findCharacterOrFail(
    campaignId: string,
    characterId: string,
    manager?: EntityManager,
  ): Promise<Character> {
    const repo = manager
      ? manager.getRepository(Character)
      : this.characterRepository;

    const character = await repo.findOne({
      where: { id: characterId, campaignId },
    });

    if (!character) {
      throw new NotFoundException('Personaje no encontrado');
    }

    return character;
  }

  private mapToResponseDto(character: Character): CharacterResponseDto {
    const dto = new CharacterResponseDto();
    dto.id = character.id;
    dto.campaignId = character.campaignId;
    dto.ownerId = character.ownerId;
    dto.name = character.name;
    dto.race = character.race;
    dto.characterClass = character.characterClass;
    dto.level = character.level;
    dto.xp = character.xp;
    dto.currentHp = character.currentHp;
    dto.maxHp = character.maxHp;
    dto.strength = character.strength;
    dto.dexterity = character.dexterity;
    dto.constitution = character.constitution;
    dto.intelligence = character.intelligence;
    dto.wisdom = character.wisdom;
    dto.charisma = character.charisma;
    dto.notes = character.notes;
    dto.imageUrl = character.imageUrl;
    dto.status = character.status;
    dto.visibility = character.visibility;
    dto.createdAt = character.createdAt;
    dto.updatedAt = character.updatedAt;
    return dto;
  }

  private mapToHistoryDto(
    entry: CharacterHistoryEntry,
  ): HistoryEntryResponseDto {
    const dto = new HistoryEntryResponseDto();
    dto.id = entry.id;
    dto.type = entry.type;
    dto.amount = entry.amount;
    dto.description = entry.description;
    dto.responsibleUserId = entry.responsibleUserId;
    dto.createdAt = entry.createdAt;
    return dto;
  }
}
