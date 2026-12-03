import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AnalyticsModule } from './dashboard/analytics/analytics.module';
import { PrismaModule } from './prisma/prisma.module';
import { OffersModule } from './dashboard/offers/offers.module';
import { SupportModule } from './dashboard/support/support.module';
import { SettingsModule } from './dashboard/settings/settings.module';
import { StorefrontModule } from './storefront/storefront.module';
import { AdminModule } from './admin/admin.module';

import { McomModule } from './mcom/mcom.module';
import { CommonModule } from './common/common.module';
import { NotificationsModule } from './notifications/notifications.module';
import { BusinessModule } from './business/business.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { TrackingModule } from './tracking/tracking.module';
import { QrModule } from './qr/qr.module';
import { ReportingModule } from './analytics/reporting.module';
import { CustomerModule } from './customer/customer.module';
import { BusinessAuditModule } from './dashboard/audit/business-audit.module';
import { AdminCustomersModule } from './admin/customers/admin-customers.module';
import { AdminSupportModule } from './admin/support/admin-support.module';
import { AdminOperationsModule } from './admin/operations/admin-operations.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60000, limit: 120 },
    ]),
    PrismaModule,
    CommonModule,
    NotificationsModule,
    AuthModule,
    DashboardModule,
    AnalyticsModule,
    OffersModule,
    SupportModule,
    SettingsModule,
    StorefrontModule,
    AdminModule,
    McomModule,
    BusinessModule,
    CampaignsModule,
    TrackingModule,
    QrModule,
    ReportingModule,
    CustomerModule,
    BusinessAuditModule,
    AdminCustomersModule,
    AdminSupportModule,
    AdminOperationsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
