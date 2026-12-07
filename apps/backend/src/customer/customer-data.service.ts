import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerScopeService } from '../common/customer-scope.service';
import { AuditService } from '../common/audit.service';
import type { AuthenticatedUser } from '../common/access-control';

@Injectable()
export class CustomerDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: CustomerScopeService,
    private readonly audit: AuditService,
  ) {}

  async export(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    return this.buildExport(profile, user);
  }

  async exportForCustomerId(
    customerId: string,
    actor: AuthenticatedUser,
  ) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { id: customerId },
    });
    if (!profile) throw new NotFoundException('Customer not found');
    return this.buildExport(profile, actor);
  }

  private async buildExport(profile: any, actor: AuthenticatedUser) {
    const account = await this.prisma.user.findUnique({
      where: { id: profile.userId },
      select: { email: true, name: true, createdAt: true },
    });

    const [consents, saved, businessFollows, groupFollows, redemptions, events] =
      await Promise.all([
        this.prisma.customerConsent.findMany({
          where: { customerId: profile.id },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.savedOffer.findMany({
          where: { customerId: profile.id },
          orderBy: { createdAt: 'asc' },
          include: {
            promotionalItem: {
              select: {
                id: true,
                title: true,
                shortDescription: true,
                itemType: true,
              },
            },
          },
        }),
        this.prisma.customerBusinessFollow.findMany({
          where: { customerId: profile.id },
          orderBy: { createdAt: 'asc' },
          include: { business: { select: { id: true, name: true } } },
        }),
        this.prisma.customerGroupFollow.findMany({
          where: { customerId: profile.id },
          orderBy: { createdAt: 'asc' },
          include: { group: { select: { id: true, name: true } } },
        }),
        this.prisma.couponRedemption.findMany({
          where: { customerId: profile.id },
          orderBy: { redeemedAt: 'asc' },
        }),
        this.prisma.trackingEvent.findMany({
          where: { customerId: profile.id },
          orderBy: { occurredAt: 'asc' },
          select: {
            id: true,
            eventType: true,
            occurredAt: true,
            promotionalItemId: true,
            businessId: true,
            qrCodeId: true,
            campaignId: true,
            groupId: true,
            sessionId: true,
            consentState: true,
          },
        }),
      ]);

    await this.audit.record({
      actor,
      action: 'CUSTOMER_DATA_EXPORT',
      entityType: 'CustomerProfile',
      entityId: profile.id,
      metadata: { format: 'json' },
    });

    return {
      exportedAt: new Date().toISOString(),
      profile: {
        id: profile.id,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        status: profile.status,
        email: account?.email ?? null,
        memberSince: account?.createdAt ?? profile.createdAt,
      },
      consent: consents.map((row) => ({
        purpose: row.purpose,
        state: row.state,
        version: row.version,
        source: row.source,
        createdAt: row.createdAt,
      })),
      savedOffers: saved.map((row) => ({
        savedAt: row.createdAt,
        offer: {
          id: row.promotionalItem.id,
          title: row.promotionalItem.title,
          description: row.promotionalItem.shortDescription,
          itemType: row.promotionalItem.itemType,
        },
      })),
      follows: {
        businesses: businessFollows.map((row) => ({
          followedAt: row.createdAt,
          business: row.business,
        })),
        groups: groupFollows.map((row) => ({
          followedAt: row.createdAt,
          group: row.group,
        })),
      },
      redemptions: redemptions.map((row) => ({
        id: row.id,
        couponId: row.couponId,
        promotionalItemId: row.promotionalItemId,
        code: row.code,
        status: row.status,
        source: row.source,
        redeemedAt: row.redeemedAt,
        voidedAt: row.voidedAt,
      })),
      // Deliberately excludes ipHash, userAgentHash and internal metadata.
      activity: events,
    };
  }

  async deleteAccount(user: AuthenticatedUser, confirm: string) {
    if (confirm !== 'DELETE') {
      throw new BadRequestException(
        'Type DELETE to confirm permanent account deletion',
      );
    }
    const profile = await this.scope.getProfile(user);
    return this.deleteCustomer(profile.id, user.id, user, 'self');
  }

  async adminDeleteCustomer(
    actor: AuthenticatedUser,
    customerProfileId: string,
    reason?: string,
  ) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { id: customerProfileId },
    });
    if (!profile) throw new NotFoundException('Customer not found');
    return this.deleteCustomer(profile.id, profile.userId, actor, reason);
  }

  private async deleteCustomer(
    customerId: string,
    userId: string,
    actor: AuthenticatedUser,
    reason?: string,
  ) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { id: customerId },
    });
    if (!profile) throw new NotFoundException('Customer not found');

    await this.prisma.$transaction(async (tx) => {
      // Keep aggregate counters but remove the identity link.
      await tx.trackingEvent.updateMany({
        where: { customerId },
        data: { customerId: null },
      });
      await tx.lead.updateMany({
        where: { customerId },
        data: { customerId: null },
      });
      await tx.conversion.updateMany({
        where: { customerId },
        data: { customerId: null },
      });
      await tx.couponRedemption.updateMany({
        where: { customerId },
        data: { customerId: null, metadata: null },
      });

      // Cascades SavedOffer, CustomerConsent, follows, CustomerProfile and
      // notifications through the user relation.
      await tx.user.delete({ where: { id: userId } });
    });

    await this.audit.record({
      actor,
      action: 'CUSTOMER_DELETED',
      entityType: 'CustomerProfile',
      entityId: customerId,
      metadata: { reason },
    });

    return { deleted: true };
  }
}
