import { ApiProperty } from '@nestjs/swagger';
import { CampaignSummaryDto } from './campaign-summary.dto';

export class DashboardResponseDto {
  @ApiProperty({ type: () => [CampaignSummaryDto] })
  asDungeonMaster!: CampaignSummaryDto[];

  @ApiProperty({ type: () => [CampaignSummaryDto] })
  asPlayer!: CampaignSummaryDto[];
}
