import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

const HP_OPERATIONS = ['damage', 'heal', 'set_max'] as const;
export type HpOperation = (typeof HP_OPERATIONS)[number];

export class UpdateCharacterHpDto {
  @ApiProperty({ enum: HP_OPERATIONS })
  @IsIn(HP_OPERATIONS)
  operation!: HpOperation;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
