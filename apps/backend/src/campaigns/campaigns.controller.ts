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
import { CAMPAIGN_TYPE } from '../common/domain.constants';
import { GroupsService } from './groups.service';
import { BrandsService } from './brands.service';
import { CampaignsService } from './campaigns.service';
import {
  AddCampaignParticipantsDto,
  AddCampaignTargetDto,
  AddGroupMembersDto,
  ConfigureCampaignRequestDto,
  CreateBrandDto,
  CreateBrandItemDto,
  CreateCampaignDto,
  CreateGroupDto,
  NominateGroupItemDto,
  PlaceCampaignItemDto,
  ReorderGroupCampaignsDto,
  UpdateBrandDto,
  UpdateBrandItemDto,
  UpdateCampaignDto,
  UpdateCampaignParticipantDto,
  UpdateGroupDto,
  UpdateGroupMembershipDto,
} from './dto/campaign.dto';

@ApiTags('Admin: Groups')
@ApiBearerAuth()
@Controller('admin/groups')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminGroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly campaigns: CampaignsService,
  ) {}

  @Get()
  list(@Query('search') search?: string, @Query('status') status?: string) {
    return this.groups.list(search, status);
  }

  @Post()
  create(@GetUser() user: AuthenticatedUser, @Body() dto: CreateGroupDto) {
    return this.groups.create(user, dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.groups.get(id);
  }

  @Patch(':id')
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.groups.update(user, id, dto);
  }

  @Post(':id/archive')
  archive(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.groups.archive(user, id);
  }

  @Get(':id/eligible-content')
  eligibleContent(@Param('id') id: string) {
    return this.groups.eligibleContent(id);
  }

  @Post(':id/members')
  addMembers(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddGroupMembersDto,
  ) {
    return this.groups.addMembers(user, id, dto);
  }

  @Patch(':id/members/:membershipId')
  updateMembership(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('membershipId') membershipId: string,
    @Body() dto: UpdateGroupMembershipDto,
  ) {
    return this.groups.updateMembership(user, id, membershipId, dto);
  }

  @Post(':id/campaigns')
  createCampaign(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.campaigns.create(user, {
      ...dto,
      campaignType: CAMPAIGN_TYPE.GROUP,
      groupId: id,
      businessId: undefined,
      brandId: undefined,
    });
  }

  @Patch(':id/campaigns/order')
  @ApiOperation({ summary: 'Reorder a group campaign hierarchy' })
  reorderCampaigns(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReorderGroupCampaignsDto,
  ) {
    return this.campaigns.reorderGroupCampaigns(user, id, dto.campaignIds);
  }

  @Post(':id/campaigns/:campaignId/master')
  @ApiOperation({ summary: 'Make a campaign the master for this group' })
  makeMasterCampaign(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('campaignId') campaignId: string,
  ) {
    return this.campaigns.makeGroupCampaignMaster(user, id, campaignId);
  }
}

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
    @Query('campaignType') campaignType?: string,
    @Query('status') status?: string,
    @Query('groupId') groupId?: string,
    @Query('businessId') businessId?: string,
    @Query('brandId') brandId?: string,
  ) {
    return this.campaigns.list({
      campaignType,
      status,
      groupId,
      businessId,
      brandId,
    });
  }

  @Post()
  create(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.campaigns.create(user, dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.campaigns.get(id);
  }

  @Patch(':id')
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.campaigns.update(user, id, dto);
  }

  @Get(':id/eligible-content')
  eligibleContent(@Param('id') id: string) {
    return this.campaigns.eligibleContent(id);
  }

  @Post(':id/participants')
  addParticipants(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddCampaignParticipantsDto,
  ) {
    return this.campaigns.addParticipants(user, id, dto);
  }

  @Patch(':id/participants/:participantId')
  updateParticipant(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('participantId') participantId: string,
    @Body() dto: UpdateCampaignParticipantDto,
  ) {
    return this.campaigns.updateParticipant(
      user,
      id,
      participantId,
      dto,
    );
  }

  @Delete(':id/participants/:participantId')
  removeParticipant(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('participantId') participantId: string,
  ) {
    return this.campaigns.removeParticipant(user, id, participantId);
  }

  @Get(':id/targets')
  async targets(@Param('id') id: string) {
    return (await this.campaigns.get(id)).targets;
  }

  @Post(':id/targets')
  addTarget(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddCampaignTargetDto,
  ) {
    return this.campaigns.addTarget(user, id, dto);
  }

  @Delete(':id/targets/:targetId')
  removeTarget(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('targetId') targetId: string,
  ) {
    return this.campaigns.removeTarget(user, id, targetId);
  }

  @Post(':id/placements')
  placeItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: PlaceCampaignItemDto,
  ) {
    return this.campaigns.placeItemInRotator(
      user,
      id,
      dto.rotatorId,
      dto.promotionalItemId,
    );
  }

  @Post(':id/activate')
  activate(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.activate(user, id);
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
    return this.campaigns.cancel(user, id);
  }

  @Post(':id/preview')
  preview(
    @Param('id') id: string,
    @Body() body: { count?: number; strategy?: string },
  ) {
    return this.campaigns.previewCampaign(id, body?.count, body?.strategy);
  }

  @Post(':id/fallback-test')
  fallback(@Param('id') id: string) {
    return this.campaigns.testFallback(id);
  }

  @Get(':id/performance')
  performance(@Param('id') id: string) {
    return this.campaigns.performance(id);
  }
}

