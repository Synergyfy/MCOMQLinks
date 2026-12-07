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
      activePromotions,
      pendingPromotions,
      livePromotion,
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
      this.prisma.promotionalItem.count({
        where: {
          businessId,
          status: { in: ['approved', 'scheduled', 'active'] },
          startDate: { lte: now },
          OR: [{ endDate: null }, { endDate: { gte: now } }],
        },
      }),
      this.prisma.promotionalItem.count({
        where: {
          businessId,
          status: { in: ['submitted', 'under_review', 'changes_required'] },
        },
      }),
      this.prisma.promotionalItem.findFirst({
        where: {
          businessId,
          status: { in: ['approved', 'scheduled', 'active'] },
        },
        orderBy: { updatedAt: 'desc' },
        include: { offerDetail: true, coupon: true },
      }),
      this.prisma.groupMembership.count({
        where: { businessId, status: 'active' },
      }),
      this.prisma.campaign.count({
        where: { businessId, campaignType: 'BUSINESS' },
      }),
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
      views: count(['OFFER_VIEW']),
      clicks: count(['CLICK']),
      leads: await this.prisma.lead.count({ where: { businessId } }),
      redemptions: count(['REDEMPTION']),
      conversions,
      conversionValueCents: conversionValue._sum.valueCents ?? 0,
      activePromotions,
      pendingPromotions,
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
      livePromotion: livePromotion
        ? {
            id: livePromotion.id,
            title: livePromotion.title,
            description: livePromotion.shortDescription,
            imageUrl: livePromotion.imageUrl,
            itemType: livePromotion.itemType,
            status: livePromotion.status,
            startDate: livePromotion.startDate.toISOString(),
            endDate: livePromotion.endDate?.toISOString() ?? null,
            price: livePromotion.offerDetail?.price ?? null,
            originalPrice: livePromotion.offerDetail?.originalPrice ?? null,
            couponCode: livePromotion.coupon?.code ?? null,
          }
        : null,
      quickActions: [
        {
          label: 'Create promotion',
          link: '/dashboard/offers',
          type: 'primary',
          icon: 'plus',
        },
        {
          label: 'View performance',
          link: '/dashboard/analytics',
          type: 'ghost',
        },
        {
          label: 'Request a campaign',
          link: '/dashboard/campaigns',
          type: 'ghost',
        },
        {
          label: 'QR codes & links',
          link: '/dashboard/qr-codes',
          type: 'ghost',
        },
        {
          label: 'Support',
          link: '/dashboard/support',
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
        promotionalItemId: true,
      },
    });

    const itemIds = [
      ...new Set(
        events
          .map((event) => event.promotionalItemId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const items = itemIds.length
      ? await this.prisma.promotionalItem.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, title: true },
        })
      : [];
    const titleById = new Map(items.map((item) => [item.id, item.title]));

    return events.map((event) => {
      const title = event.promotionalItemId
        ? titleById.get(event.promotionalItemId)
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
