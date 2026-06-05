import { ApiProperty } from '@nestjs/swagger';
import { HistoryEntryType } from '../enums/history-entry-type.enum';

export class HistoryEntryResponseDto {
  @ApiProperty({
    description: 'Unique identifier of the history entry',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  id!: string;

  @ApiProperty({
    description: 'Type of change recorded in this entry',
    enum: HistoryEntryType,
    example: HistoryEntryType.DAMAGE,
  })
  type!: HistoryEntryType;

  @ApiProperty({
    description:
      'Amount associated with the change (damage dealt, HP healed, XP gained, etc.)',
    example: 15,
  })
  amount!: number;

  @ApiProperty({
    description: 'Optional description providing context for the change',
    example: 'Attacked by a goblin with a short sword',
    nullable: true,
    type: String,
  })
  description!: string | null;

  @ApiProperty({
    description:
      'UUID of the user (Dungeon Master) responsible for this change',
    example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
  })
  responsibleUserId!: string;

  @ApiProperty({
    description: 'Date and time when this history entry was created',
    example: '2024-01-15T20:30:00.000Z',
  })
  createdAt!: Date;
}
