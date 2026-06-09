import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Campaign } from '../campaigns/entities/campaign.entity';
import { CampaignMember } from '../campaigns/entities/campaign-member.entity';
import { CampaignsModule } from '../campaigns/campaigns.module';
import { UsersModule } from '../users/users.module';
import { CampaignInvitationsController } from './campaign-invitations.controller';
import { CampaignInvitationsService } from './campaign-invitations.service';
import { CampaignInvitation } from './entities/campaign-invitation.entity';
import { InvitationsController } from './invitations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([CampaignInvitation, CampaignMember, Campaign]),
    CampaignsModule,
    UsersModule,
  ],
  controllers: [CampaignInvitationsController, InvitationsController],
  providers: [CampaignInvitationsService],
})
export class CampaignInvitationsModule {}
