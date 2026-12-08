import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { TrackingModule } from '../tracking/tracking.module';
import { PurchaseModule } from '../mcom/purchase/purchase.module';
import { ReportingService } from './reporting.service';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { BusinessAnalyticsController } from './business-analytics.controller';

@Module({
  imports: [PrismaModule, CommonModule, TrackingModule, PurchaseModule],
  controllers: [AdminAnalyticsController, BusinessAnalyticsController],
  providers: [ReportingService],
  exports: [ReportingService],
})
export class ReportingModule {}
