import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { CentralGeographyController } from './central-geography.controller';
import { CentralGeographyService } from './central-geography.service';

@Module({
  imports: [PrismaModule],
  controllers: [CentralGeographyController],
  providers: [CentralGeographyService],
  exports: [CentralGeographyService],
})
export class CentralGeographyModule {}
