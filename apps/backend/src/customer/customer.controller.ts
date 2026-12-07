import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { CustomerService } from './customer.service';
import { CustomerCouponsService } from './customer-coupons.service';
import { CustomerDataService } from './customer-data.service';
import {
  DeleteCustomerAccountDto,
  RedeemCouponDto,
  UpdateCustomerConsentDto,
  UpdateCustomerProfileDto,
} from './customer.dto';

@ApiTags('Customer')
@ApiBearerAuth()
@Controller('customer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class CustomerController {
  constructor(
    private readonly customer: CustomerService,
    private readonly coupons: CustomerCouponsService,
    private readonly data: CustomerDataService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Current customer profile and counts' })
  me(@GetUser() user: AuthenticatedUser) {
    return this.customer.getMe(user);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update the current customer profile' })
  updateMe(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: UpdateCustomerProfileDto,
  ) {
    return this.customer.updateMe(user, dto);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Customer dashboard summary' })
  dashboard(@GetUser() user: AuthenticatedUser) {
    return this.customer.getDashboard(user);
  }

  @Get('discover')
  @ApiOperation({ summary: 'Public offers with saved/followed flags' })
  discover(
    @GetUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.customer.discover(
      user,
      page ? Number(page) : undefined,
      pageSize ? Number(pageSize) : undefined,
    );
  }

  @Get('saved-offers')
  savedOffers(
    @GetUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.customer.savedOffers(
      user,
      page ? Number(page) : undefined,
      pageSize ? Number(pageSize) : undefined,
    );
  }

  @Get('offers/:promotionalItemId/state')
  offerState(
    @GetUser() user: AuthenticatedUser,
    @Param('promotionalItemId') promotionalItemId: string,
  ) {
    return this.customer.getOfferState(user, promotionalItemId);
  }

  @Post('saved-offers/:promotionalItemId')
  saveOffer(
    @GetUser() user: AuthenticatedUser,
    @Param('promotionalItemId') promotionalItemId: string,
  ) {
    return this.customer.saveOffer(user, promotionalItemId);
  }

  @Delete('saved-offers/:promotionalItemId')
  unsaveOffer(
    @GetUser() user: AuthenticatedUser,
    @Param('promotionalItemId') promotionalItemId: string,
  ) {
    return this.customer.unsaveOffer(user, promotionalItemId);
  }

  @Get('follows')
  follows(@GetUser() user: AuthenticatedUser) {
    return this.customer.follows(user);
  }

  @Post('follows/businesses/:businessId')
  followBusiness(
    @GetUser() user: AuthenticatedUser,
    @Param('businessId') businessId: string,
  ) {
    return this.customer.followBusiness(user, businessId);
  }

  @Delete('follows/businesses/:businessId')
  unfollowBusiness(
    @GetUser() user: AuthenticatedUser,
    @Param('businessId') businessId: string,
  ) {
    return this.customer.unfollowBusiness(user, businessId);
  }

  @Post('follows/groups/:groupId')
  followGroup(
    @GetUser() user: AuthenticatedUser,
    @Param('groupId') groupId: string,
  ) {
    return this.customer.followGroup(user, groupId);
  }

  @Delete('follows/groups/:groupId')
  unfollowGroup(
    @GetUser() user: AuthenticatedUser,
    @Param('groupId') groupId: string,
  ) {
    return this.customer.unfollowGroup(user, groupId);
  }

  @Get('coupons')
  wallet(@GetUser() user: AuthenticatedUser) {
    return this.coupons.getWallet(user);
  }

  @Post('coupons/:couponId/redeem')
  @Throttle({ default: { limit: 20, ttl: 60_000, blockDuration: 120_000 } })
  redeem(
    @GetUser() user: AuthenticatedUser,
    @Param('couponId') couponId: string,
    @Body() dto: RedeemCouponDto,
  ) {
    return this.coupons.redeem(user, couponId, dto);
  }

  @Get('redemptions')
  redemptions(@GetUser() user: AuthenticatedUser) {
    return this.coupons.listRedemptions(user);
  }

  @Get('activity')
  activity(
    @GetUser() user: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.customer.activity(
      user,
      page ? Number(page) : undefined,
      pageSize ? Number(pageSize) : undefined,
    );
  }

  @Get('consent')
  consent(@GetUser() user: AuthenticatedUser) {
    return this.customer.getConsent(user);
  }

  @Put('consent')
  updateConsent(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: UpdateCustomerConsentDto,
  ) {
    return this.customer.updateConsent(user, dto);
  }

  @Get('data-export')
  exportData(@GetUser() user: AuthenticatedUser) {
    return this.data.export(user);
  }

  @Delete('me')
  deleteAccount(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: DeleteCustomerAccountDto,
  ) {
    return this.data.deleteAccount(user, dto.confirm);
  }
}
