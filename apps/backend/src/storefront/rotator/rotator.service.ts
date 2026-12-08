import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  PUBLIC_CAMPAIGN_STATUSES,
  PUBLIC_ROTATOR_STATUSES,
  ROTATOR_ITEM_STATUS,
  ROTATOR_STATUS,
  ROTATOR_TYPE,
  type RotationStrategy,
} from '../../common/domain.constants';
import { RotatorCacheService } from './rotator-cache.service';
import { TrackingService } from '../../tracking/tracking.service';
import {
  orderItems,
  selectByStrategy,
  withEffectiveWeights,
} from './rotator.strategy';
import type {
  EligibleRotatorItem,
  PublicHighStreetExperience,
  PublicRotatorItem,
  RotatorDefinition,
  RotatorFallback,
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
          campaign: {
            include: {
              steps: { orderBy: { position: 'asc' as const } },
              business: {
                select: {
                  id: true,
                  name: true,
                  logoUrl: true,
                  status: true,
                  subscriptionStatus: true,
                  planExpiresAt: true,
                  user: {
                    select: {
                      membership: {
                        select: {
                          isActive: true,
                          expiresAt: true,
                          planVariant: { select: { configuration: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          business: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              status: true,
              subscriptionStatus: true,
              planExpiresAt: true,
              user: {
                select: {
                  membership: {
                    select: {
                      isActive: true,
                      expiresAt: true,
                      planVariant: { select: { configuration: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

@Injectable()
export class RotatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RotatorCacheService,
    private readonly tracking: TrackingService,
  ) {}

  async getDefinition(
    idOrSlug: string,
    useCache = true,
  ): Promise<RotatorDefinition | null> {
    const key = `high-street:${idOrSlug}`;
    if (useCache) {
      const cached = this.cache.get<RotatorDefinition>(key);
      if (cached) return cached;
    }

    const highStreet = await this.prisma.highStreet.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: highStreetInclude,
    });
    if (!highStreet) return null;

    const definition = this.toDefinition(highStreet);
    if (useCache) this.cache.set(key, definition);
    return definition;
  }

  async getExperience(slug: string): Promise<PublicHighStreetExperience> {
    const definition = await this.getDefinition(slug);
    if (!definition) {
      return this.emptyExperience({
        id: slug,
        slug,
        name: 'MCOMLINKS',
        campaignName: 'MCOMLINKS',
        city: null,
        borough: null,
        postcode: null,
        status: 'active',
        isActive: true,
        scope: 'hyperlocal',
      });
    }

    const items = this.eligibleItems(definition).map((item) =>
      this.toPublicItem(item),
    );
    return {
      highStreet: this.publicHighStreet(definition),
      rotator: definition.rotator
        ? {
            id: definition.rotator.id,
            slug: definition.rotator.slug,
            name: definition.rotator.name,
            strategy: definition.rotator.strategy,
            status: definition.rotator.status,
          }
        : null,
      items,
      fallback: this.resolveFallback(definition),
    };
  }

  async getNext(
    slug: string,
    options: { tracking?: RotatorTrackingContext } = {},
  ): Promise<RotatorNextResult> {
    const definition = await this.getDefinition(slug, false);
    if (!definition) {
      return this.fallbackNext(
        {
          id: slug,
          slug,
          name: 'MCOMLINKS',
          campaignName: 'MCOMLINKS',
          city: null,
          borough: null,
          postcode: null,
          status: 'active',
          isActive: true,
          scope: 'hyperlocal',
        },
        this.defaultFallback(),
      );
    }

    if (!this.isRotatorPublic(definition)) {
      return this.fallbackNext(
        this.publicHighStreet(definition),
        this.resolveFallback(definition),
      );
    }

    const eligible = this.eligibleItems(definition);
    if (!eligible.length || !definition.rotator) {
      return this.fallbackNext(
        this.publicHighStreet(definition),
        this.resolveFallback(definition),
      );
    }

    const selection = selectByStrategy(
      definition.rotator.strategy,
      eligible,
      {
        pointer: definition.rotator.pointer,
        lastItemId: definition.rotator.lastItemId,
      },
    );
    if (!selection) {
      return this.fallbackNext(
        this.publicHighStreet(definition),
        this.resolveFallback(definition),
      );
    }

    await this.prisma.$transaction([
      this.prisma.rotator.update({
        where: { id: definition.rotator.id },
        data: {
          pointer: selection.nextPointer,
          lastItemId: selection.nextLastItemId,
        },
      }),
      this.prisma.rotatorItem.update({
        where: { id: selection.item.id },
        data: { deliveredCount: { increment: 1 } },
      }),
    ]);

    await this.tracking.record(
      {
        eventType: 'IMPRESSION',
        businessId: selection.item.businessId,
        highStreetId: definition.highStreet?.id ?? null,
        rotatorId: definition.rotator.id,
        rotatorItemId: selection.item.id,
        campaignId: selection.item.campaignId,
        sessionId: options.tracking?.sessionId ?? null,
        device: options.tracking?.device ?? null,
      },
    ).catch(() => undefined);

    return {
      highStreet: this.publicHighStreet(definition),
      rotator: {
        id: definition.rotator.id,
        slug: definition.rotator.slug,
        name: definition.rotator.name,
        strategy: definition.rotator.strategy,
        status: definition.rotator.status,
      },
      item: this.toPublicItem(selection.item),
      totalEligible: eligible.length,
      fallback: this.resolveFallback(definition),
    };
  }

  async trackAction(
    slug: string,
    itemId: string,
    type: string,
    context: RotatorTrackingContext = {},
  ) {
    const definition = await this.getDefinition(slug);
    if (!definition) throw new BadRequestException('QLink not found');
    const item = definition.items.find((row) => row.id === itemId);
    if (!item) throw new BadRequestException('QLink item not found');

    return this.tracking.record({
      eventType: this.normalizeAction(type),
      businessId: item.businessId,
      highStreetId: definition.highStreet?.id ?? null,
      rotatorId: definition.rotator?.id ?? null,
      rotatorItemId: item.id,
      campaignId: item.campaignId,
      sessionId: context.sessionId ?? null,
      device: context.device ?? null,
      destinationUrl: item.content.destinationUrl,
    });
  }

  async preview(
    rotatorId: string,
    options: { count?: number; strategy?: RotationStrategy } = {},
  ) {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: {
        items: {
          orderBy: [{ priority: 'desc' }, { position: 'asc' }],
          include: {
            campaign: {
              include: {
                steps: { orderBy: { position: 'asc' } },
                business: {
                  select: {
                    id: true,
                    name: true,
                    logoUrl: true,
                    status: true,
                    subscriptionStatus: true,
                    planExpiresAt: true,
                    user: {
                      select: {
                        membership: {
                          select: {
                            isActive: true,
                            expiresAt: true,
                            planVariant: { select: { configuration: true } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            business: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                status: true,
                subscriptionStatus: true,
                planExpiresAt: true,
                user: {
                  select: {
                    membership: {
                      select: {
                        isActive: true,
                        expiresAt: true,
                        planVariant: { select: { configuration: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        highStreet: true,
      },
    });
    if (!rotator) throw new BadRequestException('QLink not found');

    const definition = this.toDefinitionFromRotator(rotator);
    const eligible = this.eligibleItems(definition);
    const strategy = options.strategy ?? definition.rotator?.strategy ?? 'sequential';
    const count = Math.min(Math.max(options.count ?? 8, 1), 25);
    const results: Array<
      PublicRotatorItem & {
        planPriority: number | null;
        effectiveWeight: number;
      }
    > = [];
    let pointer = definition.rotator?.pointer ?? 0;
    let lastItemId = definition.rotator?.lastItemId ?? null;

    for (let index = 0; index < count; index += 1) {
      const selection = selectByStrategy(strategy, eligible, {
        pointer,
        lastItemId,
      });
      if (!selection) break;
      results.push({
        ...this.toPublicItem(selection.item),
        planPriority: selection.item.planPriority ?? null,
        effectiveWeight: selection.item.effectiveWeight,
      });
      pointer = selection.nextPointer;
      lastItemId = selection.nextLastItemId;
    }

    return { strategy, items: results };
  }

  async testFallback(rotatorId: string): Promise<RotatorFallback> {
    const rotator = await this.prisma.rotator.findUnique({
      where: { id: rotatorId },
      include: { highStreet: true },
    });
    if (!rotator) throw new BadRequestException('QLink not found');
    return this.resolveFallback(this.toDefinitionFromRotator(rotator));
  }

  // -------------------------------------------------------------------------
  // Definition builders
  // -------------------------------------------------------------------------

  private toDefinition(highStreet: any): RotatorDefinition {
    const rotator = highStreet.rotators?.[0] ?? null;
    return {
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
      highStreet: this.mapHighStreet(highStreet),
      rotator: rotator
        ? {
            id: rotator.id,
            slug: rotator.slug,
            name: rotator.name,
            rotatorType: rotator.rotatorType,
            status: rotator.status,
            strategy: rotator.strategy,
            fallbackBehavior: rotator.fallbackBehavior,
            customLink: rotator.customLink,
            pointer: rotator.pointer,
            lastItemId: rotator.lastItemId,
            startDate: rotator.startDate,
            endDate: rotator.endDate,
          }
        : null,
      items: (rotator?.items ?? []).map((item: any) => this.mapItem(item)),
    };
  }

  private toDefinitionFromRotator(rotator: any): RotatorDefinition {
    const highStreet = rotator.highStreet;
    return {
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
      highStreet: highStreet ? this.mapHighStreet(highStreet) : null,
      rotator: {
        id: rotator.id,
        slug: rotator.slug,
        name: rotator.name,
        rotatorType: rotator.rotatorType,
        status: rotator.status,
        strategy: rotator.strategy,
        fallbackBehavior: rotator.fallbackBehavior,
        customLink: rotator.customLink,
        pointer: rotator.pointer,
        lastItemId: rotator.lastItemId,
        startDate: rotator.startDate,
        endDate: rotator.endDate,
      },
      items: (rotator.items ?? []).map((item: any) => this.mapItem(item)),
    };
  }

  private mapHighStreet(highStreet: any) {
    return {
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
  }

  private mapItem(item: any): RotatorItemDefinition {
    const campaign = item.campaign;
    const business = item.business ?? campaign?.business ?? null;
    const membership = business?.user?.membership ?? null;
    const membershipActive =
      membership?.isActive &&
      (!membership.expiresAt || new Date(membership.expiresAt) > new Date());
    let planPriority: number | null = null;
    if (membershipActive && membership?.planVariant?.configuration) {
      try {
        const config =
          typeof membership.planVariant.configuration === 'string'
            ? JSON.parse(membership.planVariant.configuration)
            : membership.planVariant.configuration;
        const raw = Number(config?.quotas?.highStreetPriority);
        if (Number.isFinite(raw)) {
          planPriority = Math.min(10, Math.max(1, Math.trunc(raw)));
        }
      } catch {
        planPriority = null;
      }
    }
    return {
      id: item.id,
      campaignId: item.campaignId,
      businessId: item.businessId ?? campaign?.businessId ?? null,
      position: item.position,
      weight: item.weight,
      priority: item.priority,
      planPriority,
      status: item.status,
      startDate: item.startDate,
      endDate: item.endDate,
      scarcityLimit: item.scarcityLimit,
      deliveredCount: item.deliveredCount,
      claimCount: item.claimCount,
      pausedAt: item.pausedAt,
      pauseReason: item.pauseReason,
      content: {
        id: campaign.id,
        campaignId: campaign.id,
        campaignSlug: campaign.slug,
        contentType: campaign.contentType,
        title: campaign.title,
        shortDescription: campaign.shortDescription,
        category: campaign.category ?? null,
        duration: campaign.duration ?? null,
        imageUrl: campaign.imageUrl,
        imageUrls:
          Array.isArray(campaign.imageUrls) && campaign.imageUrls.length
            ? campaign.imageUrls
            : campaign.imageUrl
              ? [campaign.imageUrl]
              : [],
        mediaType: campaign.mediaType,
        destinationType: campaign.destinationType,
        destinationUrl: campaign.destinationUrl,
        ctaLabel: campaign.ctaLabel,
        ctaType: campaign.ctaType,
        status: campaign.status,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        externalCouponCode: campaign.externalCouponCode,
        instructions: (campaign.steps ?? []).map((step: any) => ({
          title: step.title,
          body: step.body,
        })),
      },
      business: business
        ? {
            id: business.id,
            name: business.name,
            logoUrl: business.logoUrl,
            status: business.status,
            subscriptionStatus: business.subscriptionStatus,
            planExpiresAt: business.planExpiresAt,
            membershipActive:
              business.subscriptionStatus === 'active' &&
              (!membership ||
                (membership.isActive &&
                  (!membership.expiresAt ||
                    new Date(membership.expiresAt) > new Date()))),
            membershipExpiresAt:
              membership?.expiresAt ?? business.planExpiresAt,
            priorityBoost: false,
          }
        : null,
    };
  }

  private eligibleItems(definition: RotatorDefinition): EligibleRotatorItem[] {
    const now = new Date();
    return orderItems(
      withEffectiveWeights(
        definition.items.filter(
          (item) =>
            item.status === ROTATOR_ITEM_STATUS.INCLUDED &&
            this.isWithinWindow(item.startDate, item.endDate, now) &&
            this.isWithinWindow(
              item.content.startDate,
              item.content.endDate,
              now,
            ) &&
            PUBLIC_CAMPAIGN_STATUSES.includes(
              item.content.status as never,
            ) &&
            (!item.business ||
              (item.business.status === 'active' &&
                item.business.membershipActive &&
                (!item.business.planExpiresAt ||
                  item.business.planExpiresAt >= now) &&
                (!item.business.membershipExpiresAt ||
                  item.business.membershipExpiresAt >= now))),
        ),
      ),
    );
  }

  private isRotatorPublic(definition: RotatorDefinition): boolean {
    const { highStreet, rotator } = definition;
    if (!highStreet || !rotator) return false;
    if (highStreet.status !== 'active' || !highStreet.isActive) return false;
    if (!PUBLIC_ROTATOR_STATUSES.includes(rotator.status as never)) {
      return false;
    }
    return this.isWithinWindow(rotator.startDate, rotator.endDate, new Date());
  }

  private isWithinWindow(
    start: Date | null,
    end: Date | null,
    now: Date,
  ): boolean {
    if (start && start > now) return false;
    if (end && end < now) return false;
    return true;
  }

  private toPublicItem(item: EligibleRotatorItem): PublicRotatorItem {
    return {
      rotatorItemId: item.id,
      campaignId: item.campaignId,
      campaignSlug: item.content.campaignSlug,
      businessId: item.businessId,
      businessName: item.business?.name ?? 'MCOMLINKS',
      businessLogoUrl: item.business?.logoUrl ?? null,
      highStreetId: null,
      campaignType: 'BUSINESS',
      contentType: item.content.contentType,
      placement: 'HIGH_STREET',
      title: item.content.title,
      description: item.content.shortDescription,
      category: item.content.category,
      duration: item.content.duration,
      imageUrl: item.content.imageUrl,
      imageUrls: item.content.imageUrls,
      mediaType: item.content.mediaType,
      destinationType: item.content.destinationType,
      destinationUrl: item.content.destinationUrl,
      ctaLabel: item.content.ctaLabel,
      ctaType: item.content.ctaType,
      externalCouponCode: item.content.externalCouponCode,
      instructions: item.content.instructions,
      isPremium: false,
      startDate: item.content.startDate?.toISOString() ?? null,
      endDate: item.content.endDate?.toISOString() ?? null,
    };
  }

  private publicHighStreet(definition: RotatorDefinition) {
    const highStreet = definition.highStreet!;
    return {
      ...highStreet,
      highStreetId: highStreet.id,
    };
  }

  private resolveFallback(definition: RotatorDefinition): RotatorFallback {
    if (definition.rotator?.fallbackBehavior === 'link' && definition.rotator.customLink) {
      return { type: 'link', url: definition.rotator.customLink };
    }
    if (
      definition.rotator?.endDate &&
      definition.rotator.endDate < new Date()
    ) {
      return {
        type: 'expired',
        message: 'This rotation has ended. Check back soon for new offers.',
      };
    }
    return this.defaultFallback();
  }

  private defaultFallback(): RotatorFallback {
    return {
      type: 'default',
      message: 'No active campaigns right now. Check back soon.',
    };
  }

  private emptyExperience(highStreet: any): PublicHighStreetExperience {
    return {
      highStreet: { ...highStreet, highStreetId: highStreet.id },
      rotator: null,
      items: [],
      fallback: this.defaultFallback(),
    };
  }

  private fallbackNext(
    highStreet: any,
    fallback: RotatorFallback,
  ): RotatorNextResult {
    return {
      highStreet: { ...highStreet, highStreetId: highStreet.id ?? highStreet.slug },
      rotator: null,
      item: {
        rotatorItemId: 'fallback',
        campaignId: '',
        campaignSlug: '',
        businessId: null,
        businessName: 'MCOMLINKS',
        businessLogoUrl: null,
        highStreetId: highStreet.id ?? null,
        campaignType: null,
        contentType: 'FALLBACK',
        placement: 'HIGH_STREET',
        title: 'MCOMLINKS',
        description: fallback.message ?? 'Check back soon.',
        category: null,
        duration: null,
        imageUrl: null,
        imageUrls: [],
        mediaType: 'image',
        destinationType: 'INTERNAL',
        destinationUrl: null,
        ctaLabel: 'Find out more',
        ctaType: 'redirect',
        externalCouponCode: null,
        instructions: [],
        isPremium: false,
        startDate: null,
        endDate: null,
      },
      totalEligible: 0,
      fallback,
    };
  }

  private normalizeAction(type: string) {
    const upper = (type || '').toUpperCase();
    if (['CLICK', 'CALL_CLICK', 'DIRECTIONS', 'ENGAGEMENT'].includes(upper)) {
      return upper as 'CLICK' | 'CALL_CLICK' | 'DIRECTIONS' | 'ENGAGEMENT';
    }
    return 'CLICK';
  }
}
