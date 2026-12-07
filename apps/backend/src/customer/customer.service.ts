import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerScopeService } from '../common/customer-scope.service';
import { AuditService } from '../common/audit.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CONSENT_PURPOSE,
  CONSENT_RECORD_STATE,
  TRACKING_EVENT_TYPE,
} from '../common/domain.constants';
import type { UpdateCustomerConsentDto, UpdateCustomerProfileDto } from './customer.dto';

const DEFAULT_CONSENT_VERSION =
  process.env.CUSTOMER_CONSENT_VERSION || '2026-12-03';

function pageParams(page?: number, pageSize?: number) {
  const take = Math.min(Math.max(Number(pageSize) || 20, 1), 50);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
  return { take, skip };
}

export function mapCustomerItem(item: any, extra: Record<string, unknown> = {}) {
  const now = Date.now();
  const expired = item.endDate && new Date(item.endDate).getTime() < now;
  return {
    id: item.id,
    promotionalItemId: item.id,
    businessId: item.businessId ?? null,
    brandId: item.brandId ?? null,
    businessName: item.business?.name ?? item.brand?.name ?? 'MCOMLINKS',
    businessLogoUrl: item.business?.logoUrl ?? item.brand?.logoUrl ?? null,
    itemType: item.itemType,
    headline: item.title,
    title: item.title,
    description: item.shortDescription || '',
    imageUrl: item.imageUrl || null,
    mediaType: item.mediaType || 'image',
    ctaLabel: item.ctaLabel,
    ctaType: item.ctaType,
    destinationType: item.destinationType,
    destinationUrl: item.destinationUrl ?? null,
    startDate: item.startDate,
    endDate: item.endDate,
    status: expired ? 'expired' : item.status,
    coupon: item.coupon
      ? {
          id: item.coupon.id,
          code: item.coupon.code,
          terms: item.coupon.terms,
          maxRedemptions: item.coupon.maxRedemptions,
          perCustomerLimit: item.coupon.perCustomerLimit,
        }
      : null,
    redemptionInstructions:
      item.offerDetail?.redemptionInstructions ?? null,
    offerTerms: item.offerDetail?.terms ?? null,
    ...extra,
  };
}

