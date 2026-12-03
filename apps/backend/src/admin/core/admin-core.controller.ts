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
  CreateAssignmentDto,
  CreateTaskDto,
  ReviewDecisionDto,
  ReviewTaskDto,
  UpdateAssignmentDto,
  UpdateTaskDto,
} from './dto/admin-core.dto';

@ApiTags('Admin Core')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCoreController {
  constructor(private readonly admin: AdminCoreService) {}

  // Businesses --------------------------------------------------------------

  @Get('users')
  listUsers(@Query('role') role?: string) {
    return this.admin.listUsers(role);
  }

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

  // Assignments -------------------------------------------------------------

  @Get('assignments')
  listAssignments(@Query('businessId') businessId?: string) {
    return this.admin.listAssignments(businessId);
  }

  @Post('assignments')
  createAssignment(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateAssignmentDto,
  ) {
    return this.admin.createAssignment(user, dto);
  }

  @Patch('assignments/:id')
  updateAssignment(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.admin.updateAssignment(user, id, dto);
  }

  // Tasks -------------------------------------------------------------------

  @Get('tasks')
  listTasks(
    @Query('status') status?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('businessId') businessId?: string,
  ) {
    return this.admin.listTasks(status, assignedToId, businessId);
  }

  @Post('tasks')
  createTask(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateTaskDto,
  ) {
    return this.admin.createTask(user, dto);
  }

  @Patch('tasks/:id')
  updateTask(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.admin.updateTask(user, id, dto);
  }

  @Post('tasks/:id/review')
  reviewTask(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ReviewTaskDto,
  ) {
    return this.admin.reviewTask(user, id, dto);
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
