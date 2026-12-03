import { BadRequestException } from '@nestjs/common';
import { StorefrontService } from './storefront.service';

function makeOffer(id: string, businessId: string, overrides: Record<string, any> = {}) {
  return {
    id,
    businessId,
    businessName: `Business ${businessId}`,
    headline: `Offer ${id}`,
    description: 'description',
    imageUrl: 'https://example.com/image.jpg',
    scans: 0,
    claims: 0,
    activeViewers: 0,
    startDate: new Date('2026-01-01'),
    endDate: new Date('2030-01-01'),
    ctaLabel: 'Claim',
    ctaType: 'claim',
    leadDestination: '',
    redemptionCode: 'SECRET',
    mediaType: 'image',
    status: 'approved',
    visibility: 'hyperlocal',
    isPremium: false,
    createdAt: new Date('2026-01-01'),
    ...overrides,
  };
}

function makeConfig(overrides: Record<string, any> = {}) {
  return {
    id: 'cfg-1',
    type: 'sequential',
    fallbackBehavior: 'default',
    customLink: null,
    offerSequence: '[]',
    weights: '{}',
    scarcityLimits: '{}',
    pointer: 0,
    ...overrides,
  };
}

function makeLocation(overrides: Record<string, any> = {}) {
  return {
    id: 'loc-1',
    slug: 'loc-1',
    name: 'Peckham High Street',
    campaignName: 'Peckham Local',
    scope: 'hyperlocal',
    isActive: true,
    rotatorConfig: makeConfig(),
    ...overrides,
  };
}

function makeService(options: {
  location?: any;
  offers?: any[];
  profiles?: any[];
}) {
  const prisma: any = {
    location: {
      findUnique: jest.fn().mockImplementation(async ({ where }) => {
        if (!options.location) return null;
        return where.id === options.location.id || where.slug === options.location.slug
          ? options.location
          : null;
      }),
    },
    offer: {
      findMany: jest.fn().mockResolvedValue(options.offers || []),
      findUnique: jest.fn().mockResolvedValue((options.offers || [])[0] || null),
      update: jest.fn().mockResolvedValue({}),
    },
    businessProfile: {
      findMany: jest.fn().mockResolvedValue(options.profiles || []),
    },
    activity: {
      create: jest.fn().mockImplementation(async ({ data }) => ({ id: 'activity-1', ...data })),
    },
    rotatorConfig: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };

  return { service: new StorefrontService(prisma), prisma };
}

describe('StorefrontService (Phase 0 real rotator contract)', () => {
  it('returns the branded fallback when the location is unknown', async () => {
    const { service } = makeService({ location: null });

    const result = await service.getNextOffer('missing');

    expect(result.offer.id).toBe('fallback-branded');
    expect(result.location.id).toBe('unknown');
  });

  it('returns the branded pool fallback when the location is unknown', async () => {
    const { service } = makeService({ location: null });

    const result = await service.getOfferPool('missing');

    expect(result.offers).toHaveLength(1);
    expect(result.offers[0].id).toBe('fallback-branded');
    expect(result.exposureType).toBe('fallback');
  });

  it('follows the configured sequence and advances the pointer', async () => {
    const location = makeLocation({
      rotatorConfig: makeConfig({ offerSequence: JSON.stringify(['offer-2']) }),
    });
    const offers = [makeOffer('offer-1', 'biz-1'), makeOffer('offer-2', 'biz-1')];
    const { service, prisma } = makeService({
      location,
      offers,
      profiles: [
        { id: 'biz-1', name: 'Business biz-1', subscriptionStatus: 'active', planExpiresAt: null, user: null },
      ],
    });

    const result = await service.getNextOffer('loc-1');

    expect(result.offer.id).toBe('offer-2');
    expect(result.offer.redemptionCode).toBeUndefined();
    expect(prisma.rotatorConfig.updateMany).toHaveBeenCalledWith({
      where: { id: 'cfg-1', pointer: 0 },
      data: { pointer: 1 },
    });
    expect(prisma.offer.update).toHaveBeenCalledWith({
      where: { id: 'offer-2' },
      data: { scans: { increment: 1 } },
    });
  });

  it('excludes suspended businesses from the pool', async () => {
    const location = makeLocation();
    const offers = [makeOffer('offer-1', 'biz-1'), makeOffer('offer-2', 'biz-2')];
    const { service } = makeService({
      location,
      offers,
      profiles: [
        { id: 'biz-1', name: 'Suspended', subscriptionStatus: 'suspended', planExpiresAt: null, user: null },
        { id: 'biz-2', name: 'Active', subscriptionStatus: 'active', planExpiresAt: null, user: null },
      ],
    });

    const result = await service.getOfferPool('loc-1');

    expect(result.offers.map((offer: any) => offer.id)).toEqual(['offer-2']);
    expect(result.exposureType).toBe('hyperlocal');
  });

  it('uses the legacy business name when businessId is null', async () => {
    const location = makeLocation();
    const legacy = makeOffer('offer-legacy', null as any, {
      businessId: null,
      businessName: 'Legacy Shop',
    });
    const { service } = makeService({
      location,
      offers: [legacy],
      profiles: [
        { id: 'biz-legacy', name: 'Legacy Shop', subscriptionStatus: 'suspended', planExpiresAt: null, user: null },
      ],
    });

    const result = await service.getOfferPool('loc-1');

    expect(result.offers[0].id).toBe('fallback-branded');
  });

  it('accepts quick_claim and persists lead contact in metadata', async () => {
    const offer = makeOffer('offer-1', 'biz-1');
    const { service, prisma } = makeService({ location: makeLocation(), offers: [offer] });

    await service.trackAction('loc-1', 'offer-1', 'QUICK_CLAIM', {
      email: 'customer@example.com',
      phone: '+44 7700 900000',
    });

    expect(prisma.activity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'QUICK_CLAIM',
        offerId: 'offer-1',
        metadata: JSON.stringify({
          email: 'customer@example.com',
          phone: '+44 7700 900000',
        }),
      }),
    });
  });

  it('rejects unknown tracking types and invalid lead email addresses', async () => {
    const offer = makeOffer('offer-1', 'biz-1');
    const { service } = makeService({ location: makeLocation(), offers: [offer] });

    await expect(
      service.trackAction('loc-1', 'offer-1', 'NOT_A_REAL_EVENT'),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.trackAction('loc-1', 'offer-1', 'QUICK_CLAIM', {
        email: 'not-an-email',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
