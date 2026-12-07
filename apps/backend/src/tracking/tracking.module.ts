import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TrackingService } from './tracking.service';
import { PublicTrackingController } from './tracking.controller';

@Module({
  imports: [PrismaModule],
  controllers: [PublicTrackingController],
  providers: [TrackingService],
  exports: [TrackingService],
})
export class TrackingModule {}
