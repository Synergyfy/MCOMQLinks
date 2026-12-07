import { Module } from '@nestjs/common';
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
import { PublicOffersController } from './public-offers.controller';
import { PublicOffersService } from './public-offers.service';

@Module({
  imports: [PrismaModule, TrackingModule],
  controllers: [
    HighStreetController,
    GroupStorefrontController,
    BusinessCampaignStorefrontController,
    BrandStorefrontController,
    PublicOffersController,
  ],
  providers: [RotatorService, RotatorCacheService, PublicOffersService],
  exports: [RotatorService, RotatorCacheService, PublicOffersService],
})
export class StorefrontModule {}
