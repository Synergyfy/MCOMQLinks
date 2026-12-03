import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { AdminCoreService } from '../admin/core/admin-core.service';
import {
  ReviewTaskDto,
  SubmitTaskDto,
} from '../admin/core/dto/admin-core.dto';import { WorkspaceService } from './workspace.service';

@ApiTags('Agent / Account Manager Workspace')
@ApiBearerAuth()
@Controller('workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('AGENT', 'ACCOUNT_MANAGER', 'ADMIN')
export class WorkspaceController {
  constructor(
    private readonly workspace: WorkspaceService,
    private readonly tasks: AdminCoreService,
  ) {}

  @Get('businesses')
  listBusinesses(@GetUser() user: AuthenticatedUser) {
    return this.workspace.listBusinesses(user);
  }

  @Get('businesses/:id')
  getBusiness(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.workspace.getBusiness(user, id);
  }

  @Get('performance')
  performance(@GetUser() user: AuthenticatedUser) {
    return this.workspace.performance(user);
  }

  @Get('tasks')
  listTasks(
    @GetUser() user: AuthenticatedUser,
    @Query('status') status?: string,
  ) {
    return this.tasks.listWorkspaceTasks(user, status);
  }

  @Post('tasks/:id/accept')
  acceptTask(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.tasks.acceptTask(user, id);
  }

  @Post('tasks/:id/submit')
  submitTask(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SubmitTaskDto,
  ) {
    return this.tasks.submitTask(user, id, dto);
  }

  @Post('tasks/:id/review')
  reviewTask(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewTaskDto,
  ) {
    return this.tasks.reviewTask(user, id, dto);
  }
}
