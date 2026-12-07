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
import type {
  AnalyticsFiltersDto,
  ConversionListQueryDto,
  CreateConversionDto,
  LeadListQueryDto,
} from './analytics.dto';

const DIMENSION_FIELD: Record<string, string> = {
  item: 'promotionalItemId',
  rotator: 'rotatorId',
  business: 'businessId',
  highStreet: 'highStreetId',
  group: 'groupId',
  campaign: 'campaignId',
  brand: 'brandId',
  qrCode: 'qrCodeId',
};

const CONVERSION_DIMENSION_FIELD: Record<string, string> = {
  item: 'promotionalItemId',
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
    const where = await this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);
    const leadWhere = this.leadWhere(filters, businessId, range);
    const conversionWhere = this.conversionWhere(filters, businessId, range);

    const [
      byType,
      sessions,
      customers,
      leads,
      conversions,
      conversionValue,
      couponRedemptions,
    ] = await Promise.all([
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
        where: { ...conversionWhere, status: 'confirmed' },
      }),
      this.prisma.conversion.aggregate({
        where: { ...conversionWhere, status: 'confirmed' },
        _sum: { valueCents: true },
      }),
      this.prisma.couponRedemption.count({
        where: this.couponRedemptionWhere(filters, businessId, range),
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
      views: count('OFFER_VIEW'),
      clicks: count('CLICK'),
      saves: count('SAVE'),
      leads,
      redemptions: count('REDEMPTION'),
      couponRedemptions,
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

  /**
   * Phase 5 funnel. Redemptions are coupon-redemption records when available;
   * confirmed sales remain Conversion rows and are never inferred.
   */
  async funnel(filters: AnalyticsFiltersDto, businessId?: string) {
    const overview = await this.overview(filters, businessId);
    const steps = [
      { key: 'impressions', label: 'Impressions', value: overview.impressions },
      { key: 'views', label: 'Offer views', value: overview.views },
      { key: 'clicks', label: 'Clicks', value: overview.clicks },
      { key: 'saves', label: 'Saves', value: overview.saves },
      { key: 'leads', label: 'Leads', value: overview.leads },
      { key: 'redemptions', label: 'Coupon redemptions', value: overview.couponRedemptions },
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
        redemptionRate: this.rate(
          overview.couponRedemptions,
          overview.clicks,
        ),
        conversionRate: this.rate(
          overview.conversions,
          overview.couponRedemptions || overview.leads,
        ),
      },
      definitions: {
        impressions: 'Rendered rotator deliveries, not people',
        views: 'Items visible long enough to count as engagement',
        clicks: 'CTA clicks',
        saves: 'Explicit customer saves',
        leads: 'Consented lead records',
        redemptions: 'Recorded coupon redemptions, not confirmed sales',
        conversions: 'Confirmed sales only',
      },
    };
  }

  private rate(numerator: number, denominator: number): number {
    if (!denominator) return 0;
    return Math.round((numerator / denominator) * 10000) / 100;
  }

  private couponRedemptionWhere(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.CouponRedemptionWhereInput {
    return {
      status: 'recorded',
      redeemedAt: { gte: range.gte, lte: range.lte },
      ...(businessId ? { businessId } : {}),
      ...(filters.businessId ? { businessId: filters.businessId } : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.groupId ? { groupId: filters.groupId } : {}),
      ...(filters.promotionalItemId
        ? { promotionalItemId: filters.promotionalItemId }
        : {}),
    };
  }

  async timeseries(filters: AnalyticsFiltersDto, businessId?: string) {
    const where = await this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);
    const [events, conversions] = await Promise.all([
      this.prisma.trackingEvent.findMany({
        where,
        select: { occurredAt: true, eventType: true },
        orderBy: { occurredAt: 'asc' },
      }),
      this.prisma.conversion.findMany({
        where: {
          ...this.conversionWhere(filters, businessId, range),
          status: 'confirmed',
        },
        select: { occurredAt: true },
      }),
    ]);

    const interval = filters.interval === 'week' ? 'week' : 'day';
    const buckets = new Map<
      string,
      {
        date: string;
        scans: number;
        impressions: number;
        views: number;
        clicks: number;
        saves: number;
        leads: number;
        redemptions: number;
        conversions: number;
      }
    >();

    const getBucket = (date: Date) => {
      const key = this.bucketKey(date, interval);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          date: key,
          scans: 0,
          impressions: 0,
          views: 0,
          clicks: 0,
          saves: 0,
          leads: 0,
          redemptions: 0,
          conversions: 0,
        };
        buckets.set(key, bucket);
      }
      return bucket;
    };

    for (const event of events) {
      const bucket = getBucket(event.occurredAt);
      switch (event.eventType) {
        case 'QR_SCAN':
          bucket.scans += 1;
          break;
        case 'IMPRESSION':
          bucket.impressions += 1;
          break;
        case 'OFFER_VIEW':
          bucket.views += 1;
          break;
        case 'CLICK':
          bucket.clicks += 1;
          break;
        case 'SAVE':
          bucket.saves += 1;
          break;
        case 'LEAD':
          bucket.leads += 1;
          break;
        case 'REDEMPTION':
          bucket.redemptions += 1;
          break;
        default:
          break;
      }
    }

    for (const conversion of conversions) {
      getBucket(conversion.occurredAt).conversions += 1;
    }

    return Array.from(buckets.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }

  async breakdown(filters: AnalyticsFiltersDto, businessId?: string) {
    const dimension = filters.dimension ?? 'item';
    const field = DIMENSION_FIELD[dimension];
    if (!field) {
      throw new BadRequestException(`Unsupported dimension: ${dimension}`);
    }

    const where = await this.eventWhere(filters, businessId);
    const range = this.dateRange(filters);

    const rows = await this.prisma.trackingEvent.groupBy({
      by: [field as 'promotionalItemId', 'eventType'],
      where: { ...where, [field]: { not: null } } as Prisma.TrackingEventWhereInput,
      _count: { _all: true },
      orderBy: { _count: { eventType: 'desc' } },
    });

    const map = new Map<
      string,
      {
        id: string;
        scans: number;
        impressions: number;
        views: number;
        clicks: number;
        saves: number;
        leads: number;
        redemptions: number;
        conversions: number;
        conversionValueCents: number;
      }
    >();

    for (const row of rows as Array<Record<string, any>>) {
      const id = String(row[field]);
      const entry = map.get(id) ?? {
        id,
        scans: 0,
        impressions: 0,
        views: 0,
        clicks: 0,
        saves: 0,
        leads: 0,
        redemptions: 0,
        conversions: 0,
        conversionValueCents: 0,
      };
      const count = row._count?._all ?? 0;
      switch (row.eventType) {
        case 'QR_SCAN':
          entry.scans += count;
          break;
        case 'IMPRESSION':
          entry.impressions += count;
          break;
        case 'OFFER_VIEW':
          entry.views += count;
          break;
        case 'CLICK':
          entry.clicks += count;
          break;
        case 'SAVE':
          entry.saves += count;
          break;
        case 'LEAD':
          entry.leads += count;
          break;
        case 'REDEMPTION':
          entry.redemptions += count;
          break;
        default:
          break;
      }
      map.set(id, entry);
    }

    const conversionField = CONVERSION_DIMENSION_FIELD[dimension];
    if (conversionField) {
      const conversionRows = await this.prisma.conversion.groupBy({
        by: [conversionField as 'businessId'],
        where: {
          ...this.conversionWhere(filters, businessId, range),
          status: 'confirmed',
          [conversionField]: { not: null },
        } as Prisma.ConversionWhereInput,
        _count: { _all: true },
        _sum: { valueCents: true },
      });

      for (const row of conversionRows as Array<Record<string, any>>) {
        const id = String(row[conversionField]);
        const entry = map.get(id) ?? {
          id,
          scans: 0,
          impressions: 0,
          views: 0,
          clicks: 0,
          saves: 0,
          leads: 0,
          redemptions: 0,
          conversions: 0,
          conversionValueCents: 0,
        };
        entry.conversions += row._count?._all ?? 0;
        entry.conversionValueCents += row._sum?.valueCents ?? 0;
        map.set(id, entry);
      }
    }

    const breakdownRows = Array.from(map.values()).sort(
      (a, b) =>
        b.impressions +
        b.clicks +
        b.leads +
        b.conversions -
        (a.impressions + a.clicks + a.leads + a.conversions),
    );
    const labels = await this.dimensionLabels(
      dimension,
      breakdownRows.map((row) => row.id),
    );

    return {
      dimension,
      rows: breakdownRows.map((row) => ({
        ...row,
        label: labels.get(row.id) ?? null,
      })),
    };
  }

  async csv(filters: AnalyticsFiltersDto, businessId?: string) {
    const [overview, breakdown] = await Promise.all([
      this.overview(filters, businessId),
      this.breakdown(
        { ...filters, dimension: filters.dimension ?? 'item' },
        businessId,
      ),
    ]);

    const lines: string[] = [];
    lines.push('Metric,Value');
    lines.push(`From,${this.csvCell(String(overview.from))}`);
    lines.push(`To,${this.csvCell(String(overview.to))}`);
    lines.push(`QR scans,${overview.scans}`);
    lines.push(`Impressions,${overview.impressions}`);
    lines.push(`Offer views,${overview.views}`);
    lines.push(`Clicks,${overview.clicks}`);
    lines.push(`Saves,${overview.saves}`);
    lines.push(`Unique sessions,${overview.uniqueSessions}`);
    lines.push(`Identified customers,${overview.identifiedCustomers}`);
    lines.push(`Returning customers,${overview.returningCustomers}`);
    lines.push(`Leads,${overview.leads}`);
    lines.push(`Redemptions,${overview.redemptions}`);
    lines.push(`Coupon redemptions,${overview.couponRedemptions}`);
    lines.push(`Confirmed sales,${overview.conversions}`);
    lines.push(`Confirmed value (pence),${overview.conversionValueCents}`);
    lines.push('');
    lines.push(
      `Breakdown (${breakdown.dimension}),ID,QR scans,Impressions,Views,Clicks,Leads,Redemptions,Conversions,Conversion value (pence)`,
    );
    for (const row of breakdown.rows) {
      lines.push(
        [
          this.csvCell(breakdown.dimension),
          this.csvCell(row.id),
          row.scans,
          row.impressions,
          row.views,
          row.clicks,
          row.leads,
          row.redemptions,
          row.conversions,
          row.conversionValueCents,
        ].join(','),
      );
    }
    return lines.join('\n');
  }

  // -------------------------------------------------------------------------
  // Leads and conversions
  // -------------------------------------------------------------------------

  async listLeads(
    query: LeadListQueryDto,
    user?: AuthenticatedUser,
  ) {
    const businessId = user
      ? await this.scope.resolveBusinessId(user.id)
      : query.businessId;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const range = this.dateRange({
      from: query.from,
      to: query.to,
    });
    const where: Prisma.LeadWhereInput = {
      ...(businessId ? { businessId } : {}),
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.status ? { status: query.status } : {}),
      createdAt: range,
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

  async listConversions(
    query: ConversionListQueryDto,
    user?: AuthenticatedUser,
  ) {
    const businessId = user
      ? await this.scope.resolveBusinessId(user.id)
      : query.businessId;
    const range = this.dateRange({ from: query.from, to: query.to });
    const where: Prisma.ConversionWhereInput = {
      ...(businessId ? { businessId } : {}),
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.status ? { status: query.status } : {}),
      occurredAt: range,
    };
    return this.prisma.conversion.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      take: 200,
    });
  }

  async updateLeadStatus(
    user: AuthenticatedUser,
    id: string,
    status: string,
  ) {
    const before = await this.prisma.lead.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Lead not found');
    const updated = await this.prisma.lead.update({
      where: { id },
      data: { status },
    });
    await this.audit.record({
      actor: user,
      action: 'LEAD_STATUS_UPDATE',
      entityType: 'Lead',
      entityId: id,
      businessId: before.businessId,
      before: { status: before.status },
      after: { status },
    });
    return updated;
  }

  async createConversion(user: AuthenticatedUser, dto: CreateConversionDto) {
    const lead = dto.leadId
      ? await this.prisma.lead.findUnique({ where: { id: dto.leadId } })
      : null;
    if (dto.leadId && !lead) throw new NotFoundException('Lead not found');

    const item = dto.promotionalItemId
      ? await this.prisma.promotionalItem.findUnique({
          where: { id: dto.promotionalItemId },
          select: { id: true, businessId: true },
        })
      : null;
    const campaign = dto.campaignId
      ? await this.prisma.campaign.findUnique({
          where: { id: dto.campaignId },
          select: { id: true, businessId: true },
        })
      : null;

    const businessId =
      dto.businessId ??
      lead?.businessId ??
      item?.businessId ??
      campaign?.businessId ??
      null;

    const conversion = await this.prisma.$transaction(async (tx) => {
      const event = await this.tracking.record(
        {
          eventType: 'CONVERSION',
          businessId,
          campaignId: dto.campaignId ?? lead?.campaignId ?? null,
          promotionalItemId:
            dto.promotionalItemId ?? lead?.promotionalItemId ?? null,
          qrCodeId: dto.qrCodeId ?? lead?.qrCodeId ?? null,
          sessionId: null,
          metadata: {
            source: dto.source ?? 'MANUAL',
            valueCents: dto.valueCents ?? null,
          },
        },
        tx,
      );

      const created = await tx.conversion.create({
        data: {
          businessId,
          campaignId: dto.campaignId ?? lead?.campaignId ?? null,
          promotionalItemId:
            dto.promotionalItemId ?? lead?.promotionalItemId ?? null,
          leadId: dto.leadId ?? null,
          qrCodeId: dto.qrCodeId ?? lead?.qrCodeId ?? null,
          trackingEventId: event.trackingEventId,
          valueCents: dto.valueCents ?? null,
          currency: dto.currency ?? 'GBP',
          source: dto.source ?? 'MANUAL',
          externalReference: dto.externalReference ?? null,
        },
      });

      if (dto.leadId) {
        await tx.lead.update({
          where: { id: dto.leadId },
          data: { status: 'converted' },
        });
      }
      return created;
    });

    await this.audit.record({
      actor: user,
      action: 'CONVERSION_CREATE',
      entityType: 'Conversion',
      entityId: conversion.id,
      businessId,
      after: conversion,
    });
    return conversion;
  }

  async reverseConversion(user: AuthenticatedUser, id: string) {
    const before = await this.prisma.conversion.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Conversion not found');
    const updated = await this.prisma.conversion.update({
      where: { id },
      data: { status: 'reversed' },
    });
    await this.audit.record({
      actor: user,
      action: 'CONVERSION_REVERSE',
      entityType: 'Conversion',
      entityId: id,
      businessId: before.businessId,
      before: { status: before.status },
      after: { status: updated.status },
    });
    return updated;
  }

  // -------------------------------------------------------------------------
  // Query helpers
  // -------------------------------------------------------------------------

  private async dimensionLabels(
    dimension: string,
    ids: string[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    const labels = new Map<string, string>();
    if (!unique.length) return labels;

    const add = (rows: Array<{ id: string; label: string | null }>) => {
      for (const row of rows) {
        if (row.label) labels.set(row.id, row.label);
      }
    };

    switch (dimension) {
      case 'item': {
        const rows = await this.prisma.promotionalItem.findMany({
          where: { id: { in: unique } },
          select: { id: true, title: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.title })));
        break;
      }
      case 'rotator': {
        const rows = await this.prisma.rotator.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'business': {
        const rows = await this.prisma.businessProfile.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'highStreet': {
        const rows = await this.prisma.highStreet.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'group': {
        const rows = await this.prisma.group.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'campaign': {
        const rows = await this.prisma.campaign.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'brand': {
        const rows = await this.prisma.brand.findMany({
          where: { id: { in: unique } },
          select: { id: true, name: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.name })));
        break;
      }
      case 'qrCode': {
        const rows = await this.prisma.qRCode.findMany({
          where: { id: { in: unique } },
          select: { id: true, label: true },
        });
        add(rows.map((row) => ({ id: row.id, label: row.label })));
        break;
      }
      default:
        break;
    }

    return labels;
  }

  private async eventWhere(
    filters: AnalyticsFiltersDto,
    businessId?: string,
  ): Promise<Prisma.TrackingEventWhereInput> {
    const range = this.dateRange(filters);
    let highStreetId = filters.highStreetId;
    if (filters.city || filters.borough) {
      const streets = await this.prisma.highStreet.findMany({
        where: {
          ...(filters.city ? { city: filters.city } : {}),
          ...(filters.borough ? { borough: filters.borough } : {}),
        },
        select: { id: true },
      });
      const ids = streets.map((street) => street.id);
      if (highStreetId) {
        highStreetId = ids.includes(highStreetId) ? highStreetId : '__none__';
      } else {
        highStreetId = ids[0] ?? '__none__';
        if (ids.length > 1) {
          return {
            ...this.commonEventFilter(filters, businessId, range),
            highStreetId: { in: ids },
          };
        }
      }
    }

    return {
      ...this.commonEventFilter(filters, businessId, range),
      ...(highStreetId ? { highStreetId } : {}),
    };
  }

  private commonEventFilter(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.TrackingEventWhereInput {
    return {
      occurredAt: range,
      ...(businessId ?? filters.businessId
        ? { businessId: businessId ?? filters.businessId }
        : {}),
      ...(filters.groupId ? { groupId: filters.groupId } : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.brandId ? { brandId: filters.brandId } : {}),
      ...(filters.rotatorId ? { rotatorId: filters.rotatorId } : {}),
      ...(filters.qrCodeId ? { qrCodeId: filters.qrCodeId } : {}),
      ...(filters.promotionalItemId
        ? { promotionalItemId: filters.promotionalItemId }
        : {}),
    };
  }

  private leadWhere(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.LeadWhereInput {
    return {
      createdAt: range,
      ...(businessId ?? filters.businessId
        ? { businessId: businessId ?? filters.businessId }
        : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.qrCodeId ? { qrCodeId: filters.qrCodeId } : {}),
    };
  }

  private conversionWhere(
    filters: AnalyticsFiltersDto,
    businessId: string | undefined,
    range: { gte: Date; lte: Date },
  ): Prisma.ConversionWhereInput {
    return {
      occurredAt: range,
      ...(businessId ?? filters.businessId
        ? { businessId: businessId ?? filters.businessId }
        : {}),
      ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
      ...(filters.qrCodeId ? { qrCodeId: filters.qrCodeId } : {}),
      ...(filters.promotionalItemId
        ? { promotionalItemId: filters.promotionalItemId }
        : {}),
    };
  }

  private dateRange(filters: { from?: string; to?: string }) {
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

  private bucketKey(date: Date, interval: 'day' | 'week'): string {
    const d = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    if (interval === 'week') {
      const day = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() - day + 1);
    }
    return d.toISOString().slice(0, 10);
  }

  private csvCell(value: string): string {
    let safe = value;
    if (/^[=+\-@]/.test(safe)) safe = `'${safe}`;
    return `"${safe.replace(/"/g, '""')}"`;
  }
}
