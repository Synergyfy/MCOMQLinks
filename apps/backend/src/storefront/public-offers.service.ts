import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CONTENT_STATUS,
  ROTATOR_ELIGIBLE_CONTENT_STATUSES,
} from '../common/domain.constants';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop';

/**
 * Public, read-only projection of a PromotionalItem for the offer detail,
 * claim and redeem flows. Only live, currently-valid content is exposed.
 */
@Injectable()
export class PublicOffersService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(id: string) {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id },
      include: {
        business: true,
        brand: true,
        coupon: true,
        offerDetail: true,
      },
    });

    if (!item || !this.isPublic(item)) {
      throw new NotFoundException('Offer not found');
    }

    return {
      id: item.id,
      promotionalItemId: item.id,
      businessId: item.businessId,
      businessName: item.business?.name ?? item.brand?.name ?? 'MCOMLINKS',
      businessLogoUrl: item.business?.logoUrl ?? item.brand?.logoUrl ?? null,
      brandId: item.brandId,
      headline: item.title,
      title: item.title,
      description: item.shortDescription || item.title,
      imageUrl: item.imageUrl || FALLBACK_IMAGE,
      mediaType: item.mediaType,
      itemType: item.itemType,
      ctaLabel: item.ctaLabel,
      ctaType: item.ctaType,
      destinationType: item.destinationType,
      destinationUrl: item.destinationUrl ?? '',
      leadDestination: item.destinationUrl ?? '',
      redirectUrl: item.destinationUrl ?? '',
      couponId: item.coupon?.id ?? null,
      redemptionCode: item.coupon?.code ?? null,
      redemptionInstructions:
        item.offerDetail?.redemptionInstructions ?? null,
      offerType: item.offerDetail?.offerType ?? 'GENERAL',
      price: item.offerDetail?.price ?? null,
      originalPrice: item.offerDetail?.originalPrice ?? null,
      terms: item.offerDetail?.terms ?? item.coupon?.terms ?? null,
      disclosure: item.brand?.disclosure ?? null,
      status: item.status,
      startDate: item.startDate,
      endDate: item.endDate,
      isPremium: false,
      scans: 0,
      claims: 0,
      activeViewers: 0,
    };
  }

  private isPublic(item: {
    status: string;
    startDate: Date;
    endDate: Date | null;
    business: {
      status: string;
      subscriptionStatus: string;
      planExpiresAt: Date | null;
    } | null;
    brand: { status: string } | null;
  }): boolean {
    const now = new Date();
    if (
      !(ROTATOR_ELIGIBLE_CONTENT_STATUSES as readonly string[]).includes(
        item.status,
      ) &&
      item.status !== CONTENT_STATUS.APPROVED
    ) {
      return false;
    }
    if (item.startDate > now) return false;
    if (item.endDate && item.endDate < now) return false;

    if (item.business) {
      if (item.business.status !== 'active') return false;
      if (item.business.subscriptionStatus !== 'active') return false;
      if (
        item.business.planExpiresAt &&
        item.business.planExpiresAt < now
      ) {
        return false;
      }
      return true;
    }

    return item.brand?.status === 'active';
  }
}