@Injectable()
export class CustomerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: CustomerScopeService,
    private readonly audit: AuditService,
  ) {}

  async getMe(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    const account = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { email: true, name: true, role: true, createdAt: true },
    });

    const [
      savedOffers,
      businessFollows,
      groupFollows,
      redemptions,
      unreadNotifications,
    ] = await Promise.all([
      this.prisma.savedOffer.count({ where: { customerId: profile.id } }),
      this.prisma.customerBusinessFollow.count({
        where: { customerId: profile.id },
      }),
      this.prisma.customerGroupFollow.count({
        where: { customerId: profile.id },
      }),
      this.prisma.couponRedemption.count({
        where: { customerId: profile.id, status: 'recorded' },
      }),
      this.prisma.notification.count({
        where: { userId: user.id, readAt: null },
      }),
    ]);

    return {
      id: profile.id,
      userId: profile.userId,
      email: account?.email ?? null,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      status: profile.status,
      consent: {
        analytics: profile.analyticsOptIn,
        marketing: profile.marketingOptIn,
        account: profile.accountOptIn,
        version: DEFAULT_CONSENT_VERSION,
      },
      counts: {
        savedOffers,
        businessFollows,
        groupFollows,
        redemptions,
        unreadNotifications,
      },
      memberSince: account?.createdAt ?? profile.createdAt,
    };
  }

  async updateMe(user: AuthenticatedUser, dto: UpdateCustomerProfileDto) {
    const profile = await this.scope.getProfile(user);

    // The canonical customer identity/profile lives in MCOM Central. Only
    // local communication preferences remain editable in MCOM Links.
    if (dto.displayName !== undefined || dto.avatarUrl !== undefined) {
      throw new ForbiddenException(
        'Customer profile details are managed in MCOM Central. Open the profile editor from MCOM Central to update them.',
      );
    }

    const data: Record<string, unknown> = {};
    if (dto.accountOptIn !== undefined) data.accountOptIn = dto.accountOptIn;

    if (Object.keys(data).length > 0) {
      await this.prisma.customerProfile.update({
        where: { id: profile.id },
        data,
      });
    }

    if (dto.accountOptIn !== undefined) {
      await this.prisma.customerConsent.create({
        data: {
          customerId: profile.id,
          purpose: CONSENT_PURPOSE.ACCOUNT,
          state: dto.accountOptIn
            ? CONSENT_RECORD_STATE.GRANTED
            : CONSENT_RECORD_STATE.DENIED,
          version: DEFAULT_CONSENT_VERSION,
          source: 'account',
        },
      });
    }

    return this.getMe(user);
  }

  async getConsent(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    const history = await this.prisma.customerConsent.findMany({
      where: { customerId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const latest: Record<string, string> = {};
    for (const row of history) {
      if (!latest[row.purpose]) latest[row.purpose] = row.state;
    }

    return {
      version: DEFAULT_CONSENT_VERSION,
      current: {
        analytics: latest.analytics ?? CONSENT_RECORD_STATE.DENIED,
        marketing: latest.marketing ?? CONSENT_RECORD_STATE.DENIED,
        account: latest.account ?? CONSENT_RECORD_STATE.GRANTED,
      },
      history,
    };
  }

  async updateConsent(user: AuthenticatedUser, dto: UpdateCustomerConsentDto) {
    const profile = await this.scope.getProfile(user);
    const version = dto.version || DEFAULT_CONSENT_VERSION;
    const granted = dto.state === CONSENT_RECORD_STATE.GRANTED;

    await this.prisma.$transaction(async (tx) => {
      await tx.customerConsent.create({
        data: {
          customerId: profile.id,
          purpose: dto.purpose,
          state: dto.state,
          version,
          source: 'account',
        },
      });

      const flags: Record<string, boolean> = {};
      if (dto.purpose === CONSENT_PURPOSE.ANALYTICS) {
        flags.analyticsOptIn = granted;
      } else if (dto.purpose === CONSENT_PURPOSE.MARKETING) {
        flags.marketingOptIn = granted;
      } else if (dto.purpose === CONSENT_PURPOSE.ACCOUNT) {
        flags.accountOptIn = granted;
      }
      if (Object.keys(flags).length > 0) {
        await tx.customerProfile.update({
          where: { id: profile.id },
          data: flags,
        });
      }
    });

    await this.audit.record({
      actor: user,
      action: 'CUSTOMER_CONSENT_UPDATED',
      entityType: 'CustomerProfile',
      entityId: profile.id,
      metadata: { purpose: dto.purpose, state: dto.state, version },
    });

    return this.getConsent(user);
  }

  async getDashboard(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    const [me, saved, redemptions, notifications] = await Promise.all([
      this.getMe(user),
      this.prisma.savedOffer.findMany({
        where: { customerId: profile.id },
        orderBy: { createdAt: 'desc' },
        take: 4,
        include: {
          promotionalItem: {
            include: { business: true, brand: true, coupon: true, offerDetail: true },
          },
        },
      }),
      this.prisma.couponRedemption.findMany({
        where: { customerId: profile.id },
        orderBy: { redeemedAt: 'desc' },
        take: 4,
      }),
      this.prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    return {
      ...me,
      recentSavedOffers: saved.map((row) => ({
        ...mapCustomerItem(row.promotionalItem, {
          savedAt: row.createdAt,
          isSaved: true,
        }),
        savedAt: row.createdAt,
      })),
      recentRedemptions: redemptions,
      recentNotifications: notifications,
    };
  }

  async discover(user: AuthenticatedUser, page?: number, pageSize?: number) {
    const profile = await this.scope.getProfile(user);
    const { take, skip } = pageParams(page, pageSize);
    const now = new Date();

    const where: any = {
      status: 'approved',
      startDate: { lte: now },
      AND: [
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
        {
          OR: [
            {
              businessId: { not: null },
              business: {
                is: { status: 'active', subscriptionStatus: 'active' },
              },
            },
            {
              brandId: { not: null },
              brand: { is: { status: 'active' } },
            },
          ],
        },
      ],
    };

    const [items, total, saved, followedBusinesses] = await Promise.all([
      this.prisma.promotionalItem.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { approvedAt: 'desc' }, { createdAt: 'desc' }],
        take,
        skip,
        include: { business: true, brand: true, coupon: true, offerDetail: true },
      }),
      this.prisma.promotionalItem.count({ where }),
      this.prisma.savedOffer.findMany({
        where: { customerId: profile.id },
        select: { promotionalItemId: true },
      }),
      this.prisma.customerBusinessFollow.findMany({
        where: { customerId: profile.id },
        select: { businessId: true },
      }),
    ]);

    const savedIds = new Set(saved.map((row) => row.promotionalItemId));
    const followedIds = new Set(followedBusinesses.map((row) => row.businessId));

    return {
      items: items.map((item) =>
        mapCustomerItem(item, {
          isSaved: savedIds.has(item.id),
          isFollowingBusiness:
            Boolean(item.businessId) && followedIds.has(item.businessId as string),
        }),
      ),
      total,
      page: Math.max(Number(page) || 1, 1),
      pageSize: take,
    };
  }

  async savedOffers(user: AuthenticatedUser, page?: number, pageSize?: number) {
    const profile = await this.scope.getProfile(user);
    const { take, skip } = pageParams(page, pageSize);

    const [rows, total] = await Promise.all([
      this.prisma.savedOffer.findMany({
        where: { customerId: profile.id },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        include: {
          promotionalItem: {
            include: { business: true, brand: true, coupon: true, offerDetail: true },
          },
        },
      }),
      this.prisma.savedOffer.count({ where: { customerId: profile.id } }),
    ]);

    return {
      items: rows.map((row) =>
        mapCustomerItem(row.promotionalItem, {
          savedAt: row.createdAt,
          isSaved: true,
        }),
      ),
      total,
      page: Math.max(Number(page) || 1, 1),
      pageSize: take,
    };
  }

  async getOfferState(user: AuthenticatedUser, promotionalItemId: string) {
    const profile = await this.scope.getProfile(user);
    const [saved, item] = await Promise.all([
      this.prisma.savedOffer.findUnique({
        where: {
          customerId_promotionalItemId: {
            customerId: profile.id,
            promotionalItemId,
          },
        },
        select: { createdAt: true },
      }),
      this.prisma.promotionalItem.findUnique({
        where: { id: promotionalItemId },
        select: { businessId: true },
      }),
    ]);

    let followingBusiness = false;
    if (item?.businessId) {
      const follow = await this.prisma.customerBusinessFollow.findUnique({
        where: {
          customerId_businessId: {
            customerId: profile.id,
            businessId: item.businessId,
          },
        },
        select: { id: true },
      });
      followingBusiness = Boolean(follow);
    }

    return {
      saved: Boolean(saved),
      savedAt: saved?.createdAt ?? null,
      followingBusiness,
    };
  }

  async saveOffer(user: AuthenticatedUser, promotionalItemId: string) {
    const profile = await this.scope.getProfile(user);
    const item = await this.prisma.promotionalItem.findFirst({
      where: { id: promotionalItemId, status: 'approved', archivedAt: null },
      select: { id: true },
    });
    if (!item) throw new NotFoundException('Offer not found or not available');

    const existing = await this.prisma.savedOffer.findUnique({
      where: {
        customerId_promotionalItemId: {
          customerId: profile.id,
          promotionalItemId,
        },
      },
    });
    if (existing) return { saved: true, savedAt: existing.createdAt };

    const saved = await this.prisma.savedOffer.create({
      data: { customerId: profile.id, promotionalItemId },
    });

    await this.audit.record({
      actor: user,
      action: 'CUSTOMER_OFFER_SAVED',
      entityType: 'SavedOffer',
      entityId: saved.id,
      metadata: { promotionalItemId },
    });

    return { saved: true, savedAt: saved.createdAt };
  }

  async unsaveOffer(user: AuthenticatedUser, promotionalItemId: string) {
    const profile = await this.scope.getProfile(user);
    await this.prisma.savedOffer.deleteMany({
      where: { customerId: profile.id, promotionalItemId },
    });
    return { saved: false };
  }

  async follows(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    const [businesses, groups] = await Promise.all([
      this.prisma.customerBusinessFollow.findMany({
        where: { customerId: profile.id },
        orderBy: { createdAt: 'desc' },
        include: {
          business: {
            select: {
              id: true,
              name: true,
              description: true,
              logoUrl: true,
              city: true,
              borough: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.customerGroupFollow.findMany({
        where: { customerId: profile.id },
        orderBy: { createdAt: 'desc' },
        include: {
          group: {
            select: {
              id: true,
              slug: true,
              name: true,
              description: true,
              imageUrl: true,
              status: true,
            },
          },
        },
      }),
    ]);

    return {
      businesses: businesses.map((row) => ({
        ...row.business,
        followedAt: row.createdAt,
      })),
      groups: groups.map((row) => ({
        ...row.group,
        followedAt: row.createdAt,
      })),
    };
  }

  async followBusiness(user: AuthenticatedUser, businessId: string) {
    const profile = await this.scope.getProfile(user);
    const business = await this.prisma.businessProfile.findFirst({
      where: { id: businessId, status: 'active' },
      select: { id: true },
    });
    if (!business) throw new NotFoundException('Business not found');

    const existing = await this.prisma.customerBusinessFollow.findUnique({
      where: { customerId_businessId: { customerId: profile.id, businessId } },
    });
    if (existing) return { following: true, followedAt: existing.createdAt };

    const follow = await this.prisma.customerBusinessFollow.create({
      data: { customerId: profile.id, businessId },
    });
    return { following: true, followedAt: follow.createdAt };
  }

  async unfollowBusiness(user: AuthenticatedUser, businessId: string) {
    const profile = await this.scope.getProfile(user);
    await this.prisma.customerBusinessFollow.deleteMany({
      where: { customerId: profile.id, businessId },
    });
    return { following: false };
  }

  async followGroup(user: AuthenticatedUser, groupId: string) {
    const profile = await this.scope.getProfile(user);
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, status: 'active' },
      select: { id: true },
    });
    if (!group) throw new NotFoundException('Group not found');

    const existing = await this.prisma.customerGroupFollow.findUnique({
      where: { customerId_groupId: { customerId: profile.id, groupId } },
    });
    if (existing) return { following: true, followedAt: existing.createdAt };

    const follow = await this.prisma.customerGroupFollow.create({
      data: { customerId: profile.id, groupId },
    });
    return { following: true, followedAt: follow.createdAt };
  }

  async unfollowGroup(user: AuthenticatedUser, groupId: string) {
    const profile = await this.scope.getProfile(user);
    await this.prisma.customerGroupFollow.deleteMany({
      where: { customerId: profile.id, groupId },
    });
    return { following: false };
  }

  async activity(user: AuthenticatedUser, page?: number, pageSize?: number) {
    const profile = await this.scope.getProfile(user);
    if (!profile.analyticsOptIn) {
      return {
        optedIn: false,
        items: [],
        total: 0,
        message:
          'Activity history is off until you enable analytics consent in Privacy settings.',
      };
    }

    const { take, skip } = pageParams(page, pageSize);
    const where = {
      customerId: profile.id,
      eventType: {
        in: [
          TRACKING_EVENT_TYPE.QR_SCAN,
          TRACKING_EVENT_TYPE.IMPRESSION,
          TRACKING_EVENT_TYPE.OFFER_VIEW,
          TRACKING_EVENT_TYPE.CLICK,
          TRACKING_EVENT_TYPE.SAVE,
          TRACKING_EVENT_TYPE.REDEMPTION,
        ],
      },
    };

    const [events, total] = await Promise.all([
      this.prisma.trackingEvent.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        take,
        skip,
        select: {
          id: true,
          eventType: true,
          occurredAt: true,
          promotionalItemId: true,
          businessId: true,
          qrCodeId: true,
          campaignId: true,
          groupId: true,
        },
      }),
      this.prisma.trackingEvent.count({ where }),
    ]);

    const itemIds = [...new Set(events.map((e) => e.promotionalItemId).filter(Boolean))] as string[];
    const businessIds = [...new Set(events.map((e) => e.businessId).filter(Boolean))] as string[];
    const qrIds = [...new Set(events.map((e) => e.qrCodeId).filter(Boolean))] as string[];

    const [items, businesses, qrs] = await Promise.all([
      itemIds.length
        ? this.prisma.promotionalItem.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, title: true, itemType: true },
          })
        : [],
      businessIds.length
        ? this.prisma.businessProfile.findMany({
            where: { id: { in: businessIds } },
            select: { id: true, name: true },
          })
        : [],
      qrIds.length
        ? this.prisma.qRCode.findMany({
            where: { id: { in: qrIds } },
            select: { id: true, label: true, destinationType: true },
          })
        : [],
    ]);

    const itemMap = new Map(items.map((i) => [i.id, i]));
    const businessMap = new Map(businesses.map((b) => [b.id, b]));
    const qrMap = new Map(qrs.map((q) => [q.id, q]));

    return {
      optedIn: true,
      items: events.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        occurredAt: event.occurredAt,
        offer: event.promotionalItemId
          ? itemMap.get(event.promotionalItemId) ?? null
          : null,
        business: event.businessId
          ? businessMap.get(event.businessId) ?? null
          : null,
        qrCode: event.qrCodeId ? qrMap.get(event.qrCodeId) ?? null : null,
        campaignId: event.campaignId,
        groupId: event.groupId,
      })),
      total,
      page: Math.max(Number(page) || 1, 1),
      pageSize: take,
    };
  }
}
