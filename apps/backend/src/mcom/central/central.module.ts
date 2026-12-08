import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module';
import { CentralGeographyModule } from '../geography/central-geography.module';
import { McomCentralService } from './central.service';
import { BusinessLocationSyncService } from './business-location-sync.service';
import { McomSsoController } from './central.controller';
import { CentralMediaController } from './central-media.controller';

@Module({
  imports: [
    PrismaModule,
    CentralGeographyModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [McomSsoController, CentralMediaController],
  providers: [McomCentralService, BusinessLocationSyncService],
  exports: [McomCentralService, BusinessLocationSyncService],
})
export class McomCentralModule {}
