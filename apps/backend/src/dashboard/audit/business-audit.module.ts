import { Module } from '@nestjs/common';
import { BusinessAuditController } from './business-audit.controller';
import { BusinessAuditService } from './business-audit.service';

@Module({
  controllers: [BusinessAuditController],
  providers: [BusinessAuditService],
  exports: [BusinessAuditService],
})
export class BusinessAuditModule {}
