import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CommonModule } from '../../common/common.module';
import { StorefrontModule } from '../../storefront/storefront.module';
import { AdminCoreController } from './admin-core.controller';
import { AdminCoreService } from './admin-core.service';

@Module({
  imports: [PrismaModule, CommonModule, StorefrontModule],
  controllers: [AdminCoreController],
  providers: [AdminCoreService],
  exports: [AdminCoreService],
})
export class AdminCoreModule {}
