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
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SupportService } from './support.service';
import {
  CreateSupportMessageDto,
  CreateSupportReplyDto,
  CreateSupportThreadDto,
  SupportMessageDto,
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

  @Get('messages')
  @ApiOperation({ summary: 'Get all legacy support messages for the current user' })
  @ApiResponse({ status: 200, type: [SupportMessageDto] })
  async getMessages(
    @GetUser('id') userId: string,
  ): Promise<SupportMessageDto[]> {
    return this.supportService.getMessages(userId);
  }

  @Post('messages')
  @ApiOperation({ summary: 'Send a legacy support message' })
  @ApiResponse({ status: 201, type: SupportMessageDto })
  async createMessage(
    @GetUser('id') userId: string,
    @Body() createMessageDto: CreateSupportMessageDto,
  ): Promise<SupportMessageDto> {
    return this.supportService.createMessage(createMessageDto, userId);
  }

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
