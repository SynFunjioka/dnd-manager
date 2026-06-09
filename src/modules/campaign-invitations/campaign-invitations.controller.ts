import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CampaignInvitationsService } from './campaign-invitations.service';
import { InvitationResponseDto } from './dto/invitation-response.dto';
import { SendInvitationDto } from './dto/send-invitation.dto';

@ApiTags('campaign-invitations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns/:campaignId/invitations')
export class CampaignInvitationsController {
  constructor(
    private readonly campaignInvitationsService: CampaignInvitationsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Enviar una invitación a un usuario para unirse a la campaña',
  })
  @ApiResponse({
    status: 201,
    description: 'Invitación creada exitosamente',
    type: InvitationResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Email inválido o el DM intenta invitarse a sí mismo',
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede gestionar invitaciones',
  })
  @ApiResponse({
    status: 404,
    description: 'Campaña no encontrada o cuenta no registrada',
  })
  @ApiResponse({
    status: 409,
    description: 'El usuario ya es miembro o ya tiene una invitación pendiente',
  })
  sendInvitation(
    @Param('campaignId') campaignId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: SendInvitationDto,
  ): Promise<InvitationResponseDto> {
    return this.campaignInvitationsService.sendInvitation(
      campaignId,
      req.user.id,
      dto,
    );
  }

  @Get()
  @ApiOperation({
    summary: 'Listar todas las invitaciones enviadas para una campaña',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de invitaciones de la campaña',
    type: [InvitationResponseDto],
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede gestionar invitaciones',
  })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  listByCampaign(
    @Param('campaignId') campaignId: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<InvitationResponseDto[]> {
    return this.campaignInvitationsService.listByCampaign(
      campaignId,
      req.user.id,
    );
  }
}
