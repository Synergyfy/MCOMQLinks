import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './audit.service';
import { BusinessScopeService } from './business-scope.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [AuditService, BusinessScopeService],
  exports: [AuditService, BusinessScopeService],
})
export class CommonModule {}
