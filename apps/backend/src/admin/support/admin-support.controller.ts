import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { GetUser } from '../../auth/get-user.decorator';
import type { AuthenticatedUser } from '../../common/access-control';
import { SupportService } from '../../dashboard/support/support.service';
import {
  CreateSupportReplyDto,
  UpdateSupportThreadStatusDto,
} from '../../dashboard/support/dto/support.dto';

@ApiTags('Admin Support')
@ApiBearerAuth()
@Controller('admin/support')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get('threads')
  list(@Query('status') status?: string) {
    return this.support.adminListThreads(status);
  }

  @Get('threads/:id')
  get(@Param('id') id: string) {
    return this.support.adminGetThread(id);
  }

  @Post('threads/:id/messages')
  reply(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateSupportReplyDto,
  ) {
    return this.support.adminReply(user, id, dto);
  }

  @Patch('threads/:id/status')
  setStatus(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateSupportThreadStatusDto,
  ) {
    return this.support.adminSetStatus(user, id, dto);
  }
}
