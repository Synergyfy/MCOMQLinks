import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RotatorService } from './rotator/rotator.service';
import type {
  PublicRotatorItem,
  RotatorTrackingContext,
} from './rotator/rotator.types';

export interface LegacyLocation {
  id: string;
  name: string;
  campaignName: string;
}

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop';

/**
 * Compatibility layer for the legacy `/r/:locationId` storefront contract.
 *
 * Phase 2 delivery is owned by RotatorService. This service maps the new
 * PromotionalItem/RotatorItem model back to the legacy Offer-shaped response so
 * printed QR codes and older clients keep working while the customer UI moves
 * to `/h/:slug`.
 */
@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rotators: RotatorService,
  ) {}

  async getOfferPool(locationIdOrSlug: string) {
    const experience = await this.rotators.getExperience(locationIdOrSlug);
    const items =
      experience.items.length > 0
        ? experience.items
        : [this.rotators.buildFallbackItem(experience.fallback)];

    return {
      offers: items.map((item) =>
        this.toLegacyOffer(item, experience.highStreet.highStreetId),
      ),
      location: this.toLegacyLocation(experience.highStreet),
      exposureType:
        experience.items.length === 0
          ? 'fallback'
          : experience.highStreet.scope === 'national'
            ? 'national'
            : 'hyperlocal',
    };
  }

  async getNextOffer(locationIdOrSlug: string) {
    const next = await this.rotators.getNext(locationIdOrSlug);
    return {
      offer: this.toLegacyOffer(next.item, next.highStreet.highStreetId),
      location: this.toLegacyLocation(next.highStreet),
    };
  }

  async getOfferById(offerId: string) {
    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
    });

    if (offer) {
      const { rejectionReason: _rejectionReason, ...publicOffer } = offer;
      return publicOffer;
    }

    // Phase 2 safety net: rotator items reference PromotionalItem. If an item
    // was never projected into the legacy Offer table, the claim/redeem pages
    // can still resolve it by id.
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id: offerId },
      include: { business: true, brand: true, coupon: true, offerDetail: true },
    });
    if (!item) return null;

    return {
      id: item.id,
      businessId: item.businessId,
      businessName: item.business?.name ?? item.brand?.name ?? 'MCOMLINKS',
      headline: item.title,
      description: item.shortDescription || item.title,
      imageUrl: item.imageUrl || FALLBACK_IMAGE,
      mediaType: item.mediaType,
      ctaLabel: item.ctaLabel,
      ctaType: item.ctaType,
      leadDestination: item.destinationUrl ?? '',
      redirectUrl: item.destinationUrl ?? '',
      couponId: item.coupon?.id ?? null,
      redemptionCode: item.coupon?.code ?? null,
      redemptionInstructions:
        item.offerDetail?.redemptionInstructions ?? null,
      status: item.status,
      startDate: item.startDate,
      endDate: item.endDate,
      isPremium: false,
      scans: 0,
      claims: 0,
      activeViewers: 0,
    };
  }

  trackAction(
    locationId: string,
    offerId: string,
    type: string,
    context: RotatorTrackingContext = {},
  ) {
    return this.rotators.trackAction(locationId, offerId, type, context);
  }

  private toLegacyOffer(
    item: PublicRotatorItem,
    highStreetId: string,
  ): Record<string, unknown> {
    return {
      id: item.offerId ?? item.promotionalItemId,
      businessId: item.businessId,
      businessName: item.businessName,
      businessLogoUrl: item.businessLogoUrl,
      headline: item.title,
      description: item.description,
      imageUrl: item.imageUrl || FALLBACK_IMAGE,
      mediaType: item.mediaType,
      ctaLabel: item.ctaLabel,
      ctaType: item.ctaType,
      leadDestination: item.destinationUrl ?? '',
      redirectUrl: item.destinationUrl ?? '',
      status: 'approved',
      visibility: 'hyperlocal',
      isPremium: item.isPremium,
      startDate: item.startDate,
      endDate: item.endDate,
      scans: 0,
      claims: 0,
      activeViewers: 0,
      // Phase 2 context used by the storefront for tracking.
      highStreetId,
      rotatorItemId: item.rotatorItemId,
      promotionalItemId: item.promotionalItemId,
    };
  }

  private toLegacyLocation(
    highStreet: {
      highStreetId: string;
      name: string;
      campaignName: string;
    },
  ): LegacyLocation {
    return {
      id: highStreet.highStreetId,
      name: highStreet.name,
      campaignName: highStreet.campaignName,
    };
  }
}