@ApiTags('Admin: Campaign Requests')
@ApiBearerAuth()
@Controller('admin/campaign-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCampaignRequestsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Post(':id/configure')
  configure(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ConfigureCampaignRequestDto,
  ) {
    return this.campaigns.configureFromRequest(user, id, dto);
  }
}

@ApiTags('Admin: Brands')
@ApiBearerAuth()
@Controller('admin/brands')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminBrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  list(@Query('search') search?: string, @Query('status') status?: string) {
    return this.brands.list(search, status);
  }

  @Post()
  create(@GetUser() user: AuthenticatedUser, @Body() dto: CreateBrandDto) {
    return this.brands.create(user, dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.brands.get(id);
  }

  @Patch(':id')
  update(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateBrandDto,
  ) {
    return this.brands.update(user, id, dto);
  }

  @Post(':id/archive')
  archive(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.brands.archive(user, id);
  }

  @Get(':id/items')
  listItems(@Param('id') id: string) {
    return this.brands.listItems(id);
  }

  @Post(':id/items')
  createItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateBrandItemDto,
  ) {
    return this.brands.createItem(user, id, dto);
  }

  @Patch(':id/items/:itemId')
  updateItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateBrandItemDto,
  ) {
    return this.brands.updateItem(user, id, itemId, dto);
  }

  @Delete(':id/items/:itemId')
  archiveItem(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.brands.archiveItem(user, id, itemId);
  }
}

@ApiTags('Business: Groups and Campaigns')
@ApiBearerAuth()
@Controller('businesses/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
export class BusinessCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get('groups')
  groups(@GetUser() user: AuthenticatedUser) {
    return this.campaigns.getBusinessGroups(user);
  }

  @Post('groups/:groupId/nominations')
  nominate(
    @GetUser() user: AuthenticatedUser,
    @Param('groupId') groupId: string,
    @Body() dto: NominateGroupItemDto,
  ) {
    return this.campaigns.nominateGroupItem(user, groupId, dto);
  }

  @Delete('groups/:groupId/nominations/:participantId')
  withdraw(
    @GetUser() user: AuthenticatedUser,
    @Param('groupId') groupId: string,
    @Param('participantId') participantId: string,
  ) {
    return this.campaigns.withdrawGroupNomination(
      user,
      groupId,
      participantId,
    );
  }

  @Get('campaigns')
  list(@GetUser() user: AuthenticatedUser) {
    return this.campaigns.getBusinessCampaigns(user);
  }

  @Get('campaigns/:id')
  get(@GetUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.getBusinessCampaign(user, id);
  }
}
