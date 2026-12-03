import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { StorefrontModule } from '../storefront/storefront.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { GroupsService } from './groups.service';
import { BrandsService } from './brands.service';
import { CampaignsService } from './campaigns.service';
import {
  AdminBrandsController,
  AdminCampaignRequestsController,
  AdminCampaignsController,
  AdminGroupsController,
  BusinessCampaignsController,
} from './campaigns.controller';

@Module({
  imports: [PrismaModule, CommonModule, StorefrontModule, NotificationsModule],
  controllers: [
    AdminGroupsController,
    AdminCampaignsController,
    AdminCampaignRequestsController,
    AdminBrandsController,
    BusinessCampaignsController,
  ],
  providers: [GroupsService, BrandsService, CampaignsService],
  exports: [GroupsService, BrandsService, CampaignsService],
})
export class CampaignsModule {}
