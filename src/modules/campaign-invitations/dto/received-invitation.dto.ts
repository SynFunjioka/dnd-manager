import { ApiProperty } from '@nestjs/swagger';
import { CampaignStatus } from '../../campaigns/enums/campaign-status.enum';
import { InvitationStatus } from '../enums/invitation-status.enum';

export class ReceivedInvitationDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  campaignId!: string;

  @ApiProperty()
  campaignName!: string;

  @ApiProperty({ enum: CampaignStatus })
  campaignStatus!: CampaignStatus;

  @ApiProperty({ enum: InvitationStatus })
  status!: InvitationStatus;

  @ApiProperty()
  createdAt!: Date;
}
