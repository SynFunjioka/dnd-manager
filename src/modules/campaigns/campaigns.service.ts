import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { Campaign } from './entities/campaign.entity';
import { CampaignMember } from './entities/campaign-member.entity';
import { CampaignRole } from './enums/campaign-role.enum';
import { CampaignStatus } from './enums/campaign-status.enum';
import { AddMemberDto } from './dto/add-member.dto';
import { CampaignResponseDto } from './dto/campaign-response.dto';
import { CampaignSummaryDto } from './dto/campaign-summary.dto';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { DashboardResponseDto } from './dto/dashboard-response.dto';
import { MemberResponseDto } from './dto/member-response.dto';
import { TransferOwnershipDto } from './dto/transfer-ownership.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { UpdateCampaignStatusDto } from './dto/update-campaign-status.dto';

@Injectable()
export class CampaignsService {
  constructor(
    @InjectRepository(Campaign)
    private readonly campaignRepository: Repository<Campaign>,
    @InjectRepository(CampaignMember)
    private readonly memberRepository: Repository<CampaignMember>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
  ) {}

  // ── Private helpers ──────────────────────────────────────────────────────────

  private async findMember(
    campaignId: string,
    userId: string,
  ): Promise<CampaignMember | null> {
    return this.memberRepository.findOne({ where: { campaignId, userId } });
  }

  private mapToSummaryDto(
    member: CampaignMember,
  ): CampaignSummaryDto {
    const dto = new CampaignSummaryDto();
    dto.id = member.campaign.id;
    dto.name = member.campaign.name;
    dto.description = member.campaign.description;
    dto.imageUrl = member.campaign.imageUrl;
    dto.status = member.campaign.status;
    dto.userRole = member.role;
    return dto;
  }

  private mapToResponseDto(
    campaign: Campaign,
    members?: CampaignMember[],
  ): CampaignResponseDto {
    const dto = new CampaignResponseDto();
    dto.id = campaign.id;
    dto.name = campaign.name;
    dto.description = campaign.description;
    dto.gameSystem = campaign.gameSystem;
    dto.status = campaign.status;
    dto.imageUrl = campaign.imageUrl;
    dto.createdAt = campaign.createdAt;
    dto.updatedAt = campaign.updatedAt;

    if (members !== undefined) {
      dto.members = members.map((m) => this.mapToMemberDto(m));
    }

    return dto;
  }

  private mapToMemberDto(member: CampaignMember): MemberResponseDto {
    const dto = new MemberResponseDto();
    dto.userId = member.userId;
    dto.username = member.user.username;
    dto.email = member.user.email;
    dto.role = member.role;
    dto.joinedAt = member.joinedAt;
    return dto;
  }

  // ── Task 4.2: getDashboard & findOne ─────────────────────────────────────────

  async getDashboard(userId: string): Promise<DashboardResponseDto> {
    const memberships = await this.memberRepository.find({
      where: { userId },
      relations: ['campaign'],
    });

    const dto = new DashboardResponseDto();
    dto.asDungeonMaster = [];
    dto.asPlayer = [];

    for (const membership of memberships) {
      const summary = this.mapToSummaryDto(membership);
      if (membership.role === CampaignRole.DUNGEON_MASTER) {
        dto.asDungeonMaster.push(summary);
      } else {
        dto.asPlayer.push(summary);
      }
    }

    return dto;
  }

