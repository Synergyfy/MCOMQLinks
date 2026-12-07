import { Module } from '@nestjs/common';
import { SupportModule } from '../../dashboard/support/support.module';
import { AdminSupportController } from './admin-support.controller';

@Module({
  imports: [SupportModule],
  controllers: [AdminSupportController],
})
export class AdminSupportModule {}
