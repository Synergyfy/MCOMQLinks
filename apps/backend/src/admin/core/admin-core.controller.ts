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
import { BusinessLocationSyncService } from '../../mcom/central/business-location-sync.service';
import { AdminCoreService } from './admin-core.service';
import { AdminUpdateBusinessDto } from './dto/admin-core.dto';

@ApiTags('Admin Core')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCoreController {
  constructor(
    private readonly admin: AdminCoreService,
    private readonly locationSync: BusinessLocationSyncService,
  ) {}

  // Businesses --------------------------------------------------------------

  @Get('businesses')
  listBusinesses(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.admin.listBusinesses(search, status);
  }

  @Post('businesses/location-sync')
  syncBusinessLocations(
    @Body() body: { force?: boolean; limit?: number } = {},
  ) {
    return this.locationSync.syncStaleBusinesses({
      force: Boolean(body.force),
      limit: body.limit,
    });
  }

  @Get('businesses/:id')
  getBusiness(@Param('id') id: string) {
    return this.admin.getBusiness(id);
  }

  @Patch('businesses/:id')
  updateBusiness(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AdminUpdateBusinessDto,
  ) {
    return this.admin.updateBusiness(user, id, dto);
  }

  @Post('businesses/:id/sync-central')
  syncBusinessFromCentral(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.admin.syncBusinessFromCentral(user, id);
  }

  // Approvals ---------------------------------------------------------------

  @Get('approvals')
  listApprovals(@Query('status') status?: string) {
    return this.admin.listApprovals(status);
  }
}
