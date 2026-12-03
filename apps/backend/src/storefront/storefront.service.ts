import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  OFFER_STATUS,
  ROTATION_STRATEGIES,
  SUBSCRIPTION_STATUS,
} from '../common/domain.constants';
import { FEATURES } from '../config/feature-flags';

const ALLOWED_TRACK_TYPES = new Set([
  'SCAN',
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

interface TrackContext {
  email?: string;
  phone?: string;
  duration?: number;
}

@Injectable()
export class StorefrontService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Return the full eligible pool for a location so the storefront can offer
   * next/previous navigation. This is the Phase 0 replacement for the
   * frontend mock rotator.
   */
  async getOfferPool(locationIdOrSlug: string) {
    const location = await this.findLocation(locationIdOrSlug);

    if (!location || !location.isActive || !location.rotatorConfig) {
      return this.getFallbackPool(location);
    }

    const config = location.rotatorConfig;
    const offers = await this.getEligibleOffers();

    if (offers.length === 0) {
      return this.getFallbackPool(location);
    }

    const ordered = this.orderPool(offers, config);

    return {
      offers: ordered.map((offer) => this.toPublicOffer(offer)),
      location: {
        id: location.id,
        name: location.name,
        campaignName: location.campaignName,
      },
      exposureType: location.scope === 'national' ? 'national' : 'hyperlocal',
    };
  }

  async getNextOffer(locationIdOrSlug: string) {
    const location = await this.findLocation(locationIdOrSlug);

    if (!location || !location.isActive || !location.rotatorConfig) {
      return this.getFallbackOffer(location?.rotatorConfig);
    }

    const config = location.rotatorConfig;
    const now = new Date();
    const offers = await this.getEligibleOffers();

    if (offers.length === 0) {
      return this.getFallbackOffer(config);
    }

    let selectedOffer = offers[0];
    let nextPointer = config.pointer;

    if (config.type === ROTATION_STRATEGIES.RANDOM) {
      selectedOffer = this.pickWeighted(offers);
    } else {
      const ordered = this.orderPool(offers, config);
      let selectedIndex = config.pointer % ordered.length;
      selectedOffer = ordered[selectedIndex];
      nextPointer = (selectedIndex + 1) % ordered.length;

      if (config.type === ROTATION_STRATEGIES.SCARCITY) {
        const limits = this.parseJson<Record<string, number | string>>(
          config.scarcityLimits,
        );
        const isExhausted = (offer: any) => {
          const rawLimit = limits[offer.id];
          if (rawLimit === undefined || rawLimit === null) return false;
          const limit = Number(rawLimit);
          if (!Number.isFinite(limit) || limit <= 0) return false;
          return offer.claims >= limit;
        };

        if (isExhausted(selectedOffer)) {
          let found = false;
          for (let offset = 1; offset < ordered.length; offset++) {
            const index = (selectedIndex + offset) % ordered.length;
            if (!isExhausted(ordered[index])) {
              selectedOffer = ordered[index];
              nextPointer = (index + 1) % ordered.length;
              found = true;
              break;
            }
          }
          if (!found) {
            return this.getFallbackOffer(config);
          }
        }
      }
    }

    // Record the scan for the offer that was actually shown.
    await this.prisma.activity.create({
      data: {
        type: 'SCAN',
        description: `Storefront Scan: ${location.name}`,
        offerId: selectedOffer.id,
        interestScore: 'low',
      },
    });

    await this.prisma.offer.update({
      where: { id: selectedOffer.id },
      data: { scans: { increment: 1 } },
    });

    if (config.type !== ROTATION_STRATEGIES.RANDOM) {
      // Optimistic concurrency: only advance if the pointer is unchanged.
      await this.prisma.rotatorConfig.updateMany({
        where: { id: config.id, pointer: config.pointer },
        data: { pointer: nextPointer },
      });
    }

    return {
      offer: this.toPublicOffer(selectedOffer),
      location: {
        id: location.id,
        name: location.name,
        campaignName: location.campaignName,
      },
    };
  }

  async getOfferById(offerId: string) {
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
    });

    if (!offer) return null;

    // Redemption codes are sensitive entitlements; never expose them via the
    // public storefront endpoint.
    return this.toPublicOffer(offer);
  }

  async trackAction(
    locationId: string,
    offerId: string,
    type: string,
    context: TrackContext = {},
  ) {
    if (!ALLOWED_TRACK_TYPES.has(type)) {
      throw new BadRequestException(`Unsupported engagement type: ${type}`);
    }

    if (type === 'QUICK_CLAIM' && !FEATURES.leadCapture) {
      throw new BadRequestException('Lead capture is currently disabled');
    }

    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
    });
    if (!offer) {
      throw new BadRequestException('Offer not found');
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

    // Increment the specific stat on the offer.
    if (type === 'CLAIM' || type === 'REDEMPTION') {
      await this.prisma.offer.update({
        where: { id: offerId },
        data: { claims: { increment: 1 } },
      });
    }

    const metadata =
      type === 'QUICK_CLAIM' || context.duration !== undefined
        ? JSON.stringify({
            ...(context.email ? { email: context.email } : {}),
            ...(context.phone ? { phone: context.phone } : {}),
            ...(context.duration !== undefined
              ? { duration: context.duration }
              : {}),
          })
        : null;

    return this.prisma.activity.create({
      data: {
        type,
        description:
          type === 'QUICK_CLAIM'
            ? `Lead captured for offer ${offerId}`
            : `${type} event at location ${locationId}`,
        offerId,
        interestScore: type === 'SCAN' ? 'low' : 'high',
        metadata,
      },
    });
  }

  private async findLocation(locationIdOrSlug: string) {
    let location = await this.prisma.location
      .findUnique({
        where: { id: locationIdOrSlug },
        include: { rotatorConfig: true },
      })
      .catch(() => null);

    if (!location) {
      location = await this.prisma.location
        .findUnique({
          where: { slug: locationIdOrSlug },
          include: { rotatorConfig: true },
        })
        .catch(() => null);
    }

    return location;
  }

  /**
   * Filter approved/date-valid offers and enforce "No Payment = No Visibility"
   * using the business ID where available.
   */
  private async getEligibleOffers() {
    const now = new Date();

    const rawValidOffers = await this.prisma.offer.findMany({
      where: {
        status: OFFER_STATUS.APPROVED,
        startDate: { lte: now },
        endDate: { gte: now },
      },
    });

    if (rawValidOffers.length === 0) return [];

    const businessIds = [
      ...new Set(
        rawValidOffers
          .map((o) => o.businessId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const legacyNames = [
      ...new Set(
        rawValidOffers
          .filter((o) => !o.businessId)
          .map((o) => o.businessName),
      ),
    ];

    const profiles = await this.prisma.businessProfile.findMany({
      where: {
        OR: [
          ...(businessIds.length ? [{ id: { in: businessIds } }] : []),
          ...(legacyNames.length ? [{ name: { in: legacyNames } }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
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
    });

    const profilesById = new Map(profiles.map((p) => [p.id, p]));
    const profilesByName = new Map(
      profiles.map((p) => [p.name, p]),
    );

    const lockedOut = new Set<string>();
    const priorityBoosted = new Set<string>();

    for (const offer of rawValidOffers) {
      const profile = offer.businessId
        ? profilesById.get(offer.businessId)
        : profilesByName.get(offer.businessName);

      // Legacy/unlinked offers are not locked out; there is no billing record
      // to evaluate yet.
      if (!profile) continue;

      let isLocked =
        profile.subscriptionStatus !== SUBSCRIPTION_STATUS.ACTIVE ||
        (profile.planExpiresAt !== null && profile.planExpiresAt < now);

      if (profile.user?.membership) {
        const membership = profile.user.membership;
        if (
          !membership.isActive ||
          (membership.expiresAt && membership.expiresAt < now)
        ) {
          isLocked = true;
        }

        const configuration = this.parseJson<any>(
          membership.planVariant?.configuration,
        );
        if (configuration?.featureFlags?.priorityBoost === true) {
          priorityBoosted.add(profile.id);
        }
      }

      if (isLocked) lockedOut.add(profile.id);
    }

    const validOffers = rawValidOffers.filter((offer) => {
      const profile = offer.businessId
        ? profilesById.get(offer.businessId)
        : profilesByName.get(offer.businessName);
      return !profile || !lockedOut.has(profile.id);
    });

    return validOffers.map((offer) => {
      const profile = offer.businessId
        ? profilesById.get(offer.businessId)
        : profilesByName.get(offer.businessName);
      if (profile && priorityBoosted.has(profile.id)) {
        return { ...offer, rotationWeight: 2 };
      }
      return { ...offer, rotationWeight: 1 };
    });
  }

  private orderPool(offers: any[], config: any): any[] {
    const weights = this.parseJson<Record<string, number>>(config.weights);
    const withWeights = offers.map((offer) => ({
      offer,
      weight:
        Math.max(1, Number(weights[offer.id] || 1)) *
        (offer.rotationWeight || 1),
    }));

    let sequence: string[] = [];
    try {
      sequence = JSON.parse(config.offerSequence || '[]');
      if (!Array.isArray(sequence)) sequence = [];
    } catch {
      sequence = [];
    }

    const sequenceOffers = sequence
      .map((id) => withWeights.find((entry) => entry.offer.id === id))
      .filter((entry): entry is { offer: any; weight: number } => !!entry);

    const others = withWeights
      .filter((entry) => !sequence.includes(entry.offer.id))
      .sort((a, b) => {
        if (a.offer.isPremium !== b.offer.isPremium) {
          return a.offer.isPremium ? -1 : 1;
        }
        return b.offer.createdAt.getTime() - a.offer.createdAt.getTime();
      });

    const ordered = [...sequenceOffers, ...others];

    if (config.type === ROTATION_STRATEGIES.SPLIT) {
      return ordered.flatMap((entry) =>
        Array.from({ length: entry.weight }, () => entry.offer),
      );
    }

    if (config.type === ROTATION_STRATEGIES.RANDOM) {
      return this.weightedShuffle(ordered);
    }

    if (config.type === ROTATION_STRATEGIES.SCARCITY) {
      const limits = this.parseJson<Record<string, number | string>>(
        config.scarcityLimits,
      );
      return ordered
        .filter((entry) => {
          const rawLimit = limits[entry.offer.id];
          if (rawLimit === undefined || rawLimit === null) return true;
          const limit = Number(rawLimit);
          if (!Number.isFinite(limit) || limit <= 0) return true;
          return entry.offer.claims < limit;
        })
        .map((entry) => entry.offer);
    }

    return ordered.map((entry) => entry.offer);
  }

  private weightedShuffle(
    entries: Array<{ offer: any; weight: number }>,
  ): any[] {
    const remaining = [...entries];
    const result: any[] = [];

    while (remaining.length > 0) {
      const total = remaining.reduce((sum, entry) => sum + entry.weight, 0);
      let cursor = Math.random() * total;
      let index = remaining.length - 1;
      for (let i = 0; i < remaining.length; i++) {
        cursor -= remaining[i].weight;
        if (cursor < 0) {
          index = i;
          break;
        }
      }
      result.push(remaining[index].offer);
      remaining.splice(index, 1);
    }

    return result;
  }

  private pickWeighted(offers: any[]): any {
    const total = offers.reduce(
      (sum, offer) => sum + (offer.rotationWeight || 1),
      0,
    );
    let cursor = Math.random() * total;
    for (const offer of offers) {
      cursor -= offer.rotationWeight || 1;
      if (cursor < 0) return offer;
    }
    return offers[offers.length - 1];
  }

  private toPublicOffer(offer: any) {
    const {
      redemptionCode: _redemptionCode,
      rejectionReason: _rejectionReason,
      rotationWeight: _rotationWeight,
      ...publicOffer
    } = offer;
    return publicOffer;
  }

  private parseJson<T>(value?: string | null): T {
    try {
      return JSON.parse(value || '{}') as T;
    } catch {
      return {} as T;
    }
  }

  private getFallbackPool(location?: any) {
    const fallback = this.getFallbackOffer(location?.rotatorConfig);

    if ('offer' in fallback) {
      return {
        offers: [fallback.offer],
        location: fallback.location,
        exposureType: 'fallback',
      };
    }

    // Custom-link fallback: expose it as a synthetic redirect offer.
    return {
      offers: [
        {
          id: 'fallback-link',
          businessName: 'MCOMLINKS',
          headline: 'Continue to our partner',
          description: 'You are being redirected.',
          imageUrl: '',
          ctaLabel: 'Continue',
          ctaType: 'redirect',
          leadDestination: fallback.url,
          status: 'approved',
          startDate: new Date(),
          endDate: new Date('2099-12-31'),
        },
      ],
      location: {
        id: location?.id || 'unknown',
        name: location?.name || 'MCOMLINKS',
        campaignName: location?.campaignName || 'Universal Discovery',
      },
      exposureType: 'fallback',
    };
  }

  private getFallbackOffer(config?: any) {
    if (config && config.fallbackBehavior === 'link' && config.customLink) {
      return {
        action: 'redirect',
        url: config.customLink,
      };
    }

    return {
      offer: {
        id: 'fallback-branded',
        businessName: 'MCOMLINKS',
        headline: '✨ Discover Low Street Deals',
        description:
          'The automated marketing machine for high streets. Check back later for new offers!',
        imageUrl:
          'https://images.unsplash.com/photo-1556740734-75474a001421?w=600&h=400&fit=crop',
        ctaLabel: 'Visit MCOMLINKS',
        ctaType: 'redirect',
        leadDestination: 'https://mcomlinks.com',
        isPremium: true,
        status: 'approved',
        scans: 0,
        claims: 0,
        activeViewers: 0,
        startDate: new Date(),
        endDate: new Date('2099-12-31'),
      },
      location: {
        id: 'unknown',
        name: 'MCOMLINKS',
        campaignName: 'Universal Discovery',
      },
    };
  }
}
