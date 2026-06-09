import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
import { ReceivedInvitationDto } from './dto/received-invitation.dto';

@ApiTags('invitations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('invitations')
export class InvitationsController {
  constructor(
    private readonly campaignInvitationsService: CampaignInvitationsService,
  ) {}

  @Get('received')
  @ApiOperation({
    summary:
      'Listar invitaciones pendientes recibidas por el usuario autenticado',
  })
  @ApiResponse({
    status: 200,
    description: 'Lista de invitaciones pendientes',
    type: [ReceivedInvitationDto],
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  listReceived(
    @Request() req: AuthenticatedRequest,
  ): Promise<ReceivedInvitationDto[]> {
    return this.campaignInvitationsService.listReceived(req.user.id);
  }

  @Patch(':id/accept')
  @ApiOperation({ summary: 'Aceptar una invitación de campaña' })
  @ApiResponse({
    status: 200,
    description: 'Invitación aceptada exitosamente',
    type: InvitationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'La invitación no está pendiente' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'No tienes permiso para gestionar esta invitación',
  })
  @ApiResponse({ status: 404, description: 'Invitación no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'El usuario ya es miembro de esta campaña',
  })
  accept(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<InvitationResponseDto> {
    return this.campaignInvitationsService.accept(id, req.user.id);
  }

  @Patch(':id/reject')
  @ApiOperation({ summary: 'Rechazar una invitación de campaña' })
  @ApiResponse({
    status: 200,
    description: 'Invitación rechazada exitosamente',
    type: InvitationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'La invitación no está pendiente' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'No tienes permiso para gestionar esta invitación',
  })
  @ApiResponse({ status: 404, description: 'Invitación no encontrada' })
  reject(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<InvitationResponseDto> {
    return this.campaignInvitationsService.reject(id, req.user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancelar una invitación pendiente (solo Dungeon Master)',
  })
  @ApiResponse({
    status: 204,
    description: 'Invitación cancelada exitosamente',
  })
  @ApiResponse({ status: 400, description: 'La invitación no está pendiente' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede cancelar invitaciones',
  })
  @ApiResponse({ status: 404, description: 'Invitación no encontrada' })
  cancel(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<void> {
    return this.campaignInvitationsService.cancel(id, req.user.id);
  }
}
