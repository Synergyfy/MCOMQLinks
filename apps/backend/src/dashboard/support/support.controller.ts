import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SupportService } from './support.service';
import {
  CreateSupportReplyDto,
  CreateSupportThreadDto,
} from './dto/support.dto';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { GetUser } from '../../auth/get-user.decorator';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import type { AuthenticatedUser } from '../../common/access-control';

@ApiTags('Support')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
@Controller('dashboard/support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('threads')
  @ApiOperation({ summary: 'List the business support threads' })
  listThreads(@GetUser() user: AuthenticatedUser) {
    return this.supportService.listBusinessThreads(user);
  }

  @Post('threads')
  @ApiOperation({ summary: 'Create a support thread' })
  createThread(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateSupportThreadDto,
  ) {
    return this.supportService.createBusinessThread(user, dto);
  }

  @Get('threads/:id')
  @ApiOperation({ summary: 'Get one business support thread' })
  getThread(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.supportService.getBusinessThread(user, id);
  }

  @Post('threads/:id/messages')
  @ApiOperation({ summary: 'Reply to a support thread' })
  reply(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateSupportReplyDto,
  ) {
    return this.supportService.addBusinessReply(user, id, dto);
  }

  @Patch('threads/:id/resolve')
  @ApiOperation({ summary: 'Mark a support thread resolved' })
  resolve(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.supportService.resolveBusinessThread(user, id);
  }
}
