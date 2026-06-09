import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CampaignMember } from '../campaigns/entities/campaign-member.entity';
import { Campaign } from '../campaigns/entities/campaign.entity';
import { CampaignRole } from '../campaigns/enums/campaign-role.enum';
import { UsersService } from '../users/users.service';
import { InvitationResponseDto } from './dto/invitation-response.dto';
import { ReceivedInvitationDto } from './dto/received-invitation.dto';
import { SendInvitationDto } from './dto/send-invitation.dto';
import { CampaignInvitation } from './entities/campaign-invitation.entity';
import { InvitationStatus } from './enums/invitation-status.enum';

@Injectable()
export class CampaignInvitationsService {
  constructor(
    @InjectRepository(CampaignInvitation)
    private readonly invitationRepository: Repository<CampaignInvitation>,
    @InjectRepository(CampaignMember)
    private readonly memberRepository: Repository<CampaignMember>,
    @InjectRepository(Campaign)
    private readonly campaignRepository: Repository<Campaign>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
  ) {}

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
        'Solo el Dungeon Master puede gestionar invitaciones',
      );
    }
  }

  private async findCampaignOrFail(campaignId: string): Promise<void> {
    const exists = await this.campaignRepository.existsBy({ id: campaignId });

    if (!exists) {
      throw new NotFoundException('Campaña no encontrada');
    }
  }

  private mapToResponseDto(
    invitation: CampaignInvitation,
    username: string,
  ): InvitationResponseDto {
    const dto = new InvitationResponseDto();
    dto.id = invitation.id;
    dto.campaignId = invitation.campaignId;
    dto.invitedUserId = invitation.invitedUserId;
    dto.invitedUsername = username;
    dto.status = invitation.status;
    dto.createdAt = invitation.createdAt;
    return dto;
  }

  // ── Public methods ───────────────────────────────────────────────────────────

  async sendInvitation(
    campaignId: string,
    requestingUserId: string,
    dto: SendInvitationDto,
  ): Promise<InvitationResponseDto> {
    await this.findCampaignOrFail(campaignId);

    await this.assertIsDungeonMaster(campaignId, requestingUserId);

    // Fetch the requesting DM's user record to compare emails
    const requestingUser = await this.usersService.findById(requestingUserId);
    if (requestingUser.email === dto.email) {
      throw new BadRequestException('No puedes invitarte a ti mismo');
    }

    const targetUser = await this.usersService.findByEmail(dto.email);
    if (!targetUser) {
      throw new NotFoundException('Cuenta no registrada');
    }

    const existingMember = await this.memberRepository.findOne({
      where: { campaignId, userId: targetUser.id },
    });
    if (existingMember) {
      throw new ConflictException('El usuario ya es miembro de esta campaña');
    }

    const existingInvitation = await this.invitationRepository.findOne({
      where: {
        campaignId,
        invitedUserId: targetUser.id,
        status: InvitationStatus.PENDING,
      },
    });
    if (existingInvitation) {
      throw new ConflictException(
        'Ya existe una invitación pendiente para este usuario',
      );
    }

    const invitation = this.invitationRepository.create({
      campaignId,
      invitedUserId: targetUser.id,
      status: InvitationStatus.PENDING,
    });

    const saved = await this.invitationRepository.save(invitation);

    return this.mapToResponseDto(saved, targetUser.username);
  }

  async listByCampaign(
    campaignId: string,
    requestingUserId: string,
  ): Promise<InvitationResponseDto[]> {
    await this.findCampaignOrFail(campaignId);
    await this.assertIsDungeonMaster(campaignId, requestingUserId);

    const invitations = await this.invitationRepository.find({
      where: { campaignId },
      relations: ['invitedUser'],
    });

    return invitations.map((invitation) =>
      this.mapToResponseDto(invitation, invitation.invitedUser?.username ?? ''),
    );
  }

  async listReceived(userId: string): Promise<ReceivedInvitationDto[]> {
    const invitations = await this.invitationRepository.find({
      where: { invitedUserId: userId, status: InvitationStatus.PENDING },
      relations: ['campaign'],
    });

    return invitations.map((invitation) => {
      const dto = new ReceivedInvitationDto();
      dto.id = invitation.id;
      dto.campaignId = invitation.campaignId;
      dto.campaignName = invitation.campaign.name;
      dto.campaignStatus = invitation.campaign.status;
      dto.status = invitation.status;
      dto.createdAt = invitation.createdAt;
      return dto;
    });
  }

  async accept(
    invitationId: string,
    userId: string,
  ): Promise<InvitationResponseDto> {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId },
      relations: ['invitedUser'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitación no encontrada');
    }

    if (invitation.invitedUserId !== userId) {
      throw new ForbiddenException(
        'No tienes permiso para gestionar esta invitación',
      );
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Solo se pueden aceptar o rechazar invitaciones pendientes',
      );
    }

    const existingMember = await this.memberRepository.findOne({
      where: { campaignId: invitation.campaignId, userId },
    });

    if (existingMember) {
      throw new ConflictException('El usuario ya es miembro de esta campaña');
    }

    const username = invitation.invitedUser?.username ?? '';

    await this.dataSource.transaction(async (manager: EntityManager) => {
      invitation.status = InvitationStatus.ACCEPTED;
      await manager.save(CampaignInvitation, invitation);

      const newMember = manager.create(CampaignMember, {
        campaignId: invitation.campaignId,
        userId: invitation.invitedUserId,
        role: CampaignRole.PLAYER,
      });
      await manager.save(CampaignMember, newMember);
    });

    return this.mapToResponseDto(invitation, username);
  }

  async reject(
    invitationId: string,
    userId: string,
  ): Promise<InvitationResponseDto> {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId },
      relations: ['invitedUser'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitación no encontrada');
    }

    if (invitation.invitedUserId !== userId) {
      throw new ForbiddenException(
        'No tienes permiso para gestionar esta invitación',
      );
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Solo se pueden aceptar o rechazar invitaciones pendientes',
      );
    }

    const username = invitation.invitedUser?.username ?? '';

    invitation.status = InvitationStatus.REJECTED;
    const saved = await this.invitationRepository.save(invitation);

    return this.mapToResponseDto(saved, username);
  }

  async cancel(invitationId: string, userId: string): Promise<void> {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitación no encontrada');
    }

    await this.assertIsDungeonMaster(invitation.campaignId, userId);

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Solo se pueden cancelar invitaciones pendientes',
      );
    }

    await this.invitationRepository.remove(invitation);
  }
}
