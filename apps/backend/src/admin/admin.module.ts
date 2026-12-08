import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminPlansModule } from './plans/admin-plans.module';
import { AdminCoreModule } from './core/admin-core.module';
import { RotatorsModule } from './rotators/rotators.module';

@Module({
  imports: [PrismaModule, AdminPlansModule, AdminCoreModule, RotatorsModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}

