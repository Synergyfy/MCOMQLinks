import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CAMPAIGN_STATUS,
  CAMPAIGN_TYPE,
  CONTENT_STATUS,
  PUBLIC_CAMPAIGN_STATUSES,
  PUBLIC_ROTATOR_STATUSES,
  ROTATION_STRATEGIES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_TYPE,
  type RotationStrategy,
} from '../../common/domain.constants';
import { RotatorCacheService } from './rotator-cache.service';
import { TrackingService } from '../../tracking/tracking.service';
import { FEATURES } from '../../config/feature-flags';
import {
  orderItems,
  selectByStrategy,
  type RandomSource,
} from './rotator.strategy';
import type {
  EligibleRotatorItem,
  PublicHighStreetExperience,
  PublicRotatorExperience,
  PublicRotatorItem,
  PublicRotatorNextResult,
  RotatorBrandSummary,
  RotatorBusinessSummary,
  RotatorCampaignSummary,
  RotatorContextType,
  RotatorDefinition,
  RotatorDynamicState,
  RotatorFallback,
  RotatorGroupSummary,
  RotatorItemDefinition,
  RotatorNextResult,
  RotatorTrackingContext,
} from './rotator.types';

const highStreetInclude = {
  rotators: {
    where: { rotatorType: ROTATOR_TYPE.HIGH_STREET },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: {
      items: {
        orderBy: [
          { priority: 'desc' as const },
          { position: 'asc' as const },
        ],
        include: {
          promotionalItem: {
            include: { offerDetail: true, coupon: true },
          },
          campaign: {
            select: {
              id: true,
              campaignType: true,
              status: true,
              disclosure: true,
              startDate: true,
              endDate: true,
            },
          },
          business: {
            include: {
              user: {
                include: {
                  membership: {
                    include: { planVariant: true },
                  },
                },
              },
            },
          },
          brand: true,
        },
      },
    },
  },
} satisfies Prisma.HighStreetInclude;

type HighStreetWithRotator = Prisma.HighStreetGetPayload<{
  include: typeof highStreetInclude;
}>;

const rotatorItemInclude = {
  promotionalItem: {
    include: { offerDetail: true, coupon: true },
  },
  campaign: {
    select: {
      id: true,
      campaignType: true,
      status: true,
      disclosure: true,
      startDate: true,
      endDate: true,
    },
  },
  business: {
    include: {
      user: {
        include: {
          membership: {
            include: { planVariant: true },
          },
        },
      },
    },
  },
  brand: true,
} satisfies Prisma.RotatorItemInclude;

const rotatorContextInclude = {
  highStreet: true,
  group: true,
  business: {
    include: {
      user: {
        include: {
          membership: {
            include: { planVariant: true },
          },
        },
      },
    },
  },
  brand: true,
  campaign: {
    include: {
      group: true,
      business: true,
      brand: true,
      targets: {
        where: { status: 'active' },
        select: { highStreetId: true, rotatorId: true },
      },
    },
  },
  items: {
    orderBy: [
      { priority: 'desc' as const },
      { position: 'asc' as const },
    ],
    include: rotatorItemInclude,
  },
} satisfies Prisma.RotatorInclude;

type RotatorWithContext = Prisma.RotatorGetPayload<{
  include: typeof rotatorContextInclude;
}>;

type RotatorItemWithContext = Prisma.RotatorItemGetPayload<{
  include: typeof rotatorItemInclude;
}>;

type RotatorSource = Pick<
  RotatorWithContext,
  | 'id'
  | 'slug'
  | 'name'
  | 'rotatorType'
  | 'status'
  | 'strategy'
  | 'fallbackBehavior'
  | 'customLink'
  | 'pointer'
  | 'lastItemId'
  | 'startDate'
  | 'endDate'
> & { items: RotatorItemWithContext[] };

interface GroupSource {
  id: string;
  slug: string;
  name: string;
  description: string;
  highStreetId: string | null;
  status: string;
  highStreet?: {
    city: string | null;
    borough: string | null;
    postcode: string | null;
  } | null;
}

interface CampaignSource {
  id: string;
  slug: string;
  name: string;
  campaignType: string;
  status: string;
  objective: string;
  startDate: Date | null;
  endDate: Date | null;
  disclosure: string | null;
}

interface BrandSource {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  status: string;
  disclosure: string | null;
}

interface BusinessSource {
  id: string;
  name: string;
  logoUrl: string | null;
  status: string;
  subscriptionStatus: string;
  planExpiresAt: Date | null;
  user?: {
    membership: {
      isActive: boolean;
      expiresAt: Date;
      planVariant: { configuration: string } | null;
    } | null;
  } | null;
}

type GroupWithCampaign = Prisma.GroupGetPayload<{
  include: {
    highStreet: true;
    campaigns: {
      include: {
        rotators: { include: typeof rotatorContextInclude };
      };
    };
  };
}>;

type CampaignWithContext = Prisma.CampaignGetPayload<{
  include: {
    group: { include: { highStreet: true } };
    business: true;
    brand: true;
    targets: { select: { highStreetId: true; rotatorId: true } };
    rotators: { include: typeof rotatorContextInclude };
  };
}>;

type BrandWithCampaign = Prisma.BrandGetPayload<{
  include: {
    campaigns: {
      include: {
        targets: { select: { highStreetId: true; rotatorId: true } };
        rotators: { include: typeof rotatorContextInclude };
      };
    };
  };
}>;

const TRACK_TYPES = new Set([
  'SCAN',
  'IMPRESSION',
  'CLAIM',
  'QUICK_CLAIM',
  'REDEMPTION',
  'VIEW',
  'CLICK',
  'DIRECTIONS',
  'CALL_CLICK',
  'REDIRECT',
  'ENGAGEMENT',
  'SAVE',
]);

const RETRYABLE = Symbol('retryable-selection');

class RetrySelectionError extends Error {
  readonly [RETRYABLE] = true;
}

interface SelectionOptions {
  now?: Date;
  random?: RandomSource;
  record?: boolean;
  tracking?: RotatorTrackingContext;
}

interface PreviewOptions {
  count?: number;
  strategy?: RotationStrategy;
  now?: Date;
}

@Injectable()
export class RotatorService {
  private readonly logger = new Logger(RotatorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RotatorCacheService,
    private readonly tracking: TrackingService,
  ) {}

  // -------------------------------------------------------------------------
  // Definition loading (cached expensive joins)
  // -------------------------------------------------------------------------

