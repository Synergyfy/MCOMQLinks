import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../common/audit.service';
import type { AuthenticatedUser } from '../../common/access-control';

const DAY_MS = 86_400_000;

function expiryBucket(date: Date, buckets: number[]): string {
  const days = Math.ceil((date.getTime() - Date.now()) / DAY_MS);
  const sorted = [...buckets].sort((a, b) => a - b);
  const match = sorted.find((bucket) => days <= bucket);
  return `${match ?? sorted[sorted.length - 1]}d`;
}

@Injectable()
export class AdminOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async getAlerts() {
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * DAY_MS);
    const in30Days = new Date(now.getTime() + 30 * DAY_MS);
    const overdueApprovalBefore = new Date(now.getTime() - 2 * DAY_MS);
    const supportWaitingBefore = new Date(now.getTime() - DAY_MS);

    const [
      zeroContentRotators,
      expiringCampaigns,
      expiringItems,
      overdueApprovals,
      waitingSupport,
      expiringSubscriptions,
    ] = await Promise.all([
      this.prisma.rotator.findMany({
        where: { status: 'active', items: { none: { status: 'included' } } },
        select: {
          id: true,
          slug: true,
          name: true,
          rotatorType: true,
          highStreetId: true,
          groupId: true,
          businessId: true,
          brandId: true,
        },
        take: 100,
      }),
      this.prisma.campaign.findMany({
        where: {
          status: { in: ['active', 'scheduled'] },
          endDate: { not: null, lte: in14Days, gte: now },
        },
        select: {
          id: true,
          slug: true,
          name: true,
          campaignType: true,
          endDate: true,
          businessId: true,
        },
        take: 100,
      }),
      this.prisma.promotionalItem.findMany({
        where: {
          status: 'approved',
          endDate: { not: null, lte: in14Days, gte: now },
        },
        select: {
          id: true,
          title: true,
          endDate: true,
          businessId: true,
          brandId: true,
        },
        take: 100,
      }),
      this.prisma.approval.findMany({
        where: { status: 'pending', createdAt: { lte: overdueApprovalBefore } },
        select: {
          id: true,
          entityType: true,
          entityId: true,
          createdAt: true,
          requestedById: true,
        },
        take: 100,
      }),
      this.prisma.supportThread.findMany({
        where: {
          status: 'waiting_support',
          lastMessageAt: { lte: supportWaitingBefore },
        },
        select: {
          id: true,
          subject: true,
          lastMessageAt: true,
          businessId: true,
        },
        take: 100,
      }),
      this.prisma.businessProfile.findMany({
        where: {
          subscriptionStatus: 'active',
          planExpiresAt: { not: null, lte: in30Days, gte: now },
        },
        select: {
          id: true,
          name: true,
          planExpiresAt: true,
          user: { select: { id: true } },
        },
        take: 100,
      }),
    ]);

    return {
      generatedAt: now.toISOString(),
      zeroContentRotators,
      expiringCampaigns,
      expiringItems,
      overdueApprovals,
      waitingSupport,
      expiringSubscriptions,
      counts: {
        zeroContentRotators: zeroContentRotators.length,
        expiringCampaigns: expiringCampaigns.length,
        expiringItems: expiringItems.length,
        overdueApprovals: overdueApprovals.length,
        waitingSupport: waitingSupport.length,
        expiringSubscriptions: expiringSubscriptions.length,
      },
    };
  }

  async previewReminders() {
    const alerts = await this.getAlerts();
    const reminders: Array<{
      dedupeKey: string;
      userId: string;
      title: string;
      link: string;
      type: string;
    }> = [];

    for (const campaign of alerts.expiringCampaigns) {
      if (!campaign.businessId || !campaign.endDate) continue;
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: campaign.businessId },
        select: { userId: true },
      });
      if (!business) continue;
      const bucket = expiryBucket(campaign.endDate, [14, 3]);
      reminders.push({
        dedupeKey: `campaign-expiry:${campaign.id}:${bucket}`,
        userId: business.userId,
        type: 'campaign_expiring',
        title: `Campaign ending soon: ${campaign.name}`,
        link: '/dashboard/campaigns',
      });
    }

    for (const item of alerts.expiringItems) {
      if (!item.businessId || !item.endDate) continue;
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: item.businessId },
        select: { userId: true },
      });
      if (!business) continue;
      const bucket = expiryBucket(item.endDate, [14, 3]);
      reminders.push({
        dedupeKey: `content-expiry:${item.id}:${bucket}`,
        userId: business.userId,
        type: 'content_expiring',
        title: `Promotion ending soon: ${item.title}`,
        link: '/dashboard/offers',
      });
    }

    for (const business of alerts.expiringSubscriptions) {
      if (!business.planExpiresAt) continue;
      const bucket = expiryBucket(business.planExpiresAt, [30, 7]);
      reminders.push({
        dedupeKey: `subscription-expiry:${business.id}:${bucket}`,
        userId: business.user.id,
        type: 'subscription_expiring',
        title: `Your MCOM Links plan expires in ${bucket}`,
        link: '/dashboard/billing',
      });
    }

    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true },
      take: 50,
    });
    const today = new Date().toISOString().slice(0, 10);

    for (const thread of alerts.waitingSupport) {
      for (const admin of admins) {
        reminders.push({
          dedupeKey: `support-waiting:${thread.id}:${admin.id}:${today}`,
          userId: admin.id,
          type: 'support_waiting',
          title: `Support reply overdue: ${thread.subject}`,
          link: '/admin/support',
        });
      }
    }

    for (const approval of alerts.overdueApprovals) {
      for (const admin of admins) {
        reminders.push({
          dedupeKey: `approval-overdue:${approval.id}:${admin.id}:${today}`,
          userId: admin.id,
          type: 'approval_overdue',
          title: `Approval overdue: ${approval.entityType}`,
          link: '/admin/approvals',
        });
      }
    }

    for (const rotator of alerts.zeroContentRotators) {
      for (const admin of admins) {
        reminders.push({
          dedupeKey: `rotator-empty:${rotator.id}:${admin.id}:${today}`,
          userId: admin.id,
          type: 'rotator_empty',
          title: `Active rotator has no content: ${rotator.name}`,
          link: '/admin/rotators',
        });
      }
    }

    return { reminders, total: reminders.length };
  }

  async runReminders(actor: AuthenticatedUser) {
    const { reminders } = await this.previewReminders();
    let created = 0;
    let skipped = 0;

    for (const reminder of reminders) {
      const didCreate = await this.notifications.createOnce({
        userId: reminder.userId,
        type: reminder.type,
        title: reminder.title,
        body: reminder.title,
        link: reminder.link,
        dedupeKey: reminder.dedupeKey,
      });
      if (didCreate) created++;
      else skipped++;
    }

    await this.audit.record({
      actor,
      action: 'OPERATIONS_REMINDERS_RUN',
      entityType: 'Notification',
      metadata: { created, skipped },
    });

    return { created, skipped, total: reminders.length };
  }
}
