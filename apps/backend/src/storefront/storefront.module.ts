import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TrackingModule } from '../tracking/tracking.module';
import { RotatorCacheService } from './rotator/rotator-cache.service';
import { RotatorService } from './rotator/rotator.service';
import { HighStreetController } from './rotator/high-street.controller';

@Module({
  imports: [PrismaModule, TrackingModule],
  controllers: [HighStreetController],
  providers: [RotatorService, RotatorCacheService],
  exports: [RotatorService, RotatorCacheService],
})
export class StorefrontModule {}
