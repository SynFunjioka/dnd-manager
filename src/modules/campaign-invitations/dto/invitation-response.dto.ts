import { ApiProperty } from '@nestjs/swagger';
import { InvitationStatus } from '../enums/invitation-status.enum';

export class InvitationResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  campaignId!: string;

  @ApiProperty({ format: 'uuid' })
  invitedUserId!: string;

  @ApiProperty()
  invitedUsername!: string;

  @ApiProperty({ enum: InvitationStatus })
  status!: InvitationStatus;

  @ApiProperty()
  createdAt!: Date;
}
