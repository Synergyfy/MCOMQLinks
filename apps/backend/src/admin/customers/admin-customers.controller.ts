import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { GetUser } from '../../auth/get-user.decorator';
import type { AuthenticatedUser } from '../../common/access-control';
import { AdminCustomersService } from './admin-customers.service';
import { CustomerDataService } from '../../customer/customer-data.service';
import { CustomerCouponsService } from '../../customer/customer-coupons.service';

class UpdateCustomerStatusDto {
  @IsIn(['active', 'suspended'])
  status: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

class VoidRedemptionDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

@ApiTags('Admin Customers')
@ApiBearerAuth()
@Controller('admin/customers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCustomersController {
  constructor(
    private readonly customers: AdminCustomersService,
    private readonly data: CustomerDataService,
    private readonly coupons: CustomerCouponsService,
  ) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.customers.list({
      search,
      status,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('summary')
  summary() {
    return this.customers.dashboardCounts();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.customers.get(id);
  }

  @Patch(':id/status')
  setStatus(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerStatusDto,
  ) {
    return this.customers.setStatus(user, id, dto.status, dto.reason);
  }

  @Post(':id/export')
  export(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.data.exportForCustomerId(id, user);
  }

  @Delete(':id')
  remove(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.data.adminDeleteCustomer(user, id, body?.reason);
  }

  @Post('redemptions/:id/void')
  voidRedemption(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: VoidRedemptionDto,
  ) {
    return this.coupons.voidRedemption(user, id, dto.reason);
  }
}
