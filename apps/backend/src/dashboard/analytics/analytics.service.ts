import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PurchaseService } from '../../mcom/purchase/purchase.service';
import {
  activityBusinessWhere,
  offerBusinessWhere,
} from '../../common/business-scope';
import { resolveBusinessIdentity } from '../../common/access-control';
import { AnalyticsDataDto, AnalyticsTimelineDto } from './dto/analytics.dto';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchaseService: PurchaseService,
  ) {}

  async getAnalytics(userId: string): Promise<AnalyticsDataDto> {
    const business = await resolveBusinessIdentity(this.prisma, userId);

    // Feature Flag Check: advancedAnalytics
    const membership = await this.purchaseService.getActiveMembership(userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    const isAdmin = user?.role === 'ADMIN';
    const hasAdvancedAnalytics =
      isAdmin ||
      Boolean(membership?.configuration?.featureFlags?.advancedAnalytics);

    const totalScans = await this.prisma.activity.count({
      where: {
      type: { in: ['SCAN', 'IMPRESSION'] },
      ...activityBusinessWhere(business),
    },
    });
    const totalClaims = await this.prisma.activity.count({
      where: { type: 'CLAIM', ...activityBusinessWhere(business) },
    });

    const conversionRate =
      totalScans > 0 ? (totalClaims / totalScans) * 100 : 0;

    const topOffersRaw = await this.prisma.offer.findMany({
      where: offerBusinessWhere(business),
      take: 5,
      orderBy: { scans: 'desc' },
    });

    const topOffers = topOffersRaw.map((offer: any) => ({
      id: offer.id,
      headline: offer.headline,
      scans: offer.scans,
      claims: offer.claims,
    }));

    if (!hasAdvancedAnalytics) {
      return {
        totalScans,
        totalClaims,
        conversionRate: parseFloat(conversionRate.toFixed(1)),
        timeline: [],
        topOffers,
        recentEngagement: [],
        hasAdvancedAnalytics: false,
      };
    }

    // Fetch activities for the last 7 days to build the timeline
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const activities = await this.prisma.activity.findMany({
      where: {
        createdAt: { gte: sevenDaysAgo },
        type: { in: ['SCAN', 'IMPRESSION', 'CLAIM'] },
        ...activityBusinessWhere(business),
      },
    });

    const timelineMap = new Map<string, { scans: number; claims: number }>();

    // Initialize last 7 days including today
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      timelineMap.set(dateStr, { scans: 0, claims: 0 });
    }

    activities.forEach((act: any) => {
      const dateStr = act.createdAt.toISOString().split('T')[0];
      if (timelineMap.has(dateStr)) {
        const dayData = timelineMap.get(dateStr)!;
        if (act.type === 'SCAN' || act.type === 'IMPRESSION') dayData.scans++;
        if (act.type === 'CLAIM') dayData.claims++;
      }
    });

    const timeline: AnalyticsTimelineDto[] = Array.from(timelineMap.entries())
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const recentEngagementRaw = await this.prisma.activity.findMany({
      where: { ...activityBusinessWhere(business) },
      take: 10,
      orderBy: { createdAt: 'desc' },
    });

    const recentEngagement = recentEngagementRaw.map((act: any) => ({
      id: act.id,
      visitorId: act.visitorId,
      type: act.type.toLowerCase(),
      timestamp: act.createdAt.toISOString(),
      interestScore: act.interestScore,
      device: act.device,
    }));

    return {
      totalScans,
      totalClaims,
      conversionRate: parseFloat(conversionRate.toFixed(1)),
      timeline,
      topOffers,
      recentEngagement,
      hasAdvancedAnalytics: true,
    };
  }
}
