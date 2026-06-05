import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateCharacterStatsDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Strength (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  strength?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Dexterity (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  dexterity?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Constitution (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  constitution?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Intelligence (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  intelligence?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Wisdom (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  wisdom?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 30,
    description: 'Charisma (1–30)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  charisma?: number;
}
