import { ApiProperty } from '@nestjs/swagger';
import { CampaignRole } from '../enums/campaign-role.enum';
import { CampaignStatus } from '../enums/campaign-status.enum';

export class CampaignSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty({ nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ enum: CampaignStatus })
  status!: CampaignStatus;

  @ApiProperty({ enum: CampaignRole })
  userRole!: CampaignRole;
}
