import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './audit.service';
import { BusinessScopeService } from './business-scope.service';
import { LegacyOfferProjectionService } from './legacy-offer-projection.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    AuditService,
    BusinessScopeService,
    LegacyOfferProjectionService,
  ],
  exports: [
    AuditService,
    BusinessScopeService,
    LegacyOfferProjectionService,
  ],
})
export class CommonModule {}
