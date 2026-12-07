import { ConflictException } from '@nestjs/common';
import { CustomerCouponsService } from './customer-coupons.service';

function makeService(overrides: Record<string, any> = {}) {
  const now = new Date();
  const coupon = {
    id: 'coupon-1',
    code: 'STYLE10',
    maxRedemptions: 2,
    perCustomerLimit: 1,
    terms: 'Minimum spend',
    promotionalItem: {
      id: 'item-1',
      title: '£10 off',
      shortDescription: '',
      status: 'approved',
      archivedAt: null,
      startDate: new Date(now.getTime() - 1000),
      endDate: new Date(now.getTime() + 100000),
      businessId: 'business-1',
      coupon: { id: 'coupon-1', code: 'STYLE10', maxRedemptions: 2, perCustomerLimit: 1 },
      business: { id: 'business-1', status: 'active', subscriptionStatus: 'active' },
      brand: null,
      offerDetail: { redemptionInstructions: 'Show at till', terms: null },
    },
  };

  const prisma: any = {
    coupon: { findUnique: jest.fn().mockResolvedValue(coupon) },
    couponRedemption: {
      findUnique: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockImplementation(({ data }) => ({
        id: 'redemption-1',
        ...data,
        redeemedAt: now,
        status: 'recorded',
      })),
      update: jest.fn().mockImplementation(({ data }) => ({
        id: 'redemption-1',
        customerId: 'customer-1',
        couponId: 'coupon-1',
        promotionalItemId: 'item-1',
        code: 'STYLE10',
        status: 'recorded',
        redeemedAt: now,
        ...data,
      })),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    promotionalItem: {
      findUnique: jest.fn().mockResolvedValue(coupon.promotionalItem),
      findMany: jest.fn().mockResolvedValue([]),
    },
    savedOffer: { findMany: jest.fn().mockResolvedValue([]) },
    customerBusinessFollow: { findMany: jest.fn().mockResolvedValue([]) },
    customerGroupFollow: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((callback) => callback(prisma)),
    ...overrides,
  };

  const scope: any = {
    getProfile: jest.fn().mockResolvedValue({
      id: 'customer-1',
      status: 'active',
      analyticsOptIn: true,
    }),
  };
  const tracking: any = {
    record: jest.fn().mockResolvedValue({ trackingEventId: 'event-1' }),
  };
  const audit: any = { record: jest.fn().mockResolvedValue(undefined) };

  return {
    service: new CustomerCouponsService(prisma, scope, tracking, audit),
    prisma,
    tracking,
  };
}

const user: any = { id: 'user-1', role: 'CUSTOMER' };

describe('CustomerCouponsService', () => {
  it('records one redemption when limits allow', async () => {
    const { service, prisma, tracking } = makeService();
    const result = await service.redeem(user, 'coupon-1', {
      idempotencyKey: 'key-1',
    });

    expect(prisma.couponRedemption.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerId: 'customer-1',
          couponId: 'coupon-1',
          idempotencyKey: 'key-1',
        }),
      }),
    );
    expect(tracking.record).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'REDEMPTION',
        customerId: 'customer-1',
      }),
      expect.anything(),
    );
    expect(result.remainingForCustomer).toBe(0);
  });

  it('rejects when the global limit is reached', async () => {
    const { service, prisma } = makeService();
    prisma.couponRedemption.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(0);

    await expect(
      service.redeem(user, 'coupon-1', { idempotencyKey: 'key-1' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.couponRedemption.create).not.toHaveBeenCalled();
  });

  it('rejects when the per-customer limit is reached', async () => {
    const { service, prisma } = makeService();
    prisma.couponRedemption.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);

    await expect(
      service.redeem(user, 'coupon-1', { idempotencyKey: 'key-1' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns the original redemption for a repeated idempotency key', async () => {
    const { service, prisma } = makeService();
    prisma.couponRedemption.findUnique.mockResolvedValue({
      id: 'redemption-1',
      customerId: 'customer-1',
      couponId: 'coupon-1',
      promotionalItemId: 'item-1',
      code: 'STYLE10',
      status: 'recorded',
      redeemedAt: new Date(),
    });

    const result = await service.redeem(user, 'coupon-1', {
      idempotencyKey: 'key-1',
    });

    expect(result.idempotentReplay).toBe(true);
    expect(prisma.couponRedemption.create).not.toHaveBeenCalled();
  });

  it('does not link customer activity when analytics consent is denied', async () => {
    const { service, tracking, prisma } = makeService();
    (service as any).scope = {
      getProfile: jest.fn().mockResolvedValue({
        id: 'customer-1',
        status: 'active',
        analyticsOptIn: false,
      }),
    };
    prisma.couponRedemption.findUnique.mockResolvedValue(null);

    await service.redeem(user, 'coupon-1', { idempotencyKey: 'key-1' });

    expect(tracking.record).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: null }),
      expect.anything(),
    );
  });
});
