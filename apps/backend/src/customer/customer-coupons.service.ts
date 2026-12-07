import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerScopeService } from '../common/customer-scope.service';
import { AuditService } from '../common/audit.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CONSENT_STATE,
  TRACKING_EVENT_TYPE,
} from '../common/domain.constants';
import { TrackingService } from '../tracking/tracking.service';
import { mapCustomerItem } from './customer.service';
import type { RedeemCouponDto } from './customer.dto';

@Injectable()
export class CustomerCouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: CustomerScopeService,
    private readonly tracking: TrackingService,
    private readonly audit: AuditService,
  ) {}

  async getWallet(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);

    const [saved, businessFollows, groupFollows, myRedemptions] =
      await Promise.all([
        this.prisma.savedOffer.findMany({
          where: { customerId: profile.id },
          select: { promotionalItemId: true },
        }),
        this.prisma.customerBusinessFollow.findMany({
          where: { customerId: profile.id },
          select: { businessId: true },
        }),
        this.prisma.customerGroupFollow.findMany({
          where: { customerId: profile.id },
          select: { groupId: true },
        }),
        this.prisma.couponRedemption.findMany({
          where: { customerId: profile.id },
          orderBy: { redeemedAt: 'desc' },
        }),
      ]);

    const savedIds = saved.map((row) => row.promotionalItemId);
    const businessIds = businessFollows.map((row) => row.businessId);
    const groupIds = groupFollows.map((row) => row.groupId);

    const or: any[] = [];
    if (savedIds.length) or.push({ id: { in: savedIds } });
    if (businessIds.length) or.push({ businessId: { in: businessIds } });
    if (groupIds.length) {
      or.push({
        campaignParticipants: {
          some: {
            campaign: { groupId: { in: groupIds }, status: 'active' },
          },
        },
      });
    }
    if (myRedemptions.length) {
      or.push({
        id: { in: myRedemptions.map((row) => row.promotionalItemId) },
      });
    }

    const items = or.length
      ? await this.prisma.promotionalItem.findMany({
          where: {
            status: 'approved',
            archivedAt: null,
            coupon: { isNot: null },
            OR: or,
          },
          orderBy: [{ endDate: 'asc' }, { createdAt: 'desc' }],
          include: {
            business: true,
            brand: true,
            coupon: true,
            offerDetail: true,
          },
        })
      : [];

    const couponIds = items
      .map((item) => item.coupon?.id)
      .filter(Boolean) as string[];

    const [globalCounts, myCounts] = await Promise.all([
      couponIds.length
        ? this.prisma.couponRedemption.groupBy({
            by: ['couponId'],
            where: { couponId: { in: couponIds }, status: 'recorded' },
            _count: { _all: true },
          })
        : [],
      couponIds.length
        ? this.prisma.couponRedemption.groupBy({
            by: ['couponId'],
            where: {
              couponId: { in: couponIds },
              customerId: profile.id,
              status: 'recorded',
            },
            _count: { _all: true },
          })
        : [],
    ]);

    const globalMap = new Map(
      globalCounts.map((row: any) => [row.couponId, row._count._all]),
    );
    const myMap = new Map(
      myCounts.map((row: any) => [row.couponId, row._count._all]),
    );
    const redemptionMap = new Map(
      myRedemptions.map((row) => [row.couponId, row]),
    );

    const now = Date.now();
    const coupons = items.map((item) => {
      const coupon = item.coupon!;
      const used = globalMap.get(coupon.id) ?? 0;
      const mine = myMap.get(coupon.id) ?? 0;
      const itemExpired =
        Boolean(item.endDate) && new Date(item.endDate!).getTime() < now;
      const limitReached =
        coupon.maxRedemptions != null && used >= coupon.maxRedemptions;
      const perCustomerReached = mine >= coupon.perCustomerLimit;
      const redemption = redemptionMap.get(coupon.id);
      const available = !itemExpired && !limitReached && !perCustomerReached;

      return {
        couponId: coupon.id,
        code: coupon.code,
        terms: coupon.terms,
        maxRedemptions: coupon.maxRedemptions,
        perCustomerLimit: coupon.perCustomerLimit,
        remainingGlobal:
          coupon.maxRedemptions == null
            ? null
            : Math.max(coupon.maxRedemptions - used, 0),
        remainingForCustomer: Math.max(
          coupon.perCustomerLimit - mine,
          0,
        ),
        status: available
          ? 'available'
          : itemExpired
            ? 'expired'
            : 'used',
        lastRedeemedAt: redemption?.redeemedAt ?? null,
        redemptionId: redemption?.id ?? null,
        offer: mapCustomerItem(item, {
          isSaved: savedIds.includes(item.id),
          isFollowingBusiness:
            Boolean(item.businessId) && businessIds.includes(item.businessId as string),
        }),
      };
    });

    return {
      available: coupons.filter((row) => row.status === 'available'),
      used: coupons.filter((row) => row.status === 'used'),
      expired: coupons.filter((row) => row.status === 'expired'),
      total: coupons.length,
    };
  }

  async listRedemptions(user: AuthenticatedUser) {
    const profile = await this.scope.getProfile(user);
    const rows = await this.prisma.couponRedemption.findMany({
      where: { customerId: profile.id },
      orderBy: { redeemedAt: 'desc' },
      take: 100,
    });
    return this.decorateRedemptions(rows);
  }

  async redeem(user: AuthenticatedUser, couponId: string, dto: RedeemCouponDto) {
    const profile = await this.scope.getProfile(user);

    if (dto.idempotencyKey) {
      const existing = await this.prisma.couponRedemption.findUnique({
        where: {
          customerId_idempotencyKey: {
            customerId: profile.id,
            idempotencyKey: dto.idempotencyKey,
          },
        },
      });
      if (existing) return this.redemptionResponse(existing, couponId);
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.coupon.findUnique({
          where: { id: couponId },
          include: {
            promotionalItem: { include: { business: true, offerDetail: true } },
          },
        });
        if (!coupon) throw new NotFoundException('Coupon not found');

        const item = coupon.promotionalItem;
        const now = new Date();
        if (item.status !== 'approved' || item.archivedAt) {
          throw new BadRequestException('This coupon is not available');
        }
        if (item.startDate > now) {
          throw new BadRequestException('This coupon is not active yet');
        }
        if (item.endDate && item.endDate < now) {
          throw new BadRequestException('This coupon has expired');
        }
        if (
          item.business &&
          (item.business.status !== 'active' ||
            item.business.subscriptionStatus !== 'active')
        ) {
          throw new BadRequestException(
            'This business is not currently active on MCOMLinks',
          );
        }

        const [globalCount, myCount] = await Promise.all([
          tx.couponRedemption.count({
            where: { couponId, status: 'recorded' },
          }),
          tx.couponRedemption.count({
            where: { couponId, customerId: profile.id, status: 'recorded' },
          }),
        ]);

        if (
          coupon.maxRedemptions != null &&
          globalCount >= coupon.maxRedemptions
        ) {
          throw new ConflictException('This coupon has reached its limit');
        }
        if (myCount >= coupon.perCustomerLimit) {
          throw new ConflictException(
            'You have already used this coupon the maximum number of times',
          );
        }

        const redemption = await tx.couponRedemption.create({
          data: {
            customerId: profile.id,
            businessId: item.businessId ?? null,
            couponId,
            promotionalItemId: item.id,
            code: coupon.code,
            source: 'CUSTOMER',
            idempotencyKey: dto.idempotencyKey ?? null,
            metadata: JSON.stringify({
              businessId: item.businessId,
              itemTitle: item.title,
            }),
          },
        });

        const tracking = await this.tracking.record(
          {
            eventType: TRACKING_EVENT_TYPE.REDEMPTION,
            eventKey: dto.idempotencyKey
              ? `coupon-redemption:${profile.id}:${dto.idempotencyKey}`
              : undefined,
            customerId: profile.analyticsOptIn ? profile.id : null,
            promotionalItemId: item.id,
            businessId: item.businessId ?? null,
            sessionId: dto.sessionId ?? null,
            consentState: profile.analyticsOptIn
              ? CONSENT_STATE.GRANTED
              : CONSENT_STATE.DENIED,
            consentVersion:
              process.env.CUSTOMER_CONSENT_VERSION || '2026-12-03',
            metadata: {
              couponId,
              redemptionId: redemption.id,
              source: 'CUSTOMER',
            },
          },
          tx,
        );

        const updated = await tx.couponRedemption.update({
          where: { id: redemption.id },
          data: { trackingEventId: tracking.trackingEventId },
        });

        return {
          redemption: updated,
          remainingGlobal:
            coupon.maxRedemptions == null
              ? null
              : Math.max(coupon.maxRedemptions - globalCount - 1, 0),
          remainingForCustomer: Math.max(
            coupon.perCustomerLimit - myCount - 1,
            0,
          ),
          item,
        };
      });

      await this.audit.record({
        actor: user,
        action: 'CUSTOMER_COUPON_REDEEMED',
        entityType: 'CouponRedemption',
        entityId: result.redemption.id,
        metadata: {
          couponId,
          promotionalItemId: result.item.id,
          businessId: result.item.businessId,
        },
      });

      return {
        redemption: result.redemption,
        remainingGlobal: result.remainingGlobal,
        remainingForCustomer: result.remainingForCustomer,
        offer: mapCustomerItem(result.item, { isSaved: false }),
      };
    } catch (error) {
      if (
        dto.idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.couponRedemption.findUnique({
          where: {
            customerId_idempotencyKey: {
              customerId: profile.id,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });
        if (existing) return this.redemptionResponse(existing, couponId);
      }
      throw error;
    }
  }

  async voidRedemption(
    actor: AuthenticatedUser,
    redemptionId: string,
    reason?: string,
  ) {
    const redemption = await this.prisma.couponRedemption.findUnique({
      where: { id: redemptionId },
    });
    if (!redemption) throw new NotFoundException('Redemption not found');
    if (redemption.status === 'voided') return redemption;

    const updated = await this.prisma.couponRedemption.update({
      where: { id: redemptionId },
      data: {
        status: 'voided',
        voidedAt: new Date(),
        voidedById: actor.id,
        metadata: JSON.stringify({
          ...(redemption.metadata ? JSON.parse(redemption.metadata) : {}),
          voidReason: reason ?? null,
        }),
      },
    });

    await this.audit.record({
      actor,
      action: 'COUPON_REDEMPTION_VOIDED',
      entityType: 'CouponRedemption',
      entityId: redemptionId,
      before: redemption,
      after: updated,
      metadata: { reason },
    });

    return updated;
  }

  private async redemptionResponse(redemption: any, couponId: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id: redemption.promotionalItemId },
      include: { business: true, brand: true, coupon: true, offerDetail: true },
    });
    return {
      redemption,
      remainingGlobal: null,
      remainingForCustomer: null,
      offer: item ? mapCustomerItem(item, { isSaved: false }) : null,
      couponId,
      idempotentReplay: true,
    };
  }

  private async decorateRedemptions(rows: any[]) {
    const itemIds = [...new Set(rows.map((row) => row.promotionalItemId))];
    const items = itemIds.length
      ? await this.prisma.promotionalItem.findMany({
          where: { id: { in: itemIds } },
          include: { business: true, brand: true, coupon: true, offerDetail: true },
        })
      : [];
    const itemMap = new Map(items.map((item) => [item.id, item]));
    return rows.map((row) => ({
      ...row,
      offer: itemMap.has(row.promotionalItemId)
        ? mapCustomerItem(itemMap.get(row.promotionalItemId)!, {
            isSaved: false,
          })
        : null,
    }));
  }
}
