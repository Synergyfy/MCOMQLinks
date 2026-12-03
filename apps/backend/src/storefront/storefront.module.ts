import { Module } from '@nestjs/common';
import { StorefrontController } from './storefront.controller';
import { StorefrontService } from './storefront.service';
import { PrismaModule } from '../prisma/prisma.module';
import { TrackingModule } from '../tracking/tracking.module';
import { RotatorCacheService } from './rotator/rotator-cache.service';
import { RotatorService } from './rotator/rotator.service';
import { HighStreetController } from './rotator/high-street.controller';
import {
  BrandStorefrontController,
  BusinessCampaignStorefrontController,
  GroupStorefrontController,
} from './rotator/campaign-storefront.controller';

@Module({
  imports: [PrismaModule, TrackingModule],
  controllers: [
    StorefrontController,
    HighStreetController,
    GroupStorefrontController,
    BusinessCampaignStorefrontController,
    BrandStorefrontController,
  ],
  providers: [StorefrontService, RotatorService, RotatorCacheService],
  exports: [StorefrontService, RotatorService, RotatorCacheService],
})
export class StorefrontModule {}