  async findOne(
    campaignId: string,
    userId: string,
  ): Promise<CampaignResponseDto> {
    const member = await this.findMember(campaignId, userId);
    if (!member) {
      throw new ForbiddenException('No eres miembro de esta campaña');
    }

    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId },
      relations: ['members', 'members.user'],
    });

    if (!campaign) {
      throw new NotFoundException('Campaña no encontrada');
    }

    return this.mapToResponseDto(campaign, campaign.members);
  }

  // ── Task 4.3: create ──────────────────────────────────────────────────────────

  async create(
    userId: string,
    dto: CreateCampaignDto,
  ): Promise<CampaignResponseDto> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const campaign = manager.create(Campaign, {
        name: dto.name,
        description: dto.description ?? null,
        imageUrl: dto.imageUrl ?? null,
        gameSystem: 'dnd_5e',
        status: CampaignStatus.ACTIVE,
      });

      const savedCampaign = await manager.save(Campaign, campaign);

      const dmMember = manager.create(CampaignMember, {
        campaignId: savedCampaign.id,
        userId,
        role: CampaignRole.DUNGEON_MASTER,
      });

      const savedMember = await manager.save(CampaignMember, dmMember);

      // Attach the user relation so mapToMemberDto works without extra query
      const user = await this.usersService.findById(userId);
      savedMember.user = user;

      return this.mapToResponseDto(savedCampaign, [savedMember]);
    });
  }

  // ── Task 4.4: update & updateStatus ──────────────────────────────────────────

  async update(
    campaignId: string,
    userId: string,
    dto: UpdateCampaignDto,
  ): Promise<CampaignResponseDto> {
    const member = await this.findMember(campaignId, userId);
    if (!member || member.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede editar la campaña',
      );
    }

    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId },
      relations: ['members', 'members.user'],
    });

    if (!campaign) {
      throw new NotFoundException('Campaña no encontrada');
    }

    if (dto.name !== undefined) campaign.name = dto.name;
    if (dto.description !== undefined) campaign.description = dto.description;
    if (dto.imageUrl !== undefined) campaign.imageUrl = dto.imageUrl;
    // gameSystem is intentionally never modified

    const updated = await this.campaignRepository.save(campaign);
    return this.mapToResponseDto(updated, updated.members);
  }

  async updateStatus(
    campaignId: string,
    userId: string,
    dto: UpdateCampaignStatusDto,
  ): Promise<CampaignResponseDto> {
    const member = await this.findMember(campaignId, userId);
    if (!member || member.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede cambiar el estado de la campaña',
      );
    }

    const campaign = await this.campaignRepository.findOne({
      where: { id: campaignId },
      relations: ['members', 'members.user'],
    });

    if (!campaign) {
      throw new NotFoundException('Campaña no encontrada');
    }

    campaign.status = dto.status;
    const updated = await this.campaignRepository.save(campaign);
    return this.mapToResponseDto(updated, updated.members);
  }

  // ── Task 4.5: transferOwnership ───────────────────────────────────────────────

  async transferOwnership(
    campaignId: string,
    userId: string,
    dto: TransferOwnershipDto,
  ): Promise<CampaignResponseDto> {
    const currentDmMember = await this.findMember(campaignId, userId);
    if (!currentDmMember || currentDmMember.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede transferir la propiedad',
      );
    }

    const targetMember = await this.findMember(campaignId, dto.targetUserId);
    if (!targetMember) {
      throw new BadRequestException(
        'El usuario objetivo no es miembro de esta campaña',
      );
    }

    return this.dataSource.transaction(async (manager: EntityManager) => {
      await manager.update(CampaignMember, currentDmMember.id, {
        role: CampaignRole.PLAYER,
      });

      await manager.update(CampaignMember, targetMember.id, {
        role: CampaignRole.DUNGEON_MASTER,
      });

      const campaign = await manager.findOne(Campaign, {
        where: { id: campaignId },
        relations: ['members', 'members.user'],
      });

      if (!campaign) {
        throw new NotFoundException('Campaña no encontrada');
      }

      return this.mapToResponseDto(campaign, campaign.members);
    });
  }

  // ── Task 4.6: addMember, getMembers, removeMember ─────────────────────────────

  async addMember(
    campaignId: string,
    userId: string,
    dto: AddMemberDto,
  ): Promise<MemberResponseDto> {
    const requestingMember = await this.findMember(campaignId, userId);
    if (!requestingMember || requestingMember.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede agregar miembros',
      );
    }

    // Throws NotFoundException if user doesn't exist
    const targetUser = await this.usersService.findById(dto.userId);

    const existing = await this.findMember(campaignId, dto.userId);
    if (existing) {
      throw new ConflictException('El usuario ya es miembro de esta campaña');
    }

    const newMember = this.memberRepository.create({
      campaignId,
      userId: dto.userId,
      role: CampaignRole.PLAYER,
    });

    const saved = await this.memberRepository.save(newMember);
    saved.user = targetUser;

    return this.mapToMemberDto(saved);
  }

  async getMembers(
    campaignId: string,
    userId: string,
  ): Promise<MemberResponseDto[]> {
    // Verify membership FIRST — do not reveal campaign existence to non-members
    const callerMember = await this.findMember(campaignId, userId);
    if (!callerMember) {
      throw new ForbiddenException('No eres miembro de esta campaña');
    }

    const campaignExists = await this.campaignRepository.existsBy({
      id: campaignId,
    });

    if (!campaignExists) {
      throw new NotFoundException('Campaña no encontrada');
    }

    const members = await this.memberRepository.find({
      where: { campaignId },
      relations: ['user'],
    });

    return members.map((m) => this.mapToMemberDto(m));
  }

  async removeMember(
    campaignId: string,
    userId: string,
    targetUserId: string,
  ): Promise<void> {
    const requestingMember = await this.findMember(campaignId, userId);
    if (!requestingMember || requestingMember.role !== CampaignRole.DUNGEON_MASTER) {
      throw new ForbiddenException(
        'Solo el Dungeon Master puede eliminar miembros',
      );
    }

    if (targetUserId === userId) {
      throw new BadRequestException(
        'El Dungeon Master no puede eliminarse a sí mismo de la campaña',
      );
    }

    const targetMember = await this.findMember(campaignId, targetUserId);
    if (!targetMember) {
      throw new NotFoundException('El usuario objetivo no es miembro de esta campaña');
    }

    await this.memberRepository.delete(targetMember.id);
  }
}
