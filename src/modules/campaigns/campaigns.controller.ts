import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
import { CampaignsService } from './campaigns.service';
import { AddMemberDto } from './dto/add-member.dto';
import { CampaignResponseDto } from './dto/campaign-response.dto';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { DashboardResponseDto } from './dto/dashboard-response.dto';
import { MemberResponseDto } from './dto/member-response.dto';
import { TransferOwnershipDto } from './dto/transfer-ownership.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { UpdateCampaignStatusDto } from './dto/update-campaign-status.dto';

@ApiTags('campaigns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  // getDashboard MUST be declared before findOne to prevent Express from
  // interpreting the literal "dashboard" as the :id route parameter.
  @Get('dashboard')
  @ApiOperation({ summary: 'Obtener el dashboard de campañas del usuario autenticado' })
  @ApiResponse({ status: 200, description: 'Dashboard con campañas agrupadas por rol', type: DashboardResponseDto })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  getDashboard(
    @Request() req: AuthenticatedRequest,
  ): Promise<DashboardResponseDto> {
    return this.campaignsService.getDashboard(req.user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear una nueva campaña' })
  @ApiResponse({ status: 201, description: 'Campaña creada exitosamente', type: CampaignResponseDto })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  create(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateCampaignDto,
  ): Promise<CampaignResponseDto> {
    return this.campaignsService.create(req.user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener el detalle de una campaña por ID' })
  @ApiResponse({ status: 200, description: 'Detalle de la campaña', type: CampaignResponseDto })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'No eres miembro de esta campaña' })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  findOne(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<CampaignResponseDto> {
    return this.campaignsService.findOne(id, req.user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar los datos de una campaña' })
  @ApiResponse({ status: 200, description: 'Campaña actualizada', type: CampaignResponseDto })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede editar la campaña' })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  update(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCampaignDto,
  ): Promise<CampaignResponseDto> {
    return this.campaignsService.update(id, req.user.id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Cambiar el estado de una campaña' })
  @ApiResponse({ status: 200, description: 'Estado de la campaña actualizado', type: CampaignResponseDto })
  @ApiResponse({ status: 400, description: 'Estado inválido' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede cambiar el estado' })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  updateStatus(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCampaignStatusDto,
  ): Promise<CampaignResponseDto> {
    return this.campaignsService.updateStatus(id, req.user.id, dto);
  }

  @Post(':id/transfer')
  @ApiOperation({ summary: 'Transferir la propiedad de la campaña a otro miembro' })
  @ApiResponse({ status: 200, description: 'Propiedad transferida exitosamente', type: CampaignResponseDto })
  @ApiResponse({ status: 400, description: 'El usuario objetivo no es miembro de esta campaña' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede transferir la propiedad' })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  transferOwnership(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: TransferOwnershipDto,
  ): Promise<CampaignResponseDto> {
    return this.campaignsService.transferOwnership(id, req.user.id, dto);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Agregar un miembro a la campaña' })
  @ApiResponse({ status: 201, description: 'Miembro agregado exitosamente', type: MemberResponseDto })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede agregar miembros' })
  @ApiResponse({ status: 404, description: 'Usuario a agregar no encontrado' })
  @ApiResponse({ status: 409, description: 'El usuario ya es miembro de esta campaña' })
  addMember(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: AddMemberDto,
  ): Promise<MemberResponseDto> {
    return this.campaignsService.addMember(id, req.user.id, dto);
  }

  @Get(':id/members')
  @ApiOperation({ summary: 'Obtener la lista de miembros de una campaña' })
  @ApiResponse({ status: 200, description: 'Lista de miembros de la campaña', type: [MemberResponseDto] })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'No eres miembro de esta campaña' })
  @ApiResponse({ status: 404, description: 'Campaña no encontrada' })
  getMembers(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<MemberResponseDto[]> {
    return this.campaignsService.getMembers(id, req.user.id);
  }

  // :memberId is used instead of :userId to avoid collision with req.user.id
  @Delete(':id/members/:memberId')
  @ApiOperation({ summary: 'Eliminar un miembro de la campaña' })
  @ApiResponse({ status: 200, description: 'Miembro eliminado exitosamente' })
  @ApiResponse({ status: 400, description: 'El Dungeon Master no puede eliminarse a sí mismo' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'Solo el Dungeon Master puede eliminar miembros' })
  @ApiResponse({ status: 404, description: 'El usuario objetivo no es miembro de esta campaña' })
  removeMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<void> {
    return this.campaignsService.removeMember(id, req.user.id, memberId);
  }
}
