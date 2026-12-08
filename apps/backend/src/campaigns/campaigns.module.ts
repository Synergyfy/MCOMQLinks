import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlanModule } from '../mcom/plan/plan.module';
import { QrModule } from '../qr/qr.module';
import { GroupsService } from './groups.service';
import { CampaignsService } from './campaigns.service';
import {
  AdminCampaignsController,
  BusinessCampaignsController,
  PublicGroupsController,
} from './campaigns.controller';
import { PublicCampaignsController } from './public-campaigns.controller';

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    StorefrontModule,
    NotificationsModule,
    PlanModule,
    QrModule,
  ],
  controllers: [
    AdminCampaignsController,
    BusinessCampaignsController,
    PublicGroupsController,
    PublicCampaignsController,
  ],
  providers: [GroupsService, CampaignsService],
  exports: [GroupsService, CampaignsService],
})
export class CampaignsModule {}
