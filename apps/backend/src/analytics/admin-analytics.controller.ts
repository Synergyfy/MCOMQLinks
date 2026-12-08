import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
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
import type { AuthenticatedUser } from '../common/access-control';
import { ReportingService } from './reporting.service';
import {
  AnalyticsFiltersDto,
  ConversionListQueryDto,
  CreateConversionDto,
  LeadListQueryDto,
  UpdateLeadStatusDto,
} from './analytics.dto';

@ApiTags('Admin Analytics')
@ApiBearerAuth()
@Controller('admin/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminAnalyticsController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Network KPIs for the selected filters' })
  overview(@Query() filters: AnalyticsFiltersDto) {
    return this.reporting.overview(filters);
  }

  @Get('funnel')
  @ApiOperation({ summary: 'Network funnel including coupon redemptions' })
  funnel(@Query() filters: AnalyticsFiltersDto) {
    return this.reporting.funnel(filters);
  }

  @Get('timeseries')
  @ApiOperation({ summary: 'Network metric series' })
  timeseries(@Query() filters: AnalyticsFiltersDto) {
    return this.reporting.timeseries(filters);
  }

  @Get('breakdown')
  @ApiOperation({ summary: 'Network breakdown by a reporting dimension' })
  breakdown(@Query() filters: AnalyticsFiltersDto) {
    return this.reporting.breakdown(filters);
  }

  @Get('export')
  @ApiOperation({ summary: 'Export filtered analytics as CSV' })
  async export(
    @Query() filters: AnalyticsFiltersDto,
    @Res() res: Response,
  ) {
    const csv = await this.reporting.csv(filters);
    res
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="mcomlinks-analytics-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      )
      .send(csv);
  }

  @Get('leads')
  @ApiOperation({ summary: 'List leads' })
  leads(@Query() query: LeadListQueryDto) {
    return this.reporting.listLeads(query);
  }

  @Patch('leads/:id/status')
  @ApiOperation({ summary: 'Update a lead status' })
  updateLead(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateLeadStatusDto,
  ) {
    return this.reporting.updateLeadStatus(user, id, dto.status);
  }

  @Get('conversions')
  @ApiOperation({ summary: 'List conversions' })
  conversions(@Query() query: ConversionListQueryDto) {
    return this.reporting.listConversions(query);
  }

  @Post('conversions')
  @ApiOperation({ summary: 'Record a confirmed conversion' })
  createConversion(
    @GetUser() user: AuthenticatedUser,
    @Body() dto: CreateConversionDto,
  ) {
    return this.reporting.createConversion(user, dto);
  }

  @Post('conversions/:id/reverse')
  @ApiOperation({ summary: 'Reverse a conversion' })
  reverseConversion(
    @GetUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.reporting.reverseConversion(user, id);
  }
}
