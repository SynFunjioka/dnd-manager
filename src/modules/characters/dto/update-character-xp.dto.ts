import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

const XP_OPERATIONS = ['add', 'set'] as const;
export type XpOperation = (typeof XP_OPERATIONS)[number];

export class UpdateCharacterXpDto {
  @ApiProperty({ enum: XP_OPERATIONS })
  @IsIn(XP_OPERATIONS)
  operation!: XpOperation;

  // @Min(0) allows 'set' to set XP to 0; 'add' requires amount > 0 — enforced at the service level
  @ApiProperty({
    minimum: 0,
    description:
      "For 'add': must be > 0 (validated in service). For 'set': 0 is allowed to reset XP.",
  })
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
