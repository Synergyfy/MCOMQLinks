import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { TrackingModule } from '../tracking/tracking.module';
import { PurchaseModule } from '../mcom/purchase/purchase.module';
import { QrService } from './qr.service';
import { PublicQrController } from './public-qr.controller';

@Module({
  imports: [PrismaModule, CommonModule, TrackingModule, PurchaseModule],
  controllers: [PublicQrController],
  providers: [QrService],
  exports: [QrService],
})
export class QrModule {}
