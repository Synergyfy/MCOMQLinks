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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { QrService } from './qr.service';
import {
  ChangeQrDestinationDto,
  CreateQrCodeDto,
  QrLifecycleDto,
  QrListQueryDto,
  UpdateQrCodeDto,
} from './qr.dto';

@ApiTags('Admin QR Codes')
@ApiBearerAuth()
@Controller('admin/qr-codes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminQrController {
  constructor(private readonly qr: QrService) {}

  @Get()
  @ApiOperation({ summary: 'List managed QR codes' })
  list(@Query() query: QrListQueryDto) {
    return this.qr.list(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a managed QR code' })
  create(@GetUser() user: AuthenticatedUser, @Body() dto: CreateQrCodeDto) {
    return this.qr.create(user, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a managed QR code' })
  get(@Param('id') id: string) {
    return this.qr.get(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update QR label or business assignment' })
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateQrCodeDto,
  ) {
    return this.qr.update(user, id, dto);
  }

  @Post(':id/destination')
  @ApiOperation({ summary: 'Change the QR destination and create a new version' })
  changeDestination(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ChangeQrDestinationDto,
  ) {
    return this.qr.changeDestination(user, id, dto);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate a QR code' })
  activate(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.qr.activate(user, id);
  }

  @Post(':id/pause')
  @ApiOperation({ summary: 'Pause a QR code' })
  pause(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: QrLifecycleDto,
  ) {
    return this.qr.pause(user, id, dto);
  }

  @Post(':id/resume')
  @ApiOperation({ summary: 'Resume a paused QR code' })
  resume(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.qr.resume(user, id);
  }

  @Post(':id/retire')
  @ApiOperation({ summary: 'Retire a QR code' })
  retire(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: QrLifecycleDto,
  ) {
    return this.qr.retire(user, id, dto);
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Test the current QR destination without a scan' })
  test(@Param('id') id: string) {
    return this.qr.test(id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Destination versions and audit history' })
  history(@Param('id') id: string) {
    return this.qr.history(id);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'QR code scan and engagement statistics' })
  stats(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.qr.stats(id, from, to);
  }
}
