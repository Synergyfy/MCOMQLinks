import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getGlobalStats() {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      totalBusinesses,
      activeBusinesses,
      businessesWithCampaigns,
      activeHighStreetRotators,
      activeGroupRotators,
      activeHighStreetCampaigns,
      activeIndependentCampaigns,
      pendingCampaigns,
      pendingApprovals,
      events,
      leads,
      conversions,
      conversionValue,
      criticalAlerts,
    ] = await Promise.all([
      this.prisma.businessProfile.count(),
      this.prisma.businessProfile.count({ where: { status: 'active' } }),
      this.prisma.businessProfile.count({
        where: {
          campaigns: {
            some: {
              status: { in: ['active', 'scheduled'] },
            },
          },
        },
      }),
      this.prisma.rotator.count({
        where: { rotatorType: 'HIGH_STREET', status: 'active' },
      }),
      this.prisma.rotator.count({
        where: { rotatorType: 'GROUP', status: 'active' },
      }),
      this.prisma.campaign.count({
        where: { placement: 'HIGH_STREET', status: 'active' },
      }),
      this.prisma.campaign.count({
        where: { placement: 'INDEPENDENT', status: 'active' },
      }),
      this.prisma.campaign.count({
        where: { status: 'pending' },
      }),
      this.prisma.approval.count({ where: { status: 'pending' } }),
      this.prisma.trackingEvent.groupBy({
        by: ['eventType'],
        where: { occurredAt: { gte: dayAgo } },
        _count: { _all: true },
      }),
      this.prisma.lead.count({ where: { createdAt: { gte: dayAgo } } }),
      this.prisma.conversion.count({
        where: { status: 'confirmed', occurredAt: { gte: dayAgo } },
      }),
      this.prisma.conversion.aggregate({
        where: { status: 'confirmed', occurredAt: { gte: dayAgo } },
        _sum: { valueCents: true },
      }),
      this.prisma.systemLog.count({ where: { type: 'error' } }),
    ]);

    const count = (types: string[]) =>
      events
        .filter((row) => types.includes(row.eventType))
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      totalBusinesses,
      activeBusinesses,
      businessesWithCampaigns,
      activeHighStreetRotators,
      activeGroupRotators,
      activeHighStreetCampaigns,
      activeIndependentCampaigns,
      pendingCampaigns,
      pendingApprovals,
      impressions: count(['IMPRESSION', 'QR_SCAN']),
      views: count(['CAMPAIGN_VIEW']),
      clicks: count(['CLICK']),
      scans: count(['QR_SCAN']),
      leads,
      conversions,
      conversionValueCents: conversionValue._sum.valueCents ?? 0,
      systemStatus: criticalAlerts > 0 ? 'Degraded' : 'Operational',
    };
  }

  async listAlerts() {
    return this.prisma.systemLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 10,
    });
  }

  async toggleEmergencyPause(pause: boolean) {
    return this.prisma.globalConfig.upsert({
      where: { id: 'global-settings' },
      update: { emergencyPause: pause },
      create: { id: 'global-settings', emergencyPause: pause },
    });
  }

  async getGlobalConfig() {
    let config = await this.prisma.globalConfig.findUnique({
      where: { id: 'global-settings' },
    });
    if (!config) {
      config = await this.prisma.globalConfig.create({
        data: { id: 'global-settings' },
      });
    }
    return config;
  }

  async updateGlobalConfig(data: {
    emergencyPause?: boolean;
    priorityRule?: string;
  }) {
    return this.prisma.globalConfig.upsert({
      where: { id: 'global-settings' },
      create: { id: 'global-settings', ...data },
      update: { ...data },
    });
  }
}
