import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import { ActiveSubscriptionGuard } from '../mcom/guards/active-subscription.guard';
import { RequireActiveSubscription } from '../mcom/decorators/subscription.decorators';
import type { AuthenticatedUser } from '../common/access-control';
import { QrService } from './qr.service';

@ApiTags('Business QR Codes')
@ApiBearerAuth()
@Controller('dashboard/qr-codes')
@UseGuards(JwtAuthGuard, RolesGuard, ActiveSubscriptionGuard)
@Roles('BUSINESS')
export class BusinessQrController {
  constructor(private readonly qr: QrService) {}

  @Get()
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'List QR codes visible to the business' })
  list(@GetUser() user: AuthenticatedUser) {
    return this.qr.listForBusiness(user);
  }

  @Get(':id')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Get a visible QR code' })
  get(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.qr.getForBusiness(user, id);
  }

  @Get(':id/stats')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Get statistics for a visible QR code' })
  stats(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.qr.statsForBusiness(user, id, from, to);
  }
}
