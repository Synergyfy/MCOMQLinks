import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { BusinessScopeService } from '../common/business-scope.service';
import { TrackingService } from '../tracking/tracking.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CONVERSION_SOURCE,
  CONVERSION_STATUS,
  LEAD_STATUS,
} from '../common/domain.constants';
import type {
  AnalyticsFiltersDto,
  ConversionListQueryDto,
  CreateConversionDto,
  LeadListQueryDto,
} from './analytics.dto';

const DIMENSION_FIELD: Record<string, keyof Prisma.TrackingEventWhereInput> = {
  rotator: 'rotatorId',
  business: 'businessId',
  highStreet: 'highStreetId',
  group: 'groupId',
  campaign: 'campaignId',
  qrCode: 'qrCodeId',
};

const CONVERSION_DIMENSION_FIELD: Record<string, keyof Prisma.ConversionWhereInput> = {
  business: 'businessId',
  campaign: 'campaignId',
  qrCode: 'qrCodeId',
};

@Injectable()
export class ReportingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tracking: TrackingService,
    private readonly scope: BusinessScopeService,
    private readonly audit: AuditService,
  ) {}

  async overview(filters: AnalyticsFiltersDto, businessId?: string) {
    const where = this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);
    const leadWhere = this.leadWhere(filters, businessId, range);
    const conversionWhere = this.conversionWhere(filters, businessId, range);

    const [byType, sessions, customers, leads, conversions, conversionValue] =
      await Promise.all([
        this.prisma.trackingEvent.groupBy({
          by: ['eventType'],
          where,
          _count: { _all: true },
        }),
        this.prisma.trackingEvent.groupBy({
          by: ['sessionId'],
          where: { ...where, sessionId: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.trackingEvent.groupBy({
          by: ['customerId'],
          where: { ...where, customerId: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.lead.count({ where: leadWhere }),
        this.prisma.conversion.count({
          where: { ...conversionWhere, status: CONVERSION_STATUS.CONFIRMED },
        }),
        this.prisma.conversion.aggregate({
          where: { ...conversionWhere, status: CONVERSION_STATUS.CONFIRMED },
          _sum: { valueCents: true },
        }),
      ]);

    const count = (type: string) =>
      byType
        .filter((row) => row.eventType === type)
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      from: range.gte,
      to: range.lte,
      scans: count('QR_SCAN'),
      impressions: count('IMPRESSION'),
      views: count('CAMPAIGN_VIEW'),
      clicks: count('CLICK'),
      leads,
      conversions,
      conversionValueCents: conversionValue._sum.valueCents ?? 0,
      uniqueSessions: sessions.filter((row) => row.sessionId).length,
      identifiedCustomers: customers.filter((row) => row.customerId).length,
      returningCustomers: customers.filter(
        (row) => (row._count?._all ?? 0) > 1,
      ).length,
      byType: byType.map((row) => ({
        eventType: row.eventType,
        count: row._count._all,
      })),
    };
  }

  async funnel(filters: AnalyticsFiltersDto, businessId?: string) {
    const overview = await this.overview(filters, businessId);
    const steps = [
      { key: 'impressions', label: 'Impressions', value: overview.impressions },
      { key: 'views', label: 'Campaign views', value: overview.views },
      { key: 'clicks', label: 'Clicks', value: overview.clicks },
      { key: 'leads', label: 'Leads', value: overview.leads },
      { key: 'conversions', label: 'Confirmed sales', value: overview.conversions },
    ];

    return {
      from: overview.from,
      to: overview.to,
      steps,
      rates: {
        viewRate: this.rate(overview.views, overview.impressions),
        clickRate: this.rate(overview.clicks, overview.views),
        leadRate: this.rate(overview.leads, overview.clicks),
        conversionRate: this.rate(
          overview.conversions,
          overview.leads || overview.clicks,
        ),
      },
      definitions: {
        impressions: 'Rendered QLink deliveries, not people',
        views: 'Campaign detail views',
        clicks: 'CTA clicks',
        leads: 'Consented lead records',
        conversions: 'Confirmed sales only',
      },
    };
  }

  async timeseries(filters: AnalyticsFiltersDto, businessId?: string) {
    const where = this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);
    const interval = filters.interval === 'week' ? 'week' : 'day';

    const events = await this.prisma.trackingEvent.findMany({
      where,
      select: { eventType: true, occurredAt: true },
      orderBy: { occurredAt: 'asc' },
    });

    const buckets = new Map<
      string,
      { date: string; impressions: number; views: number; clicks: number; scans: number }
    >();
    for (const event of events) {
      const key = this.bucketKey(event.occurredAt, interval);
      const entry = buckets.get(key) ?? {
        date: key,
        impressions: 0,
        views: 0,
        clicks: 0,
        scans: 0,
      };
      if (event.eventType === 'IMPRESSION') entry.impressions += 1;
      if (event.eventType === 'CAMPAIGN_VIEW') entry.views += 1;
      if (event.eventType === 'CLICK') entry.clicks += 1;
      if (event.eventType === 'QR_SCAN') entry.scans += 1;
      buckets.set(key, entry);
    }

    return {
      from: range.gte,
      to: range.lte,
      interval,
      points: [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  async breakdown(filters: AnalyticsFiltersDto, businessId?: string) {
    const dimension = filters.dimension ?? 'campaign';
    const field = DIMENSION_FIELD[dimension];
    if (!field) {
      throw new BadRequestException('Unsupported reporting dimension');
    }
    const where = this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);

    const rows = await this.prisma.trackingEvent.groupBy({
      by: [field as Prisma.TrackingEventScalarFieldEnum, 'eventType'],
      where,
      _count: { _all: true },
    });

    const conversionField = CONVERSION_DIMENSION_FIELD[dimension];
    const conversionWhere = this.conversionWhere(filters, businessId, range);
    const conversions = conversionField
      ? await this.prisma.conversion.groupBy({
          by: [conversionField as Prisma.ConversionScalarFieldEnum],
          where: { ...conversionWhere, status: CONVERSION_STATUS.CONFIRMED },
          _count: { _all: true },
          _sum: { valueCents: true },
        })
      : [];

    const conversionMap = new Map<
      string,
      { conversions: number; valueCents: number }
    >();
    for (const row of conversions as any[]) {
      const id = row[conversionField as string];
      if (!id) continue;
      conversionMap.set(id, {
        conversions: row._count._all,
        valueCents: row._sum?.valueCents ?? 0,
      });
    }

    const grouped = new Map<
      string,
      {
        id: string;
        impressions: number;
        views: number;
        clicks: number;
        scans: number;
      }
    >();
    for (const row of rows as any[]) {
      const id = row[field as string];
      if (!id) continue;
      const entry = grouped.get(id) ?? {
        id,
        impressions: 0,
        views: 0,
        clicks: 0,
        scans: 0,
      };
      if (row.eventType === 'IMPRESSION') entry.impressions += row._count._all;
      if (row.eventType === 'CAMPAIGN_VIEW') entry.views += row._count._all;
      if (row.eventType === 'CLICK') entry.clicks += row._count._all;
      if (row.eventType === 'QR_SCAN') entry.scans += row._count._all;
      grouped.set(id, entry);
    }

    const labels = await this.dimensionLabels(dimension, [...grouped.keys()]);
    return {
      dimension,
      rows: [...grouped.values()]
        .map((row) => ({
          ...row,
          label: labels.get(row.id) ?? row.id,
          conversions: conversionMap.get(row.id)?.conversions ?? 0,
          conversionValueCents: conversionMap.get(row.id)?.valueCents ?? 0,
        }))
        .sort((a, b) => b.impressions - a.impressions),
    };
  }

  async csv(filters: AnalyticsFiltersDto, businessId?: string) {
    const overview = await this.overview(filters, businessId);
    const breakdown = await this.breakdown(
      { ...filters, dimension: filters.dimension ?? 'campaign' },
      businessId,
    );
    const lines = [
      'Metric,Value',
      `From,${overview.from.toISOString()}`,
      `To,${overview.to.toISOString()}`,
      `Scans,${overview.scans}`,
      `Impressions,${overview.impressions}`,
      `Campaign views,${overview.views}`,
      `Clicks,${overview.clicks}`,
      `Leads,${overview.leads}`,
      `Conversions,${overview.conversions}`,
      `Conversion value (cents),${overview.conversionValueCents}`,
      '',
      `${breakdown.dimension},Label,Impressions,Views,Clicks,Scans,Conversions`,
      ...breakdown.rows.map((row) =>
        [
          row.id,
          JSON.stringify(row.label),
          row.impressions,
          row.views,
          row.clicks,
          row.scans,
          row.conversions,
        ].join(','),
      ),
    ];
    return lines.join('\n');
  }

  async listLeads(query: LeadListQueryDto, user?: AuthenticatedUser) {
    const businessId = user
      ? await this.scope.resolveBusinessId(user.id)
      : query.businessId;
    const range = {
      gte: query.from ? new Date(query.from) : undefined,
      lte: query.to ? new Date(query.to) : undefined,
    };
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 25, 1), 100);
    const where: Prisma.LeadWhereInput = {
      ...(businessId ? { businessId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(range.gte || range.lte
        ? { createdAt: { ...(range.gte ? { gte: range.gte } : {}), ...(range.lte ? { lte: range.lte } : {}) } }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.lead.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async updateLeadStatus(user: AuthenticatedUser, id: string, status: string) {
    if (!Object.values(LEAD_STATUS).includes(status as never)) {
      throw new BadRequestException('Invalid lead status');
    }
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException('Lead not found');
    const updated = await this.prisma.lead.update({
      where: { id },
      data: { status },
    });
    await this.audit.record({
      actor: user,
      action: 'LEAD_STATUS_UPDATE',
      entityType: 'Lead',
      entityId: id,
      businessId: lead.businessId,
      before: { status: lead.status },
      after: { status },
    });
    return updated;
  }

  async listConversions(query: ConversionListQueryDto, user?: AuthenticatedUser) {
    const businessId = user
      ? await this.scope.resolveBusinessId(user.id)
      : query.businessId;
    const range = {
      gte: query.from ? new Date(query.from) : undefined,
      lte: query.to ? new Date(query.to) : undefined,
    };
    return this.prisma.conversion.findMany({
      where: {
        ...(businessId ? { businessId } : {}),
        ...(query.campaignId ? { campaignId: query.campaignId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(range.gte || range.lte
          ? { occurredAt: { ...(range.gte ? { gte: range.gte } : {}), ...(range.lte ? { lte: range.lte } : {}) } }
          : {}),
      },
      orderBy: { occurredAt: 'desc' },
      take: 200,
    });
  }

  async createConversion(user: AuthenticatedUser, dto: CreateConversionDto) {
    const businessId = dto.businessId
      ? dto.businessId
      : await this.scope.resolveBusinessId(user.id);
    const campaign = dto.campaignId
      ? await this.prisma.campaign.findUnique({
          where: { id: dto.campaignId },
          select: { id: true, businessId: true },
        })
      : null;
    if (dto.campaignId && !campaign) {
      throw new NotFoundException('Campaign not found');
    }

    const conversion = await this.prisma.conversion.create({
      data: {
        businessId: campaign?.businessId ?? businessId,
        campaignId: campaign?.id ?? null,
        leadId: dto.leadId,
        qrCodeId: dto.qrCodeId,
        status: CONVERSION_STATUS.CONFIRMED,
        valueCents: dto.valueCents,
        currency: dto.currency ?? 'GBP',
        source: dto.source ?? CONVERSION_SOURCE.MANUAL,
        externalReference: dto.externalReference,
      },
    });

    await this.audit.record({
      actor: user,
      action: 'CONVERSION_CREATED',
      entityType: 'Conversion',
      entityId: conversion.id,
      businessId: conversion.businessId,
      after: conversion,
    });
    return conversion;
  }

  async reverseConversion(user: AuthenticatedUser, id: string) {
    const conversion = await this.prisma.conversion.findUnique({
      where: { id },
    });
    if (!conversion) throw new NotFoundException('Conversion not found');
    const updated = await this.prisma.conversion.update({
      where: { id },
      data: { status: CONVERSION_STATUS.REVERSED },
    });
    await this.audit.record({
      actor: user,
      action: 'CONVERSION_REVERSED',
      entityType: 'Conversion',
      entityId: id,
      businessId: conversion.businessId,
      before: { status: conversion.status },
      after: { status: updated.status },
    });
    return updated;
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private rate(numerator: number, denominator: number): number {
    if (!denominator) return 0;
    return Math.round((numerator / denominator) * 10000) / 100;
  }

  private bucketKey(date: Date, interval: 'day' | 'week'): string {
    const value = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    if (interval === 'week') {
      const day = value.getUTCDay();
      const diff = day === 0 ? 6 : day - 1;
      value.setUTCDate(value.getUTCDate() - diff);
    }
    return value.toISOString().slice(0, 10);
  }

  private dateRange(filters: AnalyticsFiltersDto) {
    const end = filters.to ? new Date(filters.to) : new Date();
    if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) {
      end.setUTCHours(23, 59, 59, 999);
    }
    const start = filters.from
      ? new Date(filters.from)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) {
      start.setUTCHours(0, 0, 0, 0);
    }
    return { gte: start, lte: end };
  }

  private eventWhere(
    filters: AnalyticsFiltersDto,
    businessId?: string,
  ): Prisma.TrackingEventWhereInput {
    const range = this.dateRange(filters);
    return {
      occurredAt: range,
      ...(businessId ? { businessId } : {}),
      ...(filters.businessId ? { businessId: filters.businessId } : {}),
      ...(filters.highStreetId ? { highStreetId: filters.highStreetId } : {}),
      ...(filters.groupId ? { groupId: filters.groupId } : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.rotatorId ? { rotatorId: filters.rotatorId } : {}),
      ...(filters.qrCodeId ? { qrCodeId: filters.qrCodeId } : {}),
    };
  }

  private leadWhere(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.LeadWhereInput {
    return {
      createdAt: range,
      ...(businessId ? { businessId } : {}),
      ...(filters.businessId ? { businessId: filters.businessId } : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    };
  }

  private conversionWhere(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.ConversionWhereInput {
    return {
      occurredAt: range,
      ...(businessId ? { businessId } : {}),
      ...(filters.businessId ? { businessId: filters.businessId } : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.qrCodeId ? { qrCodeId: filters.qrCodeId } : {}),
    };
  }

  private async dimensionLabels(
    dimension: string,
    ids: string[],
  ): Promise<Map<string, string>> {
    const labels = new Map<string, string>();
    if (!ids.length) return labels;

    if (dimension === 'campaign') {
      const rows = await this.prisma.campaign.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      });
      rows.forEach((row) => labels.set(row.id, row.name));
    } else if (dimension === 'business') {
      const rows = await this.prisma.businessProfile.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      });
      rows.forEach((row) => labels.set(row.id, row.name));
    } else if (dimension === 'highStreet') {
      const rows = await this.prisma.highStreet.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      });
      rows.forEach((row) => labels.set(row.id, row.name));
    } else if (dimension === 'group') {
      const rows = await this.prisma.group.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      });
      rows.forEach((row) => labels.set(row.id, row.name));
    } else if (dimension === 'rotator') {
      const rows = await this.prisma.rotator.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      });
      rows.forEach((row) =>
        labels.set(row.id, row.name?.replace(/rotator/gi, 'QLink') ?? row.name),
      );
    } else if (dimension === 'qrCode') {
      const rows = await this.prisma.qRCode.findMany({
        where: { id: { in: ids } },
        select: { id: true, label: true },
      });
      rows.forEach((row) => labels.set(row.id, row.label));
    }
    return labels;
  }
}
