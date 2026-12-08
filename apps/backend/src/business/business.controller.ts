import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { BusinessService } from './business.service';
import { UpdateBusinessProfileDto } from './dto/business.dto';

@ApiTags('Business Core')
@ApiBearerAuth()
@Controller('businesses/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  @Get()
  getMe(@GetUser() user: AuthenticatedUser) {
    return this.business.getMe(user);
  }

  @Patch()
  updateMe(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: UpdateBusinessProfileDto,
  ) {
    return this.business.updateMe(user, dto);
  }

  @Post('sync-from-central')
  syncFromCentral(@GetUser() user: AuthenticatedUser) {
    return this.business.syncFromCentral(user);
  }
}
