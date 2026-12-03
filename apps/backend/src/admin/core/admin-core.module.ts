import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CommonModule } from '../../common/common.module';
import { AdminCoreController } from './admin-core.controller';
import { AdminCoreService } from './admin-core.service';

@Module({
  imports: [PrismaModule, CommonModule],
  controllers: [AdminCoreController],
  providers: [AdminCoreService],
  exports: [AdminCoreService],
})
export class AdminCoreModule {}
