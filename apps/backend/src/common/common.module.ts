import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './audit.service';
import { BusinessScopeService } from './business-scope.service';
import { CustomerScopeService } from './customer-scope.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    AuditService,
    BusinessScopeService,
    CustomerScopeService,
  ],
  exports: [
    AuditService,
    BusinessScopeService,
    CustomerScopeService,
  ],
})
export class CommonModule {}
