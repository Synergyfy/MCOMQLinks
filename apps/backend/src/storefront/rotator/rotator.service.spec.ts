import { BadRequestException } from '@nestjs/common';
import { RotatorService } from './rotator.service';
import { RotatorCacheService } from './rotator-cache.service';
import { TrackingService } from '../../tracking/tracking.service';

const NOW = new Date('2026-06-01T12:00:00Z');
const ACTIVE_START = new Date('2026-01-01T00:00:00Z');
const ACTIVE_END = new Date('2030-01-01T00:00:00Z');

function makeBusiness(overrides: Record<string, any> = {}) {
  return {
    id: 'biz-1',
    name: 'Business One',
    logoUrl: null,
    status: 'active',
    subscriptionStatus: 'active',
    planExpiresAt: null,
    user: { membership: null },
    ...overrides,
  };
}

function makeContent(overrides: Record<string, any> = {}) {
  return {
    id: 'promo-1',
    itemType: 'OFFER',
    title: 'Offer One',
    shortDescription: 'Description one',
    imageUrl: 'https://example.com/one.jpg',
    mediaType: 'image',
    destinationType: 'INTERNAL',
    destinationUrl: null,
    ctaLabel: 'Claim',
    ctaType: 'claim',
    status: 'approved',
    startDate: ACTIVE_START,
    endDate: ACTIVE_END,
    legacyOfferId: 'offer-1',
    coupon: null,
    ...overrides,
  };
}

function makeItem(overrides: Record<string, any> = {}) {
  return {
    id: 'ri-1',
    promotionalItemId: 'promo-1',
    businessId: 'biz-1',
    position: 0,
    weight: 1,
    priority: 0,
    status: 'included',
    startDate: null,
    endDate: null,
    scarcityLimit: null,
    deliveredCount: 0,
    claimCount: 0,
    pausedAt: null,
    pauseReason: null,
    promotionalItem: makeContent(),
    business: makeBusiness(),
    ...overrides,
  };
}

function makeHighStreet(options: {
  rotator?: Record<string, any> | null;
  items?: any[];
}) {
  const rotator = options.rotator === null ? null : options.rotator ?? {};
  return {
    id: 'hs-1',
    slug: 'peckham-high-street',
    name: 'Peckham High Street',
    campaignName: 'Peckham Local',
    city: 'London',
    borough: 'Southwark',
    postcode: 'SE15',
    status: 'active',
    isActive: true,
    scope: 'hyperlocal',
    rotators:
      rotator === null
        ? []
        : [
            {
              id: 'rot-1',
              slug: 'peckham-high-street-rotator',
              name: 'Peckham High Street Rotator',
              rotatorType: 'HIGH_STREET',
              status: 'active',
              strategy: 'sequential',
              fallbackBehavior: 'default',
              customLink: null,
              pointer: 0,
              lastItemId: null,
              startDate: null,
              endDate: null,
              items: options.items ?? [makeItem()],
              ...rotator,
            },
          ],
  };
}

interface HarnessOptions {
  highStreet?: any;
  dynamic?: {
    pointer?: number;
    lastItemId?: string | null;
    status?: string;
    startDate?: Date | null;
    endDate?: Date | null;
    items?: Array<Record<string, any>>;
  };
}

