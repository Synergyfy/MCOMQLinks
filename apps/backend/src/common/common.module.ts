import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './audit.service';
import { BusinessScopeService } from './business-scope.service';
import { CustomerScopeService } from './customer-scope.service';
import { LegacyOfferProjectionService } from './legacy-offer-projection.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    AuditService,
    BusinessScopeService,
    CustomerScopeService,
    LegacyOfferProjectionService,
  ],
  exports: [
    AuditService,
    BusinessScopeService,
    CustomerScopeService,
    LegacyOfferProjectionService,
  ],
})
export class CommonModule {}
