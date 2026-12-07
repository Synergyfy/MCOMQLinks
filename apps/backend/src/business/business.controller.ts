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
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import type { AuthenticatedUser } from '../common/access-control';
import { BusinessService } from './business.service';
import {
  CreateCampaignRequestDto,
  CreateProductDto,
  CreatePromotionalItemDto,
  CreateServiceDto,
  ParticipationInterestDto,
  UpdateBusinessProfileDto,
  UpdateCampaignRequestDto,
  UpdateProductDto,
  UpdatePromotionalItemDto,
  UpdateServiceDto,
} from './dto/business.dto';

@ApiTags('Business Core')
@ApiBearerAuth()
@Controller('businesses/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  // Profile -----------------------------------------------------------------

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

  // Products ----------------------------------------------------------------

  @Get('products')
  listProducts(
    @GetUser() user: AuthenticatedUser,
    @Query('businessId') businessId?: string,
  ) {
    return this.business.listProducts(user, businessId);
  }

  @Post('products')
  createProduct(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateProductDto,
  ) {
    return this.business.createProduct(user, dto);
  }

  @Patch('products/:id')
  updateProduct(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.business.updateProduct(user, id, dto);
  }

  @Delete('products/:id')
  deleteProduct(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.deleteProduct(user, id);
  }

  // Services ----------------------------------------------------------------

  @Get('services')
  listServices(
    @GetUser() user: AuthenticatedUser,
    @Query('businessId') businessId?: string,
  ) {
    return this.business.listServices(user, businessId);
  }

  @Post('services')
  createService(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateServiceDto,
  ) {
    return this.business.createService(user, dto);
  }

  @Patch('services/:id')
  updateService(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.business.updateService(user, id, dto);
  }

  @Delete('services/:id')
  deleteService(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.deleteService(user, id);
  }

  // Promotions --------------------------------------------------------------

  @Get('promotions')
  listPromotions(
    @GetUser() user: AuthenticatedUser,
    @Query('businessId') businessId?: string,
    @Query('status') status?: string,
  ) {
    return this.business.listPromotions(user, businessId, status);
  }

  @Post('promotions')
  createPromotion(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreatePromotionalItemDto,
  ) {
    return this.business.createPromotion(user, dto);
  }

  @Get('promotions/:id')
  getPromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.getPromotion(user, id);
  }

  @Patch('promotions/:id')
  updatePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePromotionalItemDto,
  ) {
    return this.business.updatePromotion(user, id, dto);
  }

  @Delete('promotions/:id')
  deletePromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.deletePromotion(user, id);
  }

  @Post('promotions/:id/submit')
  submitPromotion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.submitPromotion(user, id);
  }

  @Get('promotions/:id/history')
  getPromotionHistory(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.getPromotionHistory(user, id);
  }

  @Post('promotions/:id/participation')
  setParticipationInterest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ParticipationInterestDto,
  ) {
    return this.business.setParticipationInterest(user, id, dto.interested);
  }

  // Participation -----------------------------------------------------------

  @Get('participation')
  getParticipation(@GetUser() user: AuthenticatedUser) {
    return this.business.getParticipation(user);
  }

  // Campaign requests -------------------------------------------------------

  @Get('campaign-requests')
  listCampaignRequests(
    @GetUser() user: AuthenticatedUser,
    @Query('businessId') businessId?: string,
  ) {
    return this.business.listCampaignRequests(user, businessId);
  }

  @Post('campaign-requests')
  createCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateCampaignRequestDto,
  ) {
    return this.business.createCampaignRequest(user, dto);
  }

  @Get('campaign-requests/:id')
  getCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.getCampaignRequest(user, id);
  }

  @Patch('campaign-requests/:id')
  updateCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignRequestDto,
  ) {
    return this.business.updateCampaignRequest(user, id, dto);
  }

  @Post('campaign-requests/:id/submit')
  submitCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.submitCampaignRequest(user, id);
  }

  @Post('campaign-requests/:id/cancel')
  cancelCampaignRequest(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.business.cancelCampaignRequest(user, id);
  }
}
