import {
  Body,
  Controller,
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
import { CharactersService } from './characters.service';
import { CreateCharacterDto } from './dto/create-character.dto';
import { UpdateCharacterDto } from './dto/update-character.dto';
import { UpdateCharacterHpDto } from './dto/update-character-hp.dto';
import { UpdateCharacterXpDto } from './dto/update-character-xp.dto';
import { UpdateCharacterStatsDto } from './dto/update-character-stats.dto';
import { UpdateCharacterOwnerDto } from './dto/update-character-owner.dto';
import { CharacterResponseDto } from './dto/character-response.dto';
import { HistoryEntryResponseDto } from './dto/history-entry-response.dto';

@ApiTags('characters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns/:campaignId/characters')
export class CharactersController {
  constructor(private readonly charactersService: CharactersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear un nuevo personaje en la campaña' })
  @ApiResponse({
    status: 201,
    description: 'Personaje creado exitosamente',
    type: CharacterResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o propietario no es miembro de la campaña',
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede crear personajes',
  })
  create(
    @Param('campaignId') campaignId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateCharacterDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.create(campaignId, req.user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar personajes de la campaña' })
  @ApiResponse({
    status: 200,
    description: 'Lista de personajes visibles para el solicitante',
    type: [CharacterResponseDto],
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({ status: 403, description: 'No eres miembro de esta campaña' })
  findAll(
    @Param('campaignId') campaignId: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<CharacterResponseDto[]> {
    return this.charactersService.findAll(campaignId, req.user.id);
  }

  @Get(':characterId')
  @ApiOperation({ summary: 'Obtener el detalle de un personaje' })
  @ApiResponse({
    status: 200,
    description: 'Detalle del personaje',
    type: CharacterResponseDto,
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'No tienes permiso para ver este personaje',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  findOne(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.findOne(campaignId, characterId, req.user.id);
  }

  @Patch(':characterId')
  @ApiOperation({
    summary: 'Actualizar datos narrativos o de estado del personaje',
  })
  @ApiResponse({
    status: 200,
    description: 'Personaje actualizado',
    type: CharacterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede editar personajes',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  update(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCharacterDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.update(
      campaignId,
      characterId,
      req.user.id,
      dto,
    );
  }

  @Patch(':characterId/hp')
  @ApiOperation({
    summary: 'Aplicar daño, curación o modificar HP máximo del personaje',
  })
  @ApiResponse({
    status: 200,
    description: 'HP actualizado',
    type: CharacterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Operación o cantidad inválida' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede modificar HP',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  updateHp(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCharacterHpDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.updateHp(
      campaignId,
      characterId,
      req.user.id,
      dto,
    );
  }

  @Patch(':characterId/xp')
  @ApiOperation({
    summary: 'Agregar o establecer puntos de experiencia del personaje',
  })
  @ApiResponse({
    status: 200,
    description: 'XP actualizado',
    type: CharacterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Operación o cantidad inválida' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede modificar XP',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  updateXp(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCharacterXpDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.updateXp(
      campaignId,
      characterId,
      req.user.id,
      dto,
    );
  }

  @Patch(':characterId/stats')
  @ApiOperation({ summary: 'Actualizar los atributos base del personaje' })
  @ApiResponse({
    status: 200,
    description: 'Stats actualizados',
    type: CharacterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Valor de stat fuera de rango' })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede modificar stats',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  updateStats(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCharacterStatsDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.updateStats(
      campaignId,
      characterId,
      req.user.id,
      dto,
    );
  }

  @Patch(':characterId/owner')
  @ApiOperation({
    summary: 'Asignar o desvincular el propietario de un personaje',
  })
  @ApiResponse({
    status: 200,
    description: 'Propietario actualizado',
    type: CharacterResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'El propietario indicado no es miembro de la campaña',
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede asignar propietarios',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  updateOwner(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpdateCharacterOwnerDto,
  ): Promise<CharacterResponseDto> {
    return this.charactersService.updateOwner(
      campaignId,
      characterId,
      req.user.id,
      dto,
    );
  }

  @Get(':characterId/history')
  @ApiOperation({ summary: 'Obtener el historial de cambios de un personaje' })
  @ApiResponse({
    status: 200,
    description: 'Historial de cambios en orden descendente',
    type: [HistoryEntryResponseDto],
  })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  @ApiResponse({
    status: 403,
    description: 'Solo el Dungeon Master puede ver el historial',
  })
  @ApiResponse({ status: 404, description: 'Personaje no encontrado' })
  getHistory(
    @Param('campaignId') campaignId: string,
    @Param('characterId') characterId: string,
    @Request() req: AuthenticatedRequest,
  ): Promise<HistoryEntryResponseDto[]> {
    return this.charactersService.getHistory(
      campaignId,
      characterId,
      req.user.id,
    );
  }
}
