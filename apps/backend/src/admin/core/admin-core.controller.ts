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
import { AdminCoreService } from './admin-core.service';
import {
  AdminUpdateBusinessDto,
  PausePromotionDto,
  ReviewDecisionDto,
} from './dto/admin-core.dto';

@ApiTags('Admin Core')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCoreController {
  constructor(private readonly admin: AdminCoreService) {}

  // Businesses --------------------------------------------------------------

  @Get('businesses')
  listBusinesses(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.admin.listBusinesses(search, status);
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

  // Catalog -----------------------------------------------------------------

  @Get('products')
  listProducts(@Query('status') status?: string) {
    return this.admin.listProducts(status);
  }

  @Patch('products/:id/status')
  setProductStatus(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.admin.setProductStatus(user, id, dto.status);
  }

  @Get('services')
  listServices(@Query('status') status?: string) {
    return this.admin.listServices(status);
  }

  @Patch('services/:id/status')
  setServiceStatus(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.admin.setServiceStatus(user, id, dto.status);
  }

  // Promotions and approvals ------------------------------------------------

  @Get('promotions')
  listPromotions(
    @Query('status') status?: string,
    @Query('businessId') businessId?: string,
  ) {
    return this.admin.listPromotions(status, businessId);
  }

  @Post('promotions/:id/decision')
  decidePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.admin.decidePromotion(user, id, dto);
  }

  @Post('promotions/:id/pause')
  pausePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: PausePromotionDto,
  ) {
    return this.admin.pausePromotion(user, id, dto.reason);
  }

  @Post('promotions/:id/resume')
  resumePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.admin.resumePromotion(user, id);
  }

  @Post('promotions/:id/archive')
  archivePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: PausePromotionDto,
  ) {
    return this.admin.archivePromotion(user, id, dto.reason);
  }

  @Get('approvals')
  listApprovals(@Query('status') status?: string) {
    return this.admin.listApprovals(status);
  }

  // Campaign requests -------------------------------------------------------

  @Get('campaign-requests')
  listCampaignRequests(@Query('status') status?: string) {
    return this.admin.listCampaignRequests(status);
  }

  @Post('campaign-requests/:id/decision')
  decideCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.admin.decideCampaignRequest(user, id, dto);
  }

  // Audit -------------------------------------------------------------------

  @Get('audit-logs')
  listAuditLogs(
    @Query('businessId') businessId?: string,
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
  ) {
    return this.admin.listAuditLogs(
      businessId,
      entityType,
      limit ? Number(limit) : 200,
    );
  }
}
