import { ApiProperty } from '@nestjs/swagger';
import { CampaignRole } from '../enums/campaign-role.enum';

export class MemberResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: CampaignRole })
  role!: CampaignRole;

  @ApiProperty()
  joinedAt!: Date;
}
