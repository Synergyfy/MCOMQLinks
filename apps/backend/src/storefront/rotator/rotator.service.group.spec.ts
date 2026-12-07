import { RotatorService } from './rotator.service';
import { RotatorCacheService } from './rotator-cache.service';
import { TrackingService } from '../../tracking/tracking.service';

const NOW = new Date('2026-06-01T12:00:00Z');
const ACTIVE_START = new Date('2026-01-01T00:00:00Z');
const ACTIVE_END = new Date('2030-01-01T00:00:00Z');

function makeContent(id: string, title: string, overrides: Record<string, any> = {}) {
  return {
    id,
    itemType: 'OFFER',
    title,
    shortDescription: `${title} description`,
    imageUrl: null,
    mediaType: 'image',
    destinationType: 'INTERNAL',
    destinationUrl: null,
    ctaLabel: 'Claim',
    ctaType: 'claim',
    status: 'approved',
    startDate: ACTIVE_START,
    endDate: ACTIVE_END,
    offerDetail: null,
    coupon: null,
    ...overrides,
  };
}

function makeItem(options: {
  id: string;
  promoId: string;
  title: string;
  campaignId: string;
}) {
  return {
    id: options.id,
    rotatorId: '',
    promotionalItemId: options.promoId,
    businessId: 'biz-1',
    brandId: null,
    campaignId: options.campaignId,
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
    promotionalItem: makeContent(options.promoId, options.title),
    campaign: {
      id: options.campaignId,
      campaignType: 'GROUP',
      status: 'active',
      disclosure: null,
      startDate: ACTIVE_START,
      endDate: ACTIVE_END,
    },
    business: {
      id: 'biz-1',
      name: 'Business One',
      logoUrl: null,
      status: 'active',
      subscriptionStatus: 'active',
      planExpiresAt: null,
      user: { membership: null },
    },
    brand: null,
  };
}

function makeCampaign(options: {
  id: string;
  name: string;
  priority: number;
  status?: string;
  startDate?: Date | null;
  endDate?: Date | null;
  item: ReturnType<typeof makeItem>;
}) {
  const rotatorId = `rot-${options.id}`;
  return {
    id: options.id,
    slug: `campaign-${options.id}`,
    name: options.name,
    campaignType: 'GROUP',
    status: options.status ?? 'active',
    groupPriority: options.priority,
    objective: '',
    startDate: options.startDate ?? ACTIVE_START,
    endDate: options.endDate ?? ACTIVE_END,
    disclosure: null,
    rotators: [
      {
        id: rotatorId,
        slug: `rotator-${options.id}`,
        name: `${options.name} Rotator`,
        rotatorType: 'GROUP',
        status: 'active',
        strategy: 'sequential',
        fallbackBehavior: 'default',
        customLink: null,
        pointer: 0,
        lastItemId: null,
        startDate: null,
        endDate: null,
        items: [{ ...options.item, rotatorId }],
      },
    ],
  };
}

function makeHarness(options: {
  campaigns: Array<ReturnType<typeof makeCampaign>>;
  masterItemStatus?: string;
}) {
  const group = {
    id: 'group-1',
    slug: 'peckham-independents',
    name: 'Peckham Independents',
    description: '',
    highStreetId: null,
    status: 'active',
    highStreet: null,
    campaigns: options.campaigns,
  };

  const rotatorRows = new Map<string, any>();
  const dynamicItems = new Map<string, any[]>();
  for (const campaign of options.campaigns) {
    const rotator = campaign.rotators[0];
    rotatorRows.set(rotator.id, rotator);
    dynamicItems.set(
      rotator.id,
      rotator.items.map((item: any) => ({
        id: item.id,
        status:
          campaign.groupPriority === 0 && options.masterItemStatus
            ? options.masterItemStatus
            : item.status,
        startDate: item.startDate,
        endDate: item.endDate,
        scarcityLimit: item.scarcityLimit,
        deliveredCount: item.deliveredCount,
        claimCount: item.claimCount,
      })),
    );
  }

  const tx = {
    $queryRaw: jest.fn().mockImplementation((_strings: unknown, ...values: any[]) => {
      const rotator = rotatorRows.get(values[0]);
      return Promise.resolve([
        {
          pointer: rotator?.pointer ?? 0,
          lastItemId: rotator?.lastItemId ?? null,
          status: rotator?.status ?? 'active',
          startDate: rotator?.startDate ?? null,
          endDate: rotator?.endDate ?? null,
        },
      ]);
    }),
    rotatorItem: {
      findMany: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(dynamicItems.get(where.rotatorId) ?? []),
      ),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    rotator: {
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    trackingEvent: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async ({ data }: any) => ({
        id: 'tracking-1',
        ...data,
      })),
    },
  };

  const prisma: any = {
    group: {
      findFirst: jest.fn().mockResolvedValue(group),
    },
    groupMembership: {
      findMany: jest.fn().mockResolvedValue([{ businessId: 'biz-1' }]),
    },
    rotator: {
      findUnique: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(rotatorRows.get(where.id) ?? null),
      ),
    },
    rotatorItem: {
      findMany: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(dynamicItems.get(where.rotatorId) ?? []),
      ),
    },
    $transaction: jest.fn(async (callback: any) => callback(tx)),
  };

  const cache = new RotatorCacheService();
  const tracking = new TrackingService(prisma);
  const service = new RotatorService(prisma, cache, tracking);
  return { service, prisma, cache, group };
}

function masterAndSub(masterOverrides: Partial<ReturnType<typeof makeCampaign>> = {}) {
  return [
    makeCampaign({
      id: 'master',
      name: 'Master Campaign',
      priority: 0,
      item: makeItem({
        id: 'ri-master',
        promoId: 'promo-master',
        title: 'Master Offer',
        campaignId: 'master',
      }),
      ...masterOverrides,
    }),
    makeCampaign({
      id: 'sub',
      name: 'Sub Campaign',
      priority: 1,
      item: makeItem({
        id: 'ri-sub',
        promoId: 'promo-sub',
        title: 'Sub Offer',
        campaignId: 'sub',
      }),
    }),
  ];
}

describe('RotatorService group campaign hierarchy', () => {
  it('serves the master campaign when it is eligible', async () => {
    const { service } = makeHarness({ campaigns: masterAndSub() });

    const experience = await service.getGroupExperience('peckham-independents', {
      now: NOW,
    });

    expect(experience.items.map((item) => item.rotatorItemId)).toEqual([
      'ri-master',
    ]);
    expect(experience.campaign?.name).toBe('Master Campaign');
  });

  it('falls back to the next campaign when the master has expired', async () => {
    const { service } = makeHarness({
      campaigns: masterAndSub({
        endDate: new Date('2026-05-01T00:00:00Z'),
      }),
    });

    const experience = await service.getGroupExperience('peckham-independents', {
      now: NOW,
    });

    expect(experience.items.map((item) => item.rotatorItemId)).toEqual([
      'ri-sub',
    ]);
    expect(experience.campaign?.name).toBe('Sub Campaign');
  });

  it('falls back to the next campaign when the master has no eligible promotion', async () => {
    const { service } = makeHarness({
      campaigns: masterAndSub(),
      masterItemStatus: 'paused',
    });

    const result = await service.getGroupNext('peckham-independents', {
      now: NOW,
    });

    expect(result.item.rotatorItemId).toBe('ri-sub');
    expect(result.campaign?.name).toBe('Sub Campaign');
  });
});