  async getDefinition(idOrSlug: string): Promise<RotatorDefinition | null> {
    const cacheKey = `hs:${idOrSlug}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const highStreet = await this.prisma.highStreet.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: highStreetInclude,
    });

    if (!highStreet) return null;

    const definition = this.toDefinition(highStreet);
    this.cacheDefinition(cacheKey, definition);
    return definition;
  }

  /**
   * Load the group's campaign hierarchy. The master campaign (lowest
   * groupPriority) is first; subsequent campaigns are fallbacks in order.
   */
  async getGroupDefinitions(idOrSlug: string): Promise<RotatorDefinition[]> {
    const cacheKey = `group-chain:${idOrSlug}`;
    const cached = this.cache.get<RotatorDefinition[]>(cacheKey);
    if (cached) return cached;

    const group = await this.prisma.group.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        highStreet: true,
        campaigns: {
          where: {
            campaignType: CAMPAIGN_TYPE.GROUP,
            status: { in: PUBLIC_CAMPAIGN_STATUSES as unknown as string[] },
          },
          orderBy: [{ groupPriority: 'asc' }, { createdAt: 'desc' }],
          include: {
            rotators: {
              take: 1,
              include: rotatorContextInclude,
            },
          },
        },
      },
    });
    if (!group) return [];

    const memberships = await this.prisma.groupMembership.findMany({
      where: { groupId: group.id, status: 'active' },
      select: { businessId: true },
    });
    const memberBusinessIds = memberships.map((row) => row.businessId);

    const definitions = group.campaigns.map((campaign) =>
      this.buildGroupDefinition(
        { ...group, campaigns: [campaign] },
        campaign.rotators[0] ?? undefined,
        memberBusinessIds,
      ),
    );

    this.cache.set(cacheKey, definitions);
    if (definitions[0]) {
      this.cache.set(`group:${idOrSlug}`, definitions[0]);
    }
    return definitions;
  }

  async getGroupDefinition(
    idOrSlug: string,
  ): Promise<RotatorDefinition | null> {
    const [definition] = await this.getGroupDefinitions(idOrSlug);
    return definition ?? null;
  }

  async getCampaignDefinition(
    idOrSlug: string,
    campaignType: string = CAMPAIGN_TYPE.BUSINESS,
  ): Promise<RotatorDefinition | null> {
    const cacheKey = `campaign:${campaignType}:${idOrSlug}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const campaign = await this.prisma.campaign.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        campaignType,
      },
      include: {
        group: { include: { highStreet: true } },
        business: true,
        brand: true,
        targets: {
          where: { status: 'active' },
          select: { highStreetId: true, rotatorId: true },
        },
        rotators: {
          take: 1,
          include: rotatorContextInclude,
        },
      },
    });
    if (!campaign) return null;

    const definition = this.buildCampaignDefinition(
      campaign,
      campaign.rotators[0] ?? undefined,
    );
    this.cacheDefinition(cacheKey, definition);
    return definition;
  }

  async getBrandDefinition(
    idOrSlug: string,
  ): Promise<RotatorDefinition | null> {
    const cacheKey = `brand:${idOrSlug}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const brand = await this.prisma.brand.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        campaigns: {
          where: {
            campaignType: CAMPAIGN_TYPE.BRAND,
            status: { in: PUBLIC_CAMPAIGN_STATUSES as unknown as string[] },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: {
            targets: {
              where: { status: 'active' },
              select: { highStreetId: true, rotatorId: true },
            },
            rotators: {
              take: 1,
              include: rotatorContextInclude,
            },
          },
        },
      },
    });
    if (!brand) return null;

    const campaign = brand.campaigns[0] ?? null;
    const definition = this.buildBrandDefinition(
      brand,
      campaign,
      campaign?.rotators[0] ?? undefined,
    );
    this.cacheDefinition(cacheKey, definition);
    return definition;
  }

  /**
   * Admin preview uses a rotator id rather than a public slug. The rotator's
   * context is resolved from its type so preview and live delivery share the
   * same eligibility and strategy code.
   */
  async getDefinitionByRotatorId(
    rotatorId: string,
  ): Promise<RotatorDefinition | null> {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: rotatorContextInclude,
    });
    if (!rotator) return null;

    const groupMemberBusinessIds =
      typeof rotator.groupId === 'string'
        ? (
            await this.prisma.groupMembership.findMany({
              where: { groupId: rotator.groupId, status: 'active' },
              select: { businessId: true },
            })
          ).map((row) => row.businessId)
        : [];

    return this.toDefinitionFromRotator(rotator, groupMemberBusinessIds);
  }

  // -------------------------------------------------------------------------
  // Public experience
  // -------------------------------------------------------------------------

  async getExperience(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicHighStreetExperience> {
    const definition = await this.getDefinition(idOrSlug);
    if (!definition) return this.emptyExperience(this.defaultFallback());

    const experience = await this.getExperienceForDefinition(
      definition,
      options.now,
    );
    return {
      highStreet: this.publicHighStreet(definition),
      rotator: experience.rotator,
      items: experience.items,
      fallback: experience.fallback,
    };
  }

  async getGroupExperience(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicRotatorExperience> {
    const definitions = await this.getGroupDefinitions(idOrSlug);
    if (definitions.length === 0) {
      return this.emptyPublicExperience('GROUP', this.defaultFallback());
    }

    let fallbackExperience: PublicRotatorExperience | null = null;
    for (const definition of definitions) {
      const experience = await this.getExperienceForDefinition(
        definition,
        options.now,
      );
      if (experience.items.length > 0) return experience;
      if (!fallbackExperience) fallbackExperience = experience;
    }
    return (
      fallbackExperience ??
      this.emptyPublicExperience('GROUP', this.defaultFallback())
    );
  }

  async getCampaignExperience(
    idOrSlug: string,
    campaignType: string,
    options: { now?: Date } = {},
  ): Promise<PublicRotatorExperience> {
    const definition = await this.getCampaignDefinition(
      idOrSlug,
      campaignType,
    );
    if (!definition) {
      return this.emptyPublicExperience(
        campaignType === CAMPAIGN_TYPE.BRAND
          ? 'BRAND'
          : 'BUSINESS_CAMPAIGN',
        this.defaultFallback(),
      );
    }
    return this.getExperienceForDefinition(definition, options.now);
  }

  async getBrandExperience(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicRotatorExperience> {
    const definition = await this.getBrandDefinition(idOrSlug);
    if (!definition) {
      return this.emptyPublicExperience('BRAND', this.defaultFallback());
    }
    return this.getExperienceForDefinition(definition, options.now);
  }

  private async getExperienceForDefinition(
    definition: RotatorDefinition,
    nowInput?: Date,
  ): Promise<PublicRotatorExperience> {
    const now = nowInput ?? new Date();
    const state = definition.rotator
      ? await this.getDynamicState(definition.rotator.id)
      : null;
    const eligible = state
      ? this.buildEligibleItems(definition, state, now)
      : [];
    const fallback = this.resolveFallback(definition);

    return {
      context: definition.context,
      group: definition.group,
      campaign: definition.campaign,
      brand: definition.brand,
      business: definition.business,
      rotator: definition.rotator ? this.publicRotator(definition) : null,
      items:
        definition.rotator && eligible.length > 0
          ? orderItems(eligible).map((item) => this.toPublicItem(item))
          : [],
      fallback,
    };
  }

  /**
   * Selects the next item and (by default) commits the pointer/counters and an
   * IMPRESSION event atomically.
   *
   * Sequential/scarcity/split take a row lock on the rotator so concurrent
   * scans are serialised and every request receives a valid item. Random
   * selection has no shared pointer and uses an atomic counter increment.
   */
  async getNext(
    idOrSlug: string,
    options: SelectionOptions = {},
  ): Promise<RotatorNextResult> {
    const definition = await this.getDefinition(idOrSlug);
    if (!definition) {
      return this.fallbackNext(this.defaultFallback());
    }
    const result = await this.getNextForDefinition(definition, options);
    return {
      highStreet: this.publicHighStreet(definition),
      rotator: result.rotator,
      item: result.item,
      totalEligible: result.totalEligible,
      fallback: result.fallback,
    };
  }

  async getGroupNext(
    idOrSlug: string,
    options: SelectionOptions = {},
  ): Promise<PublicRotatorNextResult> {
    const definitions = await this.getGroupDefinitions(idOrSlug);
    if (definitions.length === 0) {
      return this.fallbackPublicNext('GROUP', this.defaultFallback());
    }

    // Walk the master → sub-campaign chain. A campaign is skipped when it is
    // paused/inactive, outside its date window, or has no eligible promotion.
    let fallbackResult: PublicRotatorNextResult | null = null;
    for (const definition of definitions) {
      const result = await this.getNextForDefinition(definition, options);
      if (!this.isFallbackPublicItem(result.item)) return result;
      if (!fallbackResult) fallbackResult = result;
    }
    return (
      fallbackResult ??
      this.fallbackPublicNext('GROUP', this.defaultFallback())
    );
  }

  async getCampaignNext(
    idOrSlug: string,
    campaignType: string,
    options: SelectionOptions = {},
  ): Promise<PublicRotatorNextResult> {
    const definition = await this.getCampaignDefinition(
      idOrSlug,
      campaignType,
    );
    if (!definition) {
      return this.fallbackPublicNext(
        campaignType === CAMPAIGN_TYPE.BRAND
          ? 'BRAND'
          : 'BUSINESS_CAMPAIGN',
        this.defaultFallback(),
      );
    }
    return this.getNextForDefinition(definition, options);
  }

  async getBrandNext(
    idOrSlug: string,
    options: SelectionOptions = {},
  ): Promise<PublicRotatorNextResult> {
    const definition = await this.getBrandDefinition(idOrSlug);
    if (!definition) {
      return this.fallbackPublicNext('BRAND', this.defaultFallback());
    }
    return this.getNextForDefinition(definition, options);
  }

  private async getNextForDefinition(
    definition: RotatorDefinition,
    options: SelectionOptions = {},
  ): Promise<PublicRotatorNextResult> {
    const now = options.now ?? new Date();

    if (!definition.rotator) {
      return this.fallbackPublicNext(
        definition.context.type,
        this.defaultFallback(),
      );
    }

    const strategy = definition.rotator.strategy;

    if (options.record === false) {
      const state = await this.getDynamicState(definition.rotator.id);
      if (!state) {
        return this.fallbackPublicNext(
          definition.context.type,
          this.defaultFallback(),
        );
      }
      const eligible = this.buildEligibleItems(definition, state, now);
      const fallback = this.resolveFallback(definition);
      const selection = selectByStrategy(
        strategy,
        eligible,
        { pointer: state.pointer, lastItemId: state.lastItemId },
        options.random,
      );
      return {
        context: definition.context,
        group: definition.group,
        campaign: definition.campaign,
        brand: definition.brand,
        business: definition.business,
        rotator: this.publicRotator(definition),
        item: selection
          ? this.toPublicItem(selection.item)
          : this.buildFallbackItem(fallback),
        totalEligible: eligible.length,
        fallback,
      };
    }

    if (strategy !== ROTATION_STRATEGIES.RANDOM) {
      const result = await this.selectAndCommitLocked(
        definition,
        now,
        strategy,
        options.tracking,
      );
      return {
        context: definition.context,
        group: definition.group,
        campaign: definition.campaign,
        brand: definition.brand,
        business: definition.business,
        rotator: this.publicRotator(definition),
        item: result.item
          ? this.toPublicItem(result.item)
          : this.buildFallbackItem(result.fallback),
        totalEligible: result.totalEligible,
        fallback: result.fallback,
      };
    }

    const maxAttempts = 8;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const state = await this.getDynamicState(definition.rotator.id);
      if (!state) {
        return this.fallbackPublicNext(
          definition.context.type,
          this.defaultFallback(),
        );
      }

      const eligible = this.buildEligibleItems(definition, state, now);
      const fallback = this.resolveFallback(definition);

      if (
        !this.isRotatorPublic(definition, state, now) ||
        eligible.length === 0
      ) {
        return {
          context: definition.context,
        group: definition.group,
        campaign: definition.campaign,
        brand: definition.brand,
        business: definition.business,
          rotator: this.publicRotator(definition),
          item: this.buildFallbackItem(fallback),
          totalEligible: 0,
          fallback,
        };
      }

      const selection = selectByStrategy(
        strategy,
        eligible,
        { pointer: state.pointer, lastItemId: state.lastItemId },
        options.random,
      );

      if (!selection) {
        return {
          context: definition.context,
        group: definition.group,
        campaign: definition.campaign,
        brand: definition.brand,
        business: definition.business,
          rotator: this.publicRotator(definition),
          item: this.buildFallbackItem(fallback),
          totalEligible: eligible.length,
          fallback,
        };
      }

      const committed = await this.commitSelection(
        definition,
        state,
        selection.item,
        selection.nextPointer,
        selection.nextLastItemId,
        strategy,
        now,
        options.tracking,
      );

      if (committed) {
        return {
          context: definition.context,
        group: definition.group,
        campaign: definition.campaign,
        brand: definition.brand,
        business: definition.business,
          rotator: this.publicRotator(definition),
          item: this.toPublicItem(selection.item),
          totalEligible: eligible.length,
          fallback,
        };
      }
    }

    this.logger.warn(
      `Could not advance rotator ${definition.rotator.id} after ${maxAttempts} attempts`,
    );
    return this.fallbackPublicNext(
      definition.context.type,
      this.resolveFallback(definition),
    );
  }

  private async selectAndCommitLocked(
    definition: RotatorDefinition,
    now: Date,
    strategy: RotationStrategy,
    tracking?: RotatorTrackingContext,
  ): Promise<{
    item: EligibleRotatorItem | null;
    totalEligible: number;
    fallback: RotatorFallback;
  }> {
    const rotator = definition.rotator;
    if (!rotator) {
      return {
        item: null,
        totalEligible: 0,
        fallback: this.defaultFallback(),
      };
    }

    const fallback = this.resolveFallback(definition);

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          pointer: number;
          lastItemId: string | null;
          status: string;
          startDate: Date | null;
          endDate: Date | null;
        }>
      >`
        SELECT "pointer", "lastItemId", "status", "startDate", "endDate"
        FROM "Rotator"
        WHERE "id" = ${rotator.id}
        FOR UPDATE
      `;
      const lockedRotator = locked[0];
      if (!lockedRotator) {
        return { item: null, totalEligible: 0, fallback };
      }

      const items = await tx.rotatorItem.findMany({
        where: { rotatorId: rotator.id },
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          scarcityLimit: true,
          deliveredCount: true,
          claimCount: true,
        },
      });

      const state: RotatorDynamicState = {
        pointer: lockedRotator.pointer,
        lastItemId: lockedRotator.lastItemId,
        status: lockedRotator.status,
        startDate: lockedRotator.startDate,
        endDate: lockedRotator.endDate,
        items: new Map(
          items.map((item) => [
            item.id,
            {
              status: item.status,
              startDate: item.startDate,
              endDate: item.endDate,
              scarcityLimit: item.scarcityLimit,
              deliveredCount: item.deliveredCount,
              claimCount: item.claimCount,
            },
          ]),
        ),
      };

      if (!this.isRotatorPublic(definition, state, now)) {
        return { item: null, totalEligible: 0, fallback };
      }

      const eligible = this.buildEligibleItems(definition, state, now);
      if (eligible.length === 0) {
        return { item: null, totalEligible: 0, fallback };
      }

      const selection = selectByStrategy(strategy, eligible, {
        pointer: state.pointer,
        lastItemId: state.lastItemId,
      });
      if (!selection) {
        return { item: null, totalEligible: eligible.length, fallback };
      }

      const selected = selection.item;
      if (selected.scarcityLimit !== null && selected.scarcityLimit > 0) {
        const increment = await tx.rotatorItem.updateMany({
          where: {
            id: selected.id,
            deliveredCount: { lt: selected.scarcityLimit },
          },
          data: { deliveredCount: { increment: 1 } },
        });
        if (increment.count === 0) {
          // The item became exhausted between the locked read and the write.
          // The next request will see the fresh count.
          return { item: null, totalEligible: eligible.length, fallback };
        }
      } else {
        await tx.rotatorItem.update({
          where: { id: selected.id },
          data: { deliveredCount: { increment: 1 } },
        });
      }

      await tx.rotator.update({
        where: { id: rotator.id },
        data: {
          pointer: selection.nextPointer,
          lastItemId: selection.nextLastItemId ?? selected.id,
        },
      });

      const attribution = this.tracking.attributionContext(
        tracking?.attributionToken,
      );
      await this.tracking.record(
        {
          eventType: 'IMPRESSION',
          businessId: selected.businessId,
          highStreetId: definition.highStreet?.id ?? null,
          rotatorId: rotator.id,
          rotatorItemId: selected.id,
          promotionalItemId: selected.promotionalItemId,
          groupId: definition.group?.id ?? null,
          campaignId: definition.campaign?.id ?? selected.campaignId,
          brandId: definition.brand?.id ?? selected.brandId,
          sessionId: tracking?.sessionId ?? attribution.sessionId,
          qrCodeId: attribution.qrCodeId,
          dynamicLinkId: attribution.dynamicLinkId,
          device: tracking?.device ?? 'Unknown',
        },
        tx,
      );

      return {
        item: selected,
        totalEligible: eligible.length,
        fallback,
      };
    });
  }

  async getPublicItems(
    idOrSlug: string,
    options: { now?: Date } = {},
  ): Promise<PublicRotatorItem[]> {
    const experience = await this.getExperience(idOrSlug, options);
    return experience.items;
  }

  async testFallback(rotatorId: string): Promise<RotatorFallback> {
    const definition = await this.getDefinitionByRotatorId(rotatorId);
    return definition
      ? this.resolveFallback(definition)
      : this.defaultFallback();
  }

  // -------------------------------------------------------------------------
  // Preview
  // -------------------------------------------------------------------------

  async preview(
    rotatorId: string,
    options: PreviewOptions = {},
  ): Promise<{
    strategy: RotationStrategy;
    items: PublicRotatorItem[];
    fallback: RotatorFallback;
    totalEligible: number;
  }> {
    const definition = await this.getDefinitionByRotatorId(rotatorId);
    if (!definition?.rotator) {
      return {
        strategy: ROTATION_STRATEGIES.SEQUENTIAL,
        items: [],
        fallback: this.defaultFallback(),
        totalEligible: 0,
      };
    }

    const now = options.now ?? new Date();
    const strategy = options.strategy ?? definition.rotator.strategy;
    const count = Math.min(Math.max(options.count ?? 5, 1), 25);
    const state = await this.getDynamicState(definition.rotator.id);
    if (!state) {
      return {
        strategy,
        items: [],
        fallback: this.resolveFallback(definition),
        totalEligible: 0,
      };
    }

    const localState: RotatorDynamicState = {
      ...state,
      items: new Map(
        Array.from(state.items.entries()).map(([id, value]) => [
          id,
          { ...value },
        ]),
      ),
    };

    const result: PublicRotatorItem[] = [];
    let totalEligible = 0;

    for (let index = 0; index < count; index += 1) {
      const eligible = this.buildEligibleItems(definition, localState, now, {
        ignoreStatus: true,
      });
      totalEligible = eligible.length;
      if (eligible.length === 0) break;

      const selection = selectByStrategy(strategy, eligible, {
        pointer: localState.pointer,
        lastItemId: localState.lastItemId,
      });
      if (!selection) break;

      result.push(this.toPublicItem(selection.item));
      localState.pointer = selection.nextPointer;
      localState.lastItemId = selection.nextLastItemId;

      // Simulate scarcity consumption so a preview does not show an exhausted
      // item more often than the live engine would.
      const current = localState.items.get(selection.item.id);
      if (current) {
        current.deliveredCount += 1;
      }
    }

    return {
      strategy,
      items: result,
      fallback: this.resolveFallback(definition),
      totalEligible,
    };
  }

  // -------------------------------------------------------------------------
  // Tracking
  // -------------------------------------------------------------------------

  trackAction(
    idOrSlug: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ) {
    return this.trackAnyAction(
      idOrSlug,
      itemOrOfferId,
      rawType,
      context,
    );
  }

  /**
   * Public engagement pages use the rotator context id. The context
   * may now be a High Street, group, business campaign or brand, so resolve it
   * without leaking one arrangement into another.
   */
  async trackAnyAction(
    idOrSlug: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ) {
    const definition =
      (await this.getDefinition(idOrSlug)) ??
      (await this.findGroupDefinitionForItem(idOrSlug, itemOrOfferId)) ??
      (await this.getCampaignDefinition(idOrSlug, CAMPAIGN_TYPE.BUSINESS)) ??
      (await this.getCampaignDefinition(idOrSlug, CAMPAIGN_TYPE.BRAND)) ??
      (await this.getBrandDefinition(idOrSlug));
    return this.recordAction(definition, itemOrOfferId, rawType, context);
  }

  async trackGroupAction(
    idOrSlug: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ) {
    const definition = await this.findGroupDefinitionForItem(
      idOrSlug,
      itemOrOfferId,
    );
    return this.recordAction(definition, itemOrOfferId, rawType, context);
  }

  trackCampaignAction(
    idOrSlug: string,
    campaignType: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ) {
    return this.getCampaignDefinition(idOrSlug, campaignType).then(
      (definition) =>
        this.recordAction(definition, itemOrOfferId, rawType, context),
    );
  }

  trackBrandAction(
    idOrSlug: string,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ) {
    return this.getBrandDefinition(idOrSlug).then((definition) =>
      this.recordAction(definition, itemOrOfferId, rawType, context),
    );
  }

  private async recordAction(
    definition: RotatorDefinition | null,
    itemOrOfferId: string,
    rawType: string,
    context: RotatorTrackingContext = {},
  ): Promise<{ id: string; type: string; promotionalItemId: string | null }> {
    const type = rawType.toUpperCase();
    if (!TRACK_TYPES.has(type)) {
      throw new BadRequestException(
        `Unsupported engagement type: ${type}`,
      );
    }
    if (type === 'QUICK_CLAIM' && !FEATURES.leadCapture) {
      throw new BadRequestException('Lead capture is currently disabled');
    }
    if (context.email !== undefined && context.email !== '') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(context.email)) {
        throw new BadRequestException('Invalid email address');
      }
    }
    if (context.phone !== undefined && context.phone !== '') {
      if (!/^[+()\d\s-]{6,20}$/.test(context.phone)) {
        throw new BadRequestException('Invalid phone number');
      }
    }

    const item = definition
      ? this.findItem(definition, itemOrOfferId)
      : null;
    if (!item) {
      throw new BadRequestException('Rotator item not found');
    }

    const metadata = this.trackingMetadata(type, context);

    const activity = await this.prisma.$transaction(async (tx) => {
      if (type === 'IMPRESSION' || type === 'SCAN') {
        await tx.rotatorItem.update({
          where: { id: item.id },
          data: { deliveredCount: { increment: 1 } },
        });
      }

      if (type === 'CLAIM' || type === 'QUICK_CLAIM' || type === 'REDEMPTION') {
        await tx.rotatorItem.update({
          where: { id: item.id },
          data: { claimCount: { increment: 1 } },
        });
      }

      return this.tracking.record(
        {
          eventType: this.tracking.normalizeType(type),
          businessId: item.businessId,
          highStreetId: definition?.highStreet?.id ?? null,
          rotatorId: definition?.rotator?.id ?? null,
          rotatorItemId: item.id,
          promotionalItemId: item.promotionalItemId,
          groupId: definition?.group?.id ?? null,
          campaignId:
            definition?.campaign?.id ?? item.campaignId ?? null,
          brandId: definition?.brand?.id ?? item.brandId ?? null,
          sessionId: context.sessionId ?? null,
          device: context.device ?? 'Unknown',
          metadata: this.parseJson<Record<string, unknown>>(metadata) ?? undefined,
        },
        tx,
      );
    });

    return {
      id: activity.id,
      type: activity.eventType,
      promotionalItemId: activity.promotionalItemId,
    };
  }

  // -------------------------------------------------------------------------
  // Internal selection/persistence
  // -------------------------------------------------------------------------

  private async commitSelection(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    item: EligibleRotatorItem,
    nextPointer: number,
    nextLastItemId: string | null,
    strategy: RotationStrategy,
    now: Date,
    tracking?: RotatorTrackingContext,
  ): Promise<boolean> {
    const rotator = definition.rotator;
    if (!rotator) return false;

    try {
      await this.prisma.$transaction(async (tx) => {
        // Scarcity delivery is conditional. If another request consumed the
        // last slot, abort and retry with a fresh eligible set.
        if (item.scarcityLimit !== null) {
          const increment = await tx.rotatorItem.updateMany({
            where: {
              id: item.id,
              deliveredCount: { lt: item.scarcityLimit },
            },
            data: { deliveredCount: { increment: 1 } },
          });
          if (increment.count === 0) throw new RetrySelectionError();
        } else {
          await tx.rotatorItem.update({
            where: { id: item.id },
            data: { deliveredCount: { increment: 1 } },
          });
        }

        // Random has no ordered pointer. Sequential/scarcity use a stable
        // last-item compare-and-swap; split uses the weighted-cycle pointer.
        if (strategy === ROTATION_STRATEGIES.RANDOM) {
          await tx.rotator.update({
            where: { id: rotator.id },
            data: { lastItemId: nextLastItemId ?? item.id },
          });
        } else if (strategy === ROTATION_STRATEGIES.SPLIT) {
          const advanced = await tx.rotator.updateMany({
            where: { id: rotator.id, pointer: state.pointer },
            data: {
              pointer: nextPointer,
              lastItemId: nextLastItemId ?? item.id,
            },
          });
          if (advanced.count === 0) throw new RetrySelectionError();
        } else {
          const advanced = await tx.rotator.updateMany({
            where: { id: rotator.id, lastItemId: state.lastItemId },
            data: {
              lastItemId: nextLastItemId ?? item.id,
              pointer: nextPointer,
            },
          });
          if (advanced.count === 0) throw new RetrySelectionError();
        }

        const attribution = this.tracking.attributionContext(
          tracking?.attributionToken,
        );
        await this.tracking.record(
          {
            eventType: 'IMPRESSION',
            businessId: item.businessId,
            highStreetId: definition.highStreet?.id ?? null,
            rotatorId: rotator.id,
            rotatorItemId: item.id,
            promotionalItemId: item.promotionalItemId,
            groupId: definition.group?.id ?? null,
            campaignId: definition.campaign?.id ?? item.campaignId,
            brandId: definition.brand?.id ?? item.brandId,
            sessionId: tracking?.sessionId ?? attribution.sessionId,
            qrCodeId: attribution.qrCodeId,
            dynamicLinkId: attribution.dynamicLinkId,
            device: tracking?.device ?? 'Unknown',
          },
          tx,
        );
      });
      return true;
    } catch (error) {
      if (error instanceof RetrySelectionError) return false;
      throw error;
    }
  }

  private async getDynamicState(
    rotatorId: string,
  ): Promise<RotatorDynamicState | null> {
    const [rotator, items] = await Promise.all([
      this.prisma.rotator.findUnique({
        where: { id: rotatorId },
        select: {
          pointer: true,
          lastItemId: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      }),
      this.prisma.rotatorItem.findMany({
        where: { rotatorId },
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          scarcityLimit: true,
          deliveredCount: true,
          claimCount: true,
        },
      }),
    ]);

    if (!rotator) return null;

    return {
      pointer: rotator.pointer,
      lastItemId: rotator.lastItemId,
      status: rotator.status,
      startDate: rotator.startDate,
      endDate: rotator.endDate,
      items: new Map(
        items.map((item) => [
          item.id,
          {
            status: item.status,
            startDate: item.startDate,
            endDate: item.endDate,
            scarcityLimit: item.scarcityLimit,
            deliveredCount: item.deliveredCount,
            claimCount: item.claimCount,
          },
        ]),
      ),
    };
  }

  private buildEligibleItems(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    now: Date,
    options: { ignoreStatus?: boolean } = {},
  ): EligibleRotatorItem[] {
    if (!options.ignoreStatus && !this.isRotatorPublic(definition, state, now)) {
      return [];
    }

    const eligible: EligibleRotatorItem[] = [];

    for (const item of definition.items) {
      const dynamic = state.items.get(item.id);
      if (!dynamic) continue;
      if (dynamic.status !== ROTATOR_ITEM_STATUS.INCLUDED) continue;
      if (!this.isWithinWindow(dynamic.startDate, dynamic.endDate, now)) {
        continue;
      }
      if (!this.isWithinWindow(item.content.startDate, item.content.endDate, now)) {
        continue;
      }
      if (!this.isContentStatusEligible(item.content.status)) continue;
      if (
        !this.isItemOwnerEligible(
          definition,
          item,
          now,
          options.ignoreStatus === true,
        )
      ) {
        continue;
      }
      if (
        !this.isItemCampaignEligible(
          definition,
          item,
          now,
          options.ignoreStatus === true,
        )
      ) {
        continue;
      }

      const scarcityLimit = dynamic.scarcityLimit ?? item.scarcityLimit;
      if (
        scarcityLimit !== null &&
        scarcityLimit > 0 &&
        dynamic.deliveredCount >= scarcityLimit
      ) {
        continue;
      }

      eligible.push({
        ...item,
        deliveredCount: dynamic.deliveredCount,
        claimCount: dynamic.claimCount,
        scarcityLimit,
        effectiveWeight: Math.max(1, item.weight || 1),
      });
    }

    return eligible;
  }

  private isRotatorPublic(
    definition: RotatorDefinition,
    state: RotatorDynamicState,
    now: Date,
  ): boolean {
    if (!definition.rotator) return false;
    if (
      !(PUBLIC_ROTATOR_STATUSES as readonly string[]).includes(state.status)
    ) {
      return false;
    }
    if (state.startDate && state.startDate > now) return false;
    if (state.endDate && state.endDate < now) return false;
    return this.isContextPublic(definition, now);
  }

  private isContextPublic(definition: RotatorDefinition, now: Date): boolean {
    const campaign = definition.campaign;
    const campaignPublic =
      !campaign ||
      ((PUBLIC_CAMPAIGN_STATUSES as readonly string[]).includes(
        campaign.status,
      ) &&
        this.isWithinWindow(campaign.startDate, campaign.endDate, now));

    if (!campaignPublic) return false;

    switch (definition.context.type) {
      case 'HIGH_STREET':
        return (
          definition.highStreet?.status === 'active' &&
          definition.highStreet.isActive === true
        );
      case 'GROUP':
        return definition.group?.status === 'active';
      case 'BUSINESS_CAMPAIGN':
        return (
          definition.campaign?.status !== CAMPAIGN_STATUS.CANCELLED &&
          definition.campaign?.status !== CAMPAIGN_STATUS.COMPLETED
        );
      case 'BRAND':
        return definition.brand?.status === 'active';
      default:
        return false;
    }
  }

  private isItemOwnerEligible(
    definition: RotatorDefinition,
    item: RotatorItemDefinition,
    now: Date,
    ignoreStatus = false,
  ): boolean {
    if (item.business) {
      if (!this.isBusinessEligible(item.business, now)) return false;

      if (
        definition.context.type === 'GROUP' &&
        (!item.businessId ||
          !definition.groupMemberBusinessIds.includes(item.businessId))
      ) {
        return false;
      }

      if (
        definition.context.type === 'BUSINESS_CAMPAIGN' &&
        item.businessId !== definition.business?.id
      ) {
        return false;
      }

      return true;
    }

    if (item.brand) {
      if (item.brand.status !== 'active') return false;

      if (
        definition.context.type === 'BRAND' &&
        item.brandId !== definition.brand?.id
      ) {
        return false;
      }

      // Brand items may only appear in a shared High Street rotator when the
      // item itself is attached to an active campaign.
      if (
        definition.context.type === 'HIGH_STREET' &&
        !this.isCampaignWindowEligible(
          item.campaignStatus,
          item.campaignStartDate,
          item.campaignEndDate,
          now,
          ignoreStatus,
        )
      ) {
        return false;
      }

      return true;
    }

    return false;
  }

  private isItemCampaignEligible(
    definition: RotatorDefinition,
    item: RotatorItemDefinition,
    now: Date,
    ignoreStatus = false,
  ): boolean {
    if (!definition.campaign) return true;
    if (item.campaignId !== definition.campaign.id) return false;
    if (!ignoreStatus && item.campaignStatus !== definition.campaign.status) {
      return false;
    }
    return this.isCampaignWindowEligible(
      item.campaignStatus,
      item.campaignStartDate,
      item.campaignEndDate,
      now,
      ignoreStatus,
    );
  }

  private isCampaignWindowEligible(
    status: string | null,
    startDate: Date | null,
    endDate: Date | null,
    now: Date,
    ignoreStatus = false,
  ): boolean {
    if (!status) return false;
    if (
      !ignoreStatus &&
      !(PUBLIC_CAMPAIGN_STATUSES as readonly string[]).includes(status)
    ) {
      return false;
    }
    return this.isWithinWindow(startDate, endDate, now);
  }

  private isWithinWindow(
    startDate: Date | null,
    endDate: Date | null,
    now: Date,
  ): boolean {
    if (startDate && startDate > now) return false;
    if (endDate && endDate < now) return false;
    return true;
  }

  private isContentStatusEligible(status: string): boolean {
    return (
      status === CONTENT_STATUS.APPROVED ||
      status === CONTENT_STATUS.SCHEDULED ||
      status === CONTENT_STATUS.ACTIVE
    );
  }

  private isBusinessEligible(
    business: RotatorItemDefinition['business'],
    now: Date,
  ): boolean {
    if (!business) return false;
    if (business.status !== 'active') return false;
    if (business.subscriptionStatus !== 'active') return false;
    if (business.planExpiresAt && business.planExpiresAt < now) return false;
    if (
      business.membershipExpiresAt &&
      business.membershipExpiresAt < now
    ) {
      return false;
    }
    // A missing membership is allowed for legacy/demo businesses; an existing
    // inactive membership is not.
    if (business.membershipActive === false) return false;
    return true;
  }

  // -------------------------------------------------------------------------
  // Mapping
  // -------------------------------------------------------------------------

  private toDefinition(highStreet: HighStreetWithRotator): RotatorDefinition {
    const rotator = highStreet.rotators[0] ?? null;
    const highStreetSummary = {
      id: highStreet.id,
      slug: highStreet.slug,
      name: highStreet.name,
      campaignName: highStreet.campaignName,
      city: highStreet.city,
      borough: highStreet.borough,
      postcode: highStreet.postcode,
      status: highStreet.status,
      isActive: highStreet.isActive,
      scope: highStreet.scope,
    };

    return this.buildDefinition({
      context: {
        type: 'HIGH_STREET',
        id: highStreet.id,
        slug: highStreet.slug,
        name: highStreet.name,
        campaignName: highStreet.campaignName,
        status: highStreet.status,
        city: highStreet.city,
        borough: highStreet.borough,
        postcode: highStreet.postcode,
        scope: highStreet.scope,
        disclosure: null,
      },
      highStreet: highStreetSummary,
      group: null,
      campaign: null,
      brand: null,
      business: null,
      rotator: rotator as unknown as RotatorSource | null,
    });
  }

  private buildGroupDefinition(
    group: GroupWithCampaign,
    rotator?: RotatorWithContext,
    groupMemberBusinessIds: string[] = [],
  ): RotatorDefinition {
    const campaign = group.campaigns[0] ?? null;
    return this.buildDefinition({
      context: {
        type: 'GROUP',
        id: group.id,
        slug: group.slug,
        name: group.name,
        campaignName: campaign?.name ?? group.name,
        status: group.status,
        city: group.highStreet?.city ?? null,
        borough: group.highStreet?.borough ?? null,
        postcode: group.highStreet?.postcode ?? null,
        scope: 'group',
        disclosure: campaign?.disclosure ?? null,
      },
      highStreet: null,
      group: this.mapGroup(group),
      campaign: campaign ? this.mapCampaign(campaign) : null,
      brand: null,
      business: null,
      rotator: rotator ?? null,
      groupMemberBusinessIds,
    });
  }

  private buildCampaignDefinition(
    campaign: CampaignWithContext,
    rotator?: RotatorWithContext,
  ): RotatorDefinition {
    const type =
      campaign.campaignType === CAMPAIGN_TYPE.GROUP
        ? 'GROUP'
        : campaign.campaignType === CAMPAIGN_TYPE.BRAND
          ? 'BRAND'
          : 'BUSINESS_CAMPAIGN';

    const context =
      type === 'GROUP' && campaign.group
        ? {
            id: campaign.group.id,
            slug: campaign.group.slug,
            name: campaign.group.name,
            campaignName: campaign.name,
            status: campaign.status,
            city: campaign.group.highStreet?.city ?? null,
            borough: campaign.group.highStreet?.borough ?? null,
            postcode: campaign.group.highStreet?.postcode ?? null,
            scope: 'group',
            disclosure: campaign.disclosure,
          }
        : type === 'BRAND' && campaign.brand
          ? {
              id: campaign.brand.id,
              slug: campaign.brand.slug,
              name: campaign.brand.name,
              campaignName: campaign.name,
              status: campaign.status,
              city: null,
              borough: null,
              postcode: null,
              scope: 'brand',
              disclosure:
                campaign.disclosure ?? campaign.brand.disclosure,
            }
          : {
              id: campaign.id,
              slug: campaign.slug,
              name: campaign.name,
              campaignName: campaign.name,
              status: campaign.status,
              city: null,
              borough: null,
              postcode: null,
              scope: 'business',
              disclosure: campaign.disclosure,
            };

    return this.buildDefinition({
      context: {
        type,
        ...context,
      },
      highStreet: null,
      group: campaign.group ? this.mapGroup(campaign.group) : null,
      campaign: this.mapCampaign(campaign),
      brand: campaign.brand ? this.mapBrand(campaign.brand) : null,
      business: campaign.business
        ? this.mapBusiness(campaign.business)
        : null,
      rotator: rotator ?? null,
      targetHighStreetIds: campaign.targets
        .map((target) => target.highStreetId)
        .filter((id): id is string => Boolean(id)),
      targetRotatorIds: campaign.targets
        .map((target) => target.rotatorId)
        .filter((id): id is string => Boolean(id)),
    });
  }

  private buildBrandDefinition(
    brand: BrandWithCampaign,
    campaign: BrandWithCampaign['campaigns'][number] | null,
    rotator?: RotatorWithContext,
  ): RotatorDefinition {
    return this.buildDefinition({
      context: {
        type: 'BRAND',
        id: brand.id,
        slug: brand.slug,
        name: brand.name,
        campaignName: campaign?.name ?? brand.name,
        status: brand.status,
        city: null,
        borough: null,
        postcode: null,
        scope: 'brand',
        disclosure: campaign?.disclosure ?? brand.disclosure,
      },
      highStreet: null,
      group: null,
      campaign: campaign ? this.mapCampaign(campaign) : null,
      brand: this.mapBrand(brand),
      business: null,
      rotator: rotator ?? null,
      targetHighStreetIds:
        campaign?.targets
          .map((target) => target.highStreetId)
          .filter((id): id is string => Boolean(id)) ?? [],
      targetRotatorIds:
        campaign?.targets
          .map((target) => target.rotatorId)
          .filter((id): id is string => Boolean(id)) ?? [],
    });
  }

  private toDefinitionFromRotator(
    rotator: RotatorWithContext,
    groupMemberBusinessIds: string[] = [],
  ): RotatorDefinition {
    if (rotator.rotatorType === ROTATOR_TYPE.GROUP && rotator.group) {
      return this.buildDefinition({
        context: {
          type: 'GROUP',
          id: rotator.group.id,
          slug: rotator.group.slug,
          name: rotator.group.name,
          campaignName: rotator.campaign?.name ?? rotator.group.name,
          status: rotator.group.status,
          city: rotator.highStreet?.city ?? null,
          borough: rotator.highStreet?.borough ?? null,
          postcode: rotator.highStreet?.postcode ?? null,
          scope: 'group',
          disclosure: rotator.campaign?.disclosure ?? null,
        },
        highStreet: null,
        group: this.mapGroup(rotator.group),
        campaign: rotator.campaign
          ? this.mapCampaign(rotator.campaign)
          : null,
        brand: null,
        business: null,
        rotator,
        groupMemberBusinessIds,
        targetHighStreetIds:
          rotator.campaign?.targets
            .map((target) => target.highStreetId)
            .filter((id): id is string => Boolean(id)) ?? [],
        targetRotatorIds:
          rotator.campaign?.targets
            .map((target) => target.rotatorId)
            .filter((id): id is string => Boolean(id)) ?? [],
      });
    }

    if (
      rotator.rotatorType === ROTATOR_TYPE.BUSINESS_CAMPAIGN &&
      rotator.campaign
    ) {
      return this.buildDefinition({
        context: {
          type: 'BUSINESS_CAMPAIGN',
          id: rotator.campaign.id,
          slug: rotator.campaign.slug,
          name: rotator.campaign.name,
          campaignName: rotator.campaign.name,
          status: rotator.campaign.status,
          city: null,
          borough: null,
          postcode: null,
          scope: 'business',
          disclosure: rotator.campaign.disclosure,
        },
        highStreet: null,
        group: null,
        campaign: this.mapCampaign(rotator.campaign),
        brand: rotator.brand ? this.mapBrand(rotator.brand) : null,
        business: rotator.business
          ? this.mapBusiness(rotator.business)
          : null,
        rotator,
        targetHighStreetIds:
          rotator.campaign.targets
            .map((target) => target.highStreetId)
            .filter((id): id is string => Boolean(id)),
        targetRotatorIds:
          rotator.campaign.targets
            .map((target) => target.rotatorId)
            .filter((id): id is string => Boolean(id)),
      });
    }

    if (rotator.rotatorType === ROTATOR_TYPE.BRAND && rotator.brand) {
      return this.buildDefinition({
        context: {
          type: 'BRAND',
          id: rotator.brand.id,
          slug: rotator.brand.slug,
          name: rotator.brand.name,
          campaignName: rotator.campaign?.name ?? rotator.brand.name,
          status: rotator.brand.status,
          city: null,
          borough: null,
          postcode: null,
          scope: 'brand',
          disclosure:
            rotator.campaign?.disclosure ?? rotator.brand.disclosure,
        },
        highStreet: null,
        group: null,
        campaign: rotator.campaign
          ? this.mapCampaign(rotator.campaign)
          : null,
        brand: this.mapBrand(rotator.brand),
        business: null,
        rotator,
        targetHighStreetIds:
          rotator.campaign?.targets
            .map((target) => target.highStreetId)
            .filter((id): id is string => Boolean(id)) ?? [],
        targetRotatorIds:
          rotator.campaign?.targets
            .map((target) => target.rotatorId)
            .filter((id): id is string => Boolean(id)) ?? [],
      });
    }

    // High Street fallback (also used by admin preview when the high street
    // relation is loaded through rotatorContextInclude).
    const highStreet = rotator.highStreet;
    return this.buildDefinition({
      context: {
        type: 'HIGH_STREET',
        id: highStreet?.id ?? rotator.id,
        slug: highStreet?.slug ?? rotator.slug,
        name: highStreet?.name ?? rotator.name,
        campaignName: highStreet?.campaignName ?? rotator.name,
        status: highStreet?.status ?? rotator.status,
        city: highStreet?.city ?? null,
        borough: highStreet?.borough ?? null,
        postcode: highStreet?.postcode ?? null,
        scope: highStreet?.scope ?? 'hyperlocal',
        disclosure: null,
      },
      highStreet: highStreet
        ? {
            id: highStreet.id,
            slug: highStreet.slug,
            name: highStreet.name,
            campaignName: highStreet.campaignName,
            city: highStreet.city,
            borough: highStreet.borough,
            postcode: highStreet.postcode,
            status: highStreet.status,
            isActive: highStreet.isActive,
            scope: highStreet.scope,
          }
        : null,
      group: null,
      campaign: null,
      brand: null,
      business: null,
      rotator,
    });
  }

  private buildDefinition(params: {
    context: RotatorDefinition['context'];
    highStreet: RotatorDefinition['highStreet'];
    group: RotatorDefinition['group'];
    campaign: RotatorDefinition['campaign'];
    brand: RotatorDefinition['brand'];
    business: RotatorDefinition['business'];
    rotator: RotatorSource | null;
    groupMemberBusinessIds?: string[];
    targetHighStreetIds?: string[];
    targetRotatorIds?: string[];
  }): RotatorDefinition {
    const { rotator } = params;
    return {
      context: params.context,
      highStreet: params.highStreet,
      group: params.group,
      campaign: params.campaign,
      brand: params.brand,
      business: params.business,
      rotator: rotator
        ? {
            id: rotator.id,
            slug: rotator.slug,
            name: rotator.name,
            rotatorType: rotator.rotatorType,
            status: rotator.status,
            strategy: rotator.strategy as RotationStrategy,
            fallbackBehavior: rotator.fallbackBehavior,
            customLink: rotator.customLink,
            pointer: rotator.pointer,
            lastItemId: rotator.lastItemId,
            startDate: rotator.startDate,
            endDate: rotator.endDate,
          }
        : null,
      items: (rotator?.items ?? []).map((item) => this.mapItem(item)),
      groupMemberBusinessIds: params.groupMemberBusinessIds ?? [],
      targetHighStreetIds: params.targetHighStreetIds ?? [],
      targetRotatorIds: params.targetRotatorIds ?? [],
    };
  }

  private mapItem(item: RotatorItemWithContext): RotatorItemDefinition {
    return {
      id: item.id,
      promotionalItemId: item.promotionalItemId,
      businessId: item.businessId,
      brandId: item.brandId,
      campaignId: item.campaignId,
      campaignStatus: item.campaign?.status ?? null,
      campaignType: item.campaign?.campaignType ?? null,
      campaignDisclosure: item.campaign?.disclosure ?? null,
      campaignStartDate: item.campaign?.startDate ?? null,
      campaignEndDate: item.campaign?.endDate ?? null,
      position: item.position,
      weight: item.weight,
      priority: item.priority,
      status: item.status,
      startDate: item.startDate,
      endDate: item.endDate,
      scarcityLimit: item.scarcityLimit,
      deliveredCount: item.deliveredCount,
      claimCount: item.claimCount,
      pausedAt: item.pausedAt,
      pauseReason: item.pauseReason,
      content: {
        id: item.promotionalItem.id,
        itemType: item.promotionalItem.itemType,
        title: item.promotionalItem.title,
        shortDescription: item.promotionalItem.shortDescription,
        imageUrl: item.promotionalItem.imageUrl,
        mediaType: item.promotionalItem.mediaType,
        destinationType: item.promotionalItem.destinationType,
        destinationUrl: item.promotionalItem.destinationUrl,
        ctaLabel: item.promotionalItem.ctaLabel,
        ctaType: item.promotionalItem.ctaType,
        status: item.promotionalItem.status,
        startDate: item.promotionalItem.startDate,
        endDate: item.promotionalItem.endDate,
        couponCode: item.promotionalItem.coupon?.code ?? null,
      },
      business: item.business ? this.mapBusiness(item.business) : null,
      brand: item.brand ? this.mapBrand(item.brand) : null,
    };
  }

  private mapBusiness(business: BusinessSource): RotatorBusinessSummary {
    const membership = business.user?.membership ?? null;
    const configuration = this.parseJson<{
      featureFlags?: { priorityBoost?: boolean };
    }>(membership?.planVariant?.configuration);

    return {
      id: business.id,
      name: business.name,
      logoUrl: business.logoUrl,
      status: business.status,
      subscriptionStatus: business.subscriptionStatus,
      planExpiresAt: business.planExpiresAt,
      membershipActive: membership?.isActive ?? true,
      membershipExpiresAt: membership?.expiresAt ?? null,
      priorityBoost: configuration?.featureFlags?.priorityBoost === true,
    };
  }

  private mapBrand(brand: BrandSource): RotatorBrandSummary {
    return {
      id: brand.id,
      slug: brand.slug,
      name: brand.name,
      logoUrl: brand.logoUrl,
      status: brand.status,
      disclosure: brand.disclosure,
    };
  }

  private mapGroup(group: GroupSource): RotatorGroupSummary {
    return {
      id: group.id,
      slug: group.slug,
      name: group.name,
      description: group.description,
      highStreetId: group.highStreetId,
      status: group.status,
    };
  }

  private mapCampaign(campaign: CampaignSource): RotatorCampaignSummary {
    return {
      id: campaign.id,
      slug: campaign.slug,
      name: campaign.name,
      campaignType: campaign.campaignType,
      status: campaign.status,
      objective: campaign.objective,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      disclosure: campaign.disclosure,
    };
  }

  private toPublicItem(item: EligibleRotatorItem): PublicRotatorItem {
    const startDate = item.startDate ?? item.content.startDate;
    const endDate = item.endDate ?? item.content.endDate;
    const owner = item.business ?? item.brand;
    const disclosure =
      item.campaignDisclosure ?? item.brand?.disclosure ?? null;
    return {
      rotatorItemId: item.id,
      promotionalItemId: item.promotionalItemId,
      businessId: item.businessId,
      businessName: owner?.name ?? 'MCOMLINKS',
      businessLogoUrl: owner?.logoUrl ?? null,
      brandId: item.brandId,
      brandName: item.brand?.name ?? null,
      groupId: null,
      campaignId: item.campaignId,
      campaignType: item.campaignType,
      ownerType: item.business ? 'BUSINESS' : 'BRAND',
      itemType: item.content.itemType,
      title: item.content.title,
      description: item.content.shortDescription || item.content.title,
      imageUrl: item.content.imageUrl,
      mediaType: item.content.mediaType,
      destinationType: item.content.destinationType,
      destinationUrl: item.content.destinationUrl,
      ctaLabel: item.content.ctaLabel,
      ctaType: item.content.ctaType,
      isPremium: item.business?.priorityBoost ?? false,
      disclosure,
      startDate: startDate ? startDate.toISOString() : null,
      endDate: endDate ? endDate.toISOString() : null,
    };
  }

  private publicHighStreet(
    definition: RotatorDefinition,
  ): PublicHighStreetExperience['highStreet'] {
    if (!definition.highStreet) {
      throw new Error('High Street definition is missing its high street');
    }
    return {
      ...definition.highStreet,
      highStreetId: definition.highStreet.id,
    };
  }

  private publicRotator(
    definition: RotatorDefinition,
  ): PublicHighStreetExperience['rotator'] {
    if (!definition.rotator) return null;
    return {
      id: definition.rotator.id,
      slug: definition.rotator.slug,
      name: definition.rotator.name,
      strategy: definition.rotator.strategy,
      status: definition.rotator.status,
    };
  }

  private findItem(
    definition: RotatorDefinition,
    itemOrOfferId: string,
  ): RotatorItemDefinition | null {
    return (
      definition.items.find(
        (item) =>
          item.id === itemOrOfferId ||
          item.promotionalItemId === itemOrOfferId,
      ) ?? null
    );
  }

  private async findGroupDefinitionForItem(
    idOrSlug: string,
    itemOrOfferId: string,
  ): Promise<RotatorDefinition | null> {
    const definitions = await this.getGroupDefinitions(idOrSlug);
    return (
      definitions.find((definition) =>
        this.findItem(definition, itemOrOfferId),
      ) ??
      definitions[0] ??
      null
    );
  }

  private isFallbackPublicItem(item: PublicRotatorItem): boolean {
    return item.rotatorItemId.startsWith('fallback');
  }

  // -------------------------------------------------------------------------
  // Fallbacks
  // -------------------------------------------------------------------------

  private resolveFallback(definition: RotatorDefinition): RotatorFallback {
    const rotator = definition.rotator;
    if (!rotator) return this.defaultFallback();
    if (rotator.fallbackBehavior === 'link' && rotator.customLink) {
      return { type: 'link', url: rotator.customLink };
    }
    if (rotator.fallbackBehavior === 'expired') {
      return { type: 'expired', message: 'This offer has ended.' };
    }
    return this.defaultFallback();
  }

  private defaultFallback(): RotatorFallback {
    return { type: 'default' };
  }

  private emptyExperience(
    fallback: RotatorFallback,
  ): PublicHighStreetExperience {
    const highStreet: PublicHighStreetExperience['highStreet'] = {
      id: 'unknown',
      highStreetId: 'unknown',
      slug: 'unknown',
      name: 'MCOMLINKS',
      campaignName: 'Universal Discovery',
      city: null,
      borough: null,
      postcode: null,
      status: 'active',
      isActive: true,
      scope: 'hyperlocal',
    };
    return {
      highStreet,
      rotator: null,
      items: [],
      fallback,
    };
  }

  private fallbackNext(fallback: RotatorFallback): RotatorNextResult {
    const experience = this.emptyExperience(fallback);
    return {
      highStreet: experience.highStreet,
      rotator: null,
      item: this.buildFallbackItem(fallback),
      totalEligible: 0,
      fallback,
    };
  }

  buildFallbackItem(fallback: RotatorFallback): PublicRotatorItem {
    if (fallback.type === 'link' && fallback.url) {
      return {
        rotatorItemId: 'fallback-link',
        promotionalItemId: 'fallback-link',
        businessId: 'mcomlinks',
        businessName: 'MCOMLINKS',
        businessLogoUrl: null,
        brandId: null,
        brandName: null,
        groupId: null,
        campaignId: null,
        campaignType: null,
        ownerType: 'BUSINESS',
        itemType: 'ANNOUNCEMENT',
        title: 'Continue to our partner',
        description: 'You are being redirected.',
        imageUrl: null,
        mediaType: 'image',
        destinationType: 'EXTERNAL',
        destinationUrl: fallback.url,
        ctaLabel: 'Continue',
        ctaType: 'redirect',
        isPremium: false,
        disclosure: null,
        startDate: null,
        endDate: null,
      };
    }

    return {
      rotatorItemId: 'fallback-branded',
      promotionalItemId: 'fallback-branded',
      businessId: 'mcomlinks',
      businessName: 'MCOMLINKS',
      businessLogoUrl: null,
      brandId: null,
      brandName: null,
      groupId: null,
      campaignId: null,
      campaignType: null,
      ownerType: 'BUSINESS',
      itemType: 'ANNOUNCEMENT',
      title:
        fallback.type === 'expired'
          ? 'This offer has ended'
          : '✨ Discover your local high street',
      description:
        fallback.message ??
        'Check back later for new offers from local businesses.',
      imageUrl:
        'https://images.unsplash.com/photo-1556740734-75474a001421?w=600&h=400&fit=crop',
      mediaType: 'image',
      destinationType: 'EXTERNAL',
      destinationUrl: 'https://mcomlinks.com',
      ctaLabel: 'Visit MCOMLINKS',
      ctaType: 'redirect',
      isPremium: true,
      disclosure: null,
      startDate: null,
      endDate: null,
    };
  }

  private cacheDefinition(
    key: string,
    definition: RotatorDefinition,
  ): void {
    this.cache.set(key, definition);
    this.cache.set(
      `context:${definition.context.type}:${definition.context.id}`,
      definition,
    );
    this.cache.set(
      `context:${definition.context.type}:${definition.context.slug}`,
      definition,
    );
    if (definition.rotator) {
      this.cache.set(`rotator:id:${definition.rotator.id}`, definition);
    }
  }

  private emptyPublicExperience(
    type: RotatorContextType,
    fallback: RotatorFallback,
  ): PublicRotatorExperience {
    return {
      context: {
        type,
        id: 'unknown',
        slug: 'unknown',
        name: 'MCOMLINKS',
        campaignName: 'Universal Discovery',
        status: 'active',
        city: null,
        borough: null,
        postcode: null,
        scope: type.toLowerCase(),
        disclosure: null,
      },
      group: null,
      campaign: null,
      brand: null,
      business: null,
      rotator: null,
      items: [],
      fallback,
    };
  }

  private fallbackPublicNext(
    type: RotatorContextType,
    fallback: RotatorFallback,
  ): PublicRotatorNextResult {
    const experience = this.emptyPublicExperience(type, fallback);
    return {
      context: experience.context,
      group: null,
      campaign: null,
      brand: null,
      business: null,
      rotator: null,
      item: this.buildFallbackItem(fallback),
      totalEligible: 0,
      fallback,
    };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private trackingMetadata(
    type: string,
    context: RotatorTrackingContext,
  ): string | null {
    const payload: Record<string, unknown> = {};
    if (context.email) payload.email = context.email;
    if (context.phone) payload.phone = context.phone;
    if (context.duration !== undefined) payload.duration = context.duration;
    if (type !== 'QUICK_CLAIM' && Object.keys(payload).length === 0) {
      return null;
    }
    return JSON.stringify(payload);
  }

  private parseJson<T>(value?: string | null): T | null {
    if (!value) return null;
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
}
