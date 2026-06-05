import { ApiProperty } from '@nestjs/swagger';
import { CharacterStatus } from '../enums/character-status.enum';
import { CharacterVisibility } from '../enums/character-visibility.enum';

export class CharacterResponseDto {
  @ApiProperty({
    description: 'Unique identifier of the character',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  id!: string;

  @ApiProperty({
    description: 'ID of the campaign this character belongs to',
    example: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
  })
  campaignId!: string;

  @ApiProperty({
    description:
      'ID of the player who owns this character, or null if unassigned',
    example: 'c3d4e5f6-a7b8-9012-cdef-123456789012',
    nullable: true,
    type: String,
  })
  ownerId!: string | null;

  @ApiProperty({
    description: 'Name of the character',
    example: 'Thorin Ironforge',
  })
  name!: string;

  @ApiProperty({ description: 'Race of the character', example: 'Dwarf' })
  race!: string;

  @ApiProperty({ description: 'Class of the character', example: 'Fighter' })
  characterClass!: string;

  @ApiProperty({
    description: 'Current level of the character (1–20)',
    example: 5,
  })
  level!: number;

  @ApiProperty({
    description: 'Current experience points of the character',
    example: 6500,
  })
  xp!: number;

  @ApiProperty({
    description: 'Current hit points of the character',
    example: 38,
  })
  currentHp!: number;

  @ApiProperty({
    description: 'Maximum hit points of the character',
    example: 45,
  })
  maxHp!: number;

  @ApiProperty({ description: 'Strength score (1–30)', example: 18 })
  strength!: number;

  @ApiProperty({ description: 'Dexterity score (1–30)', example: 12 })
  dexterity!: number;

  @ApiProperty({ description: 'Constitution score (1–30)', example: 16 })
  constitution!: number;

  @ApiProperty({ description: 'Intelligence score (1–30)', example: 10 })
  intelligence!: number;

  @ApiProperty({ description: 'Wisdom score (1–30)', example: 8 })
  wisdom!: number;

  @ApiProperty({ description: 'Charisma score (1–30)', example: 14 })
  charisma!: number;

  @ApiProperty({
    description: 'Optional narrative notes about the character',
    example: 'Lost his axe in the battle of Khazad-dûm',
    nullable: true,
    type: String,
  })
  notes!: string | null;

  @ApiProperty({
    description: 'Optional URL to the character portrait image',
    example: 'https://example.com/images/thorin.png',
    nullable: true,
    type: String,
  })
  imageUrl!: string | null;

  @ApiProperty({
    description: 'Current status of the character',
    enum: CharacterStatus,
    example: CharacterStatus.ACTIVE,
  })
  status!: CharacterStatus;

  @ApiProperty({
    description: 'Visibility level for this character',
    enum: CharacterVisibility,
    example: CharacterVisibility.CAMPAIGN_PLAYERS,
  })
  visibility!: CharacterVisibility;

  @ApiProperty({
    description: 'Timestamp when the character was created',
    example: '2024-01-15T10:30:00.000Z',
  })
  createdAt!: Date;

  @ApiProperty({
    description: 'Timestamp when the character was last updated',
    example: '2024-06-20T14:45:00.000Z',
  })
  updatedAt!: Date;
}
