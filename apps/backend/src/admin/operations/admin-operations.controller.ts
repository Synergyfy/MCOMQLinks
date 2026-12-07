import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { GetUser } from '../../auth/get-user.decorator';
import type { AuthenticatedUser } from '../../common/access-control';
import { AdminOperationsService } from './admin-operations.service';

@ApiTags('Admin Operations')
@ApiBearerAuth()
@Controller('admin/operations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminOperationsController {
  constructor(private readonly operations: AdminOperationsService) {}

  @Get('alerts')
  alerts() {
    return this.operations.getAlerts();
  }

  @Get('reminders')
  preview() {
    return this.operations.previewReminders();
  }

  @Post('reminders/run')
  run(@GetUser() user: AuthenticatedUser) {
    return this.operations.runReminders(user);
  }
}
