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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { GroupsService } from './groups.service';
import { CampaignsService } from './campaigns.service';
import {
  BulkApproveCampaignsDto,
  CampaignDecisionDto,
  CreateCampaignDto,
  UpdateCampaignDto,
} from './dto/campaign.dto';

@ApiTags('Public Groups')
@Controller('public/groups')
export class PublicGroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  @ApiOperation({ summary: 'List active public groups' })
  list() {
    return this.groups.listPublic();
  }
}

@ApiTags('Admin: Campaigns')
@ApiBearerAuth()
@Controller('admin/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  list(
    @Query('status') status?: string,
    @Query('placement') placement?: string,
    @Query('contentType') contentType?: string,
    @Query('businessId') businessId?: string,
    @Query('highStreetId') highStreetId?: string,
    @Query('search') search?: string,
  ) {
    return this.campaigns.list({
      status,
      placement,
      contentType,
      businessId,
      highStreetId,
      search,
    });
  }

  @Get('locations')
  locationTree() {
    return this.campaigns.getHighStreetLocationTree();
  }

  @Get('locations/:highStreetId')
  locationDetail(@Param('highStreetId') highStreetId: string) {
    return this.campaigns.getHighStreetLocationDetail(highStreetId);
  }

  @Get('locations/:highStreetId/share')
  highStreetShare(
    @GetUser() user: AuthenticatedUser,
    @Param('highStreetId') highStreetId: string,
  ) {
    return this.campaigns.getHighStreetShare(user, highStreetId);
  }

  @Post('bulk-approve')
  bulkApprove(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: BulkApproveCampaignsDto,
  ) {
    return this.campaigns.bulkApproveHighStreetCampaigns(user, dto);
  }

  @Post()
  create(
    @GetUser() user: AuthenticatedUser,
    @Body() body: CreateCampaignDto & { businessId: string },
  ) {
    return this.campaigns.createForBusiness(user, body, body.businessId);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.campaigns.getAdminCampaign(id);
  }

  @Patch(':id')
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.campaigns.updateByAdmin(user, id, dto);
  }

  @Post(':id/approve')
  approve(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CampaignDecisionDto,
  ) {
    return this.campaigns.approve(user, id, dto);
  }

  @Post(':id/reject')
  reject(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CampaignDecisionDto,
  ) {
    return this.campaigns.reject(user, id, dto);
  }

  @Post(':id/request-changes')
  requestChanges(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CampaignDecisionDto,
  ) {
    return this.campaigns.requestChanges(user, id, dto);
  }

  @Post(':id/pause')
  pause(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.campaigns.pause(user, id, body?.reason);
  }

  @Post(':id/resume')
  resume(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.resume(user, id);
  }

  @Post(':id/complete')
  complete(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.complete(user, id);
  }

  @Post(':id/cancel')
  cancel(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.cancelByAdmin(user, id);
  }
}

@ApiTags('Business: Campaigns')
@ApiBearerAuth()
@Controller('businesses/me/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
export class BusinessCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  list(@GetUser() user: AuthenticatedUser) {
    return this.campaigns.getBusinessCampaigns(user);
  }

  @Get('eligible-for-collection')
  eligible(@GetUser() user: AuthenticatedUser) {
    return this.campaigns.getEligibleCollectionCampaigns(user);
  }

  @Post()
  create(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.campaigns.createBusinessCampaign(user, dto);
  }

  @Get(':id')
  get(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.getBusinessCampaign(user, id);
  }

  @Patch(':id')
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.campaigns.updateBusinessCampaign(user, id, dto);
  }

  @Get(':id/preview')
  preview(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.previewBusinessCampaign(user, id);
  }

  @Get(':id/qr')
  qr(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.getBusinessCampaignQr(user, id);
  }

  @Post(':id/cancel')
  cancel(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.cancelBusinessCampaign(user, id);
  }
}
