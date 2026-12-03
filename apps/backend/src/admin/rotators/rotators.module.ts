import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CommonModule } from '../../common/common.module';
import { StorefrontModule } from '../../storefront/storefront.module';
import { RotatorsController } from './rotators.controller';
import { RotatorsService } from './rotators.service';

@Module({
  imports: [PrismaModule, CommonModule, StorefrontModule],
  controllers: [RotatorsController],
  providers: [RotatorsService],
  exports: [RotatorsService],
})
export class RotatorsModule {}
