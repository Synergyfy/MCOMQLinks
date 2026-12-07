import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { PrismaModule } from '../prisma/prisma.module';
import { MerchantsModule } from './merchants/merchants.module';
import { SeasonsModule } from './seasons/seasons.module';
import { IdentityModule } from './identity/identity.module';
import { HealthModule } from './health/health.module';
import { AdminPlansModule } from './plans/admin-plans.module';
import { PromoModule } from './promo/promo.module';
import { AdminCoreModule } from './core/admin-core.module';
import { RotatorsModule } from './rotators/rotators.module';

@Module({
  imports: [
    PrismaModule,
    MerchantsModule,
    SeasonsModule,
    IdentityModule,
    HealthModule,
    AdminPlansModule,
    PromoModule,
    AdminCoreModule,
    RotatorsModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

