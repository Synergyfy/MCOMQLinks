import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { GetUser } from '../auth/get-user.decorator';
import { ActiveSubscriptionGuard } from '../mcom/guards/active-subscription.guard';
import { RequireActiveSubscription } from '../mcom/decorators/subscription.decorators';
import { PurchaseService } from '../mcom/purchase/purchase.service';
import { BusinessScopeService } from '../common/business-scope.service';
import type { AuthenticatedUser } from '../common/access-control';
import { ReportingService } from './reporting.service';
import {
  AnalyticsFiltersDto,
  ConversionListQueryDto,
  LeadListQueryDto,
} from './analytics.dto';

@ApiTags('Business Analytics V2')
@ApiBearerAuth()
@Controller('dashboard/analytics')
@UseGuards(JwtAuthGuard, RolesGuard, ActiveSubscriptionGuard)
@Roles('BUSINESS')
export class BusinessAnalyticsController {
  constructor(
    private readonly reporting: ReportingService,
    private readonly purchase: PurchaseService,
    private readonly scope: BusinessScopeService,
  ) {}

  @Get('overview')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business KPIs for the selected filters' })
  async overview(
    @GetUser() user: AuthenticatedUser,
    @Query() filters: AnalyticsFiltersDto,
  ) {
    const businessId = await this.businessId(user);
    return this.reporting.overview(filters, businessId);
  }

  @Get('funnel')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business funnel (advanced plans)' })
  async funnel(
    @GetUser() user: AuthenticatedUser,
    @Query() filters: AnalyticsFiltersDto,
  ) {
    await this.assertAdvanced(user);
    const businessId = await this.businessId(user);
    return this.reporting.funnel(filters, businessId);
  }

  @Get('timeseries')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business metric series (advanced plans)' })
  async timeseries(
    @GetUser() user: AuthenticatedUser,
    @Query() filters: AnalyticsFiltersDto,
  ) {
    await this.assertAdvanced(user);
    const businessId = await this.businessId(user);
    return this.reporting.timeseries(filters, businessId);
  }

  @Get('breakdown')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business breakdown (advanced plans)' })
  async breakdown(
    @GetUser() user: AuthenticatedUser,
    @Query() filters: AnalyticsFiltersDto,
  ) {
    await this.assertAdvanced(user);
    const businessId = await this.businessId(user);
    return this.reporting.breakdown(filters, businessId);
  }

  @Get('export')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business CSV export (advanced plans)' })
  async export(
    @GetUser() user: AuthenticatedUser,
    @Query() filters: AnalyticsFiltersDto,
    @Res() res: Response,
  ) {
    await this.assertAdvanced(user);
    const businessId = await this.businessId(user);
    const csv = await this.reporting.csv(filters, businessId);
    res
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="mcomlinks-business-analytics-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      )
      .send(csv);
  }

  @Get('leads')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business leads' })
  async leads(
    @GetUser() user: AuthenticatedUser,
    @Query() query: LeadListQueryDto,
  ) {
    return this.reporting.listLeads(query, user);
  }

  @Get('conversions')
  @RequireActiveSubscription()
  @ApiOperation({ summary: 'Business conversions' })
  async conversions(
    @GetUser() user: AuthenticatedUser,
    @Query() query: ConversionListQueryDto,
  ) {
    return this.reporting.listConversions(query, user);
  }

  private async businessId(user: AuthenticatedUser): Promise<string> {
    return this.scope.resolveBusinessId(user.id);
  }

  private async assertAdvanced(user: AuthenticatedUser): Promise<void> {
    const membership = await this.purchase.getActiveMembership(user.id);
    if (membership?.configuration?.featureFlags?.advancedAnalytics) return;
    throw new ForbiddenException(
      'Advanced analytics is not enabled on the active plan',
    );
  }
}
