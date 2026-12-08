import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessScopeService } from '../common/business-scope.service';
import {
  DashboardStatsDto,
  RecentActivityDto,
} from './dto/dashboard-stats.dto';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: BusinessScopeService,
  ) {}

  async getStats(userId: string): Promise<DashboardStatsDto> {
    const businessId = await this.scope.resolveBusinessId(userId);
    const now = new Date();

    const [
      business,
      byType,
      activeCampaigns,
      pendingCampaigns,
      liveCampaign,
      groupCount,
      campaignCount,
      qrCodeCount,
      conversions,
      conversionValue,
    ] = await Promise.all([
      this.prisma.businessProfile.findUnique({
        where: { id: businessId },
        include: {
          highStreet: {
            include: {
              rotators: {
                where: { rotatorType: 'HIGH_STREET' },
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  status: true,
                  strategy: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.trackingEvent.groupBy({
        by: ['eventType'],
        where: { businessId },
        _count: { _all: true },
      }),
      this.prisma.campaign.count({
        where: {
          businessId,
          status: { in: ['active', 'scheduled'] },
          OR: [{ startDate: null }, { startDate: { lte: now } }],
          AND: [{ OR: [{ endDate: null }, { endDate: { gte: now } }] }],
        },
      }),
      this.prisma.campaign.count({
        where: {
          businessId,
          status: { in: ['pending', 'changes_required', 'rejected'] },
        },
      }),
      this.prisma.campaign.findFirst({
        where: {
          businessId,
          status: { in: ['active', 'scheduled'] },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.groupMembership.count({
        where: { businessId, status: 'active' },
      }),
      this.prisma.campaign.count({ where: { businessId } }),
      this.prisma.qRCode.count({
        where: { assignedBusinessId: businessId },
      }),
      this.prisma.conversion.count({
        where: { businessId, status: 'confirmed' },
      }),
      this.prisma.conversion.aggregate({
        where: { businessId, status: 'confirmed' },
        _sum: { valueCents: true },
      }),
    ]);

    if (!business) throw new NotFoundException('Business not found');

    const count = (types: string[]) =>
      byType
        .filter((row) => types.includes(row.eventType))
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      impressions: count(['IMPRESSION', 'QR_SCAN']),
      views: count(['CAMPAIGN_VIEW']),
      clicks: count(['CLICK']),
      leads: await this.prisma.lead.count({ where: { businessId } }),
      conversions,
      conversionValueCents: conversionValue._sum.valueCents ?? 0,
      activeCampaigns,
      pendingCampaigns,
      groupCount,
      campaignCount,
      qrCodeCount,
      highStreet: business.highStreet
        ? {
            id: business.highStreet.id,
            name: business.highStreet.name,
            slug: business.highStreet.slug,
          }
        : null,
      rotator: business.highStreet?.rotators[0] ?? null,
      liveCampaign: liveCampaign
        ? {
            id: liveCampaign.id,
            title: liveCampaign.title,
            description: liveCampaign.shortDescription,
            imageUrl: liveCampaign.imageUrl,
            contentType: liveCampaign.contentType,
            placement: liveCampaign.placement,
            status: liveCampaign.status,
            startDate: liveCampaign.startDate?.toISOString() ?? null,
            endDate: liveCampaign.endDate?.toISOString() ?? null,
            price: liveCampaign.price,
            originalPrice: liveCampaign.originalPrice,
            externalCouponCode: liveCampaign.externalCouponCode,
          }
        : null,
      quickActions: [
        {
          label: 'Create campaign',
          link: '/dashboard/campaigns',
          type: 'primary',
          icon: 'plus',
        },
        {
          label: 'View performance',
          link: '/dashboard/analytics',
          type: 'ghost',
        },
      ],
    };
  }

  async getRecentActivity(userId: string): Promise<RecentActivityDto[]> {
    const businessId = await this.scope.resolveBusinessId(userId);
    const events = await this.prisma.trackingEvent.findMany({
      where: { businessId },
      take: 10,
      orderBy: { occurredAt: 'desc' },
      select: {
        id: true,
        eventType: true,
        occurredAt: true,
        campaignId: true,
      },
    });

    const campaignIds = [
      ...new Set(
        events
          .map((event) => event.campaignId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const campaigns = campaignIds.length
      ? await this.prisma.campaign.findMany({
          where: { id: { in: campaignIds } },
          select: { id: true, title: true },
        })
      : [];
    const titleById = new Map(campaigns.map((item) => [item.id, item.title]));

    return events.map((event) => {
      const title = event.campaignId
        ? titleById.get(event.campaignId)
        : null;
      return {
        timestamp: event.occurredAt.toISOString(),
        type: event.eventType,
        description: title
          ? `${event.eventType} · ${title}`
          : event.eventType,
      };
    });
  }
}