function makeHarness(options: HarnessOptions = {}) {
  const highStreet = options.highStreet ?? makeHighStreet({});
  const dynamic = options.dynamic ?? {};
  const dynamicItems =
    dynamic.items ??
    highStreet.rotators[0].items.map((item: any) => ({
      id: item.id,
      status: item.status,
      startDate: item.startDate,
      endDate: item.endDate,
      scarcityLimit: item.scarcityLimit,
      deliveredCount: item.deliveredCount,
      claimCount: item.claimCount,
    }));

  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([
      {
        pointer: dynamic.pointer ?? 0,
        lastItemId: dynamic.lastItemId ?? null,
        status: dynamic.status ?? 'active',
        startDate: dynamic.startDate ?? null,
        endDate: dynamic.endDate ?? null,
      },
    ]),
    rotatorItem: {
      findMany: jest.fn().mockResolvedValue(dynamicItems),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    rotator: {
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    offer: { update: jest.fn().mockResolvedValue({}) },
    activity: {
      create: jest
        .fn()
        .mockImplementation(async ({ data }) => ({ id: 'activity-1', ...data })),
    },
    trackingEvent: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest
        .fn()
        .mockImplementation(async ({ data }) => ({
          id: 'tracking-1',
          ...data,
        })),
    },
  };

  const prisma: any = {
    highStreet: {
      findFirst: jest.fn().mockResolvedValue(highStreet),
    },
    rotator: {
      findUnique: jest.fn().mockImplementation(async ({ where, select }) => {
        if (select?.highStreetId) {
          return highStreet.rotators.length
            ? { highStreetId: highStreet.id }
            : null;
        }
        if (!highStreet.rotators.length || where.id !== 'rot-1') return null;
        return {
          ...highStreet.rotators[0],
          highStreet,
          group: null,
          business: null,
          brand: null,
          campaign: null,
          pointer: dynamic.pointer ?? 0,
          lastItemId: dynamic.lastItemId ?? null,
          status: dynamic.status ?? 'active',
          startDate: dynamic.startDate ?? null,
          endDate: dynamic.endDate ?? null,
        };
      }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    rotatorItem: {
      findMany: jest.fn().mockResolvedValue(dynamicItems),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    offer: {
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
    },
    activity: {
      create: jest.fn(),
    },
    $transaction: jest.fn(async (callback: any) => callback(tx)),
  };

  const cache = new RotatorCacheService();
  const tracking = new TrackingService(prisma);
  const service = new RotatorService(prisma, cache, tracking);
  return { service, prisma, tx, cache, highStreet };
}

describe('RotatorService (Phase 2 delivery engine)', () => {
  it('advances sequential rotation from the last shown item', async () => {
    const items = [
      makeItem({ id: 'ri-1', position: 0 }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        position: 1,
        promotionalItem: makeContent({
          id: 'promo-2',
          title: 'Offer Two',
          legacyOfferId: 'offer-2',
        }),
      }),
    ];
    const { service, tx } = makeHarness({
      highStreet: makeHighStreet({ items }),
      dynamic: { lastItemId: 'ri-1' },
    });

    const result = await service.getNext('hs-1', { now: NOW });

    expect(result.item.rotatorItemId).toBe('ri-2');
    expect(result.item.offerId).toBe('offer-2');
    expect(tx.rotator.update).toHaveBeenCalledWith({
      where: { id: 'rot-1' },
      data: { pointer: 0, lastItemId: 'ri-2' },
    });
    expect(tx.activity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'IMPRESSION',
          rotatorId: 'rot-1',
          rotatorItemId: 'ri-2',
          businessId: 'biz-1',
        }),
      }),
    );
  });

  it('excludes a suspended business from the eligible pool', async () => {
    const items = [
      makeItem({ id: 'ri-1' }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        businessId: 'biz-2',
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
        business: makeBusiness({
          id: 'biz-2',
          name: 'Suspended Business',
          subscriptionStatus: 'suspended',
        }),
      }),
    ];
    const { service } = makeHarness({
      highStreet: makeHighStreet({ items }),
    });

    const experience = await service.getExperience('hs-1', { now: NOW });

    expect(experience.items.map((item) => item.rotatorItemId)).toEqual([
      'ri-1',
    ]);
  });

  it('skips paused items and expired content', async () => {
    const items = [
      makeItem({ id: 'ri-1' }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        status: 'paused',
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
      }),
      makeItem({
        id: 'ri-3',
        promotionalItemId: 'promo-3',
        promotionalItem: makeContent({
          id: 'promo-3',
          legacyOfferId: 'offer-3',
          endDate: new Date('2025-01-01'),
        }),
      }),
    ];
    const { service } = makeHarness({
      highStreet: makeHighStreet({ items }),
    });

    const experience = await service.getExperience('hs-1', { now: NOW });

    expect(experience.items.map((item) => item.rotatorItemId)).toEqual([
      'ri-1',
    ]);
  });

  it('does not deliver an item beyond its scarcity limit', async () => {
    const items = [
      makeItem({
        id: 'ri-1',
        scarcityLimit: 2,
        deliveredCount: 2,
      }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        scarcityLimit: 5,
        deliveredCount: 1,
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
      }),
    ];
    const { service } = makeHarness({
      highStreet: makeHighStreet({ items }),
    });

    const result = await service.getNext('hs-1', { now: NOW });

    expect(result.item.rotatorItemId).toBe('ri-2');
  });

  it('returns the branded fallback when every item is ineligible', async () => {
    const items = [
      makeItem({
        id: 'ri-1',
        status: 'paused',
      }),
    ];
    const { service } = makeHarness({
      highStreet: makeHighStreet({ items }),
    });

    const result = await service.getNext('hs-1', { now: NOW });

    expect(result.item.rotatorItemId).toBe('fallback-branded');
    expect(result.totalEligible).toBe(0);
  });

  it('respects configured weights for random rotation', async () => {
    const items = [
      makeItem({ id: 'ri-1', weight: 1 }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        weight: 3,
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
      }),
    ];
    const { service } = makeHarness({
      highStreet: makeHighStreet({
        rotator: { strategy: 'random' },
        items,
      }),
    });

    const result = await service.getNext('hs-1', {
      now: NOW,
      random: () => 0.8,
    });

    expect(result.item.rotatorItemId).toBe('ri-2');
  });

  it('walks the weighted split cycle without duplicating rows', async () => {
    const items = [
      makeItem({ id: 'ri-1', weight: 1 }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        weight: 3,
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
      }),
    ];
    const { service, tx } = makeHarness({
      highStreet: makeHighStreet({
        rotator: { strategy: 'split' },
        items,
      }),
      dynamic: { pointer: 3 },
    });

    const result = await service.getNext('hs-1', { now: NOW });

    expect(result.item.rotatorItemId).toBe('ri-2');
    expect(tx.rotator.update).toHaveBeenCalledWith({
      where: { id: 'rot-1' },
      data: { pointer: 0, lastItemId: 'ri-2' },
    });
  });

  it('previews without advancing the pointer or recording activity', async () => {
    const items = [
      makeItem({ id: 'ri-1' }),
      makeItem({
        id: 'ri-2',
        promotionalItemId: 'promo-2',
        promotionalItem: makeContent({ id: 'promo-2', legacyOfferId: 'offer-2' }),
      }),
    ];
    const { service, tx } = makeHarness({
      highStreet: makeHighStreet({ items }),
    });

    const preview = await service.preview('rot-1', { count: 4, now: NOW });

    expect(preview.items).toHaveLength(4);
    expect(preview.items.map((item) => item.rotatorItemId)).toEqual([
      'ri-1',
      'ri-2',
      'ri-1',
      'ri-2',
    ]);
    expect(tx.rotator.updateMany).not.toHaveBeenCalled();
    expect(tx.activity.create).not.toHaveBeenCalled();
  });

  it('returns a fallback when the High Street is paused', async () => {
    const highStreet = makeHighStreet({});
    highStreet.status = 'paused';
    highStreet.isActive = false;
    const { service } = makeHarness({ highStreet });

    const experience = await service.getExperience('hs-1', { now: NOW });

    expect(experience.items).toEqual([]);
    expect(experience.fallback.type).toBe('default');
  });

  it('records rotator context when tracking an engagement', async () => {
    const { service, tx } = makeHarness({});

    await service.trackAction('hs-1', 'offer-1', 'CLAIM', {
      sessionId: 'session-1',
      email: 'customer@example.com',
    });

    expect(tx.rotatorItem.update).toHaveBeenCalledWith({
      where: { id: 'ri-1' },
      data: { claimCount: { increment: 1 } },
    });
    expect(tx.offer.update).toHaveBeenCalledWith({
      where: { id: 'offer-1' },
      data: { claims: { increment: 1 } },
    });
    expect(tx.activity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'CLAIM',
          rotatorId: 'rot-1',
          rotatorItemId: 'ri-1',
          promotionalItemId: 'promo-1',
          sessionId: 'session-1',
          // Phase 4: PII is never written into the Activity projection.
          metadata: null,
        }),
      }),
    );
  });

  it('rejects unsupported tracking types', async () => {
    const { service } = makeHarness({});

    await expect(
      service.trackAction('hs-1', 'offer-1', 'NOT_A_REAL_EVENT'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
