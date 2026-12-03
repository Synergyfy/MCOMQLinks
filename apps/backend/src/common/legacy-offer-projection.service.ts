import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface ProjectableItem {
  id: string;
  businessId: string | null;
  business: { name: string } | null;
  legacyOfferId: string | null;
  itemType: string;
  title: string;
  shortDescription: string;
  imageUrl: string | null;
  mediaType: string;
  destinationUrl: string | null;
  ctaType: string;
  startDate: Date;
  endDate: Date | null;
  coupon: { code: string } | null;
  offerDetail: { redemptionInstructions: string | null } | null;
}

/**
 * Keeps the legacy `Offer` table in sync while the customer-facing claim and
 * redeem pages still read it. Phase 2 moves the rotator itself onto
 * `PromotionalItem`, but the CTA flows remain on `Offer` until Phase 4.
 *
 * The projection is idempotent: an item with `legacyOfferId` is updated, and an
 * item without one gets exactly one projected Offer.
 */
@Injectable()
export class LegacyOfferProjectionService {
  private readonly logger = new Logger(LegacyOfferProjectionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async project(itemId: string): Promise<string | null> {
    const item = await this.prisma.promotionalItem.findUnique({
      where: { id: itemId },
      include: { business: true, coupon: true, offerDetail: true },
    });
    if (!item || !item.businessId || !item.business) return null;
    return this.projectItem(item as ProjectableItem);
  }

  /**
   * Backfill helper for seed data and the Phase 2 migration. Projects every
   * approved/live promotional item that does not yet have a legacy Offer.
   */
  async projectApproved(limit = 500): Promise<{ projected: number; skipped: number }> {
    const items = await this.prisma.promotionalItem.findMany({
      where: {
        legacyOfferId: null,
        businessId: { not: null },
        status: { in: ['approved', 'scheduled', 'active'] },
      },
      include: { business: true, coupon: true, offerDetail: true },
      take: limit,
    });

    let projected = 0;
    for (const item of items) {
      if (!item.businessId || !item.business) continue;
      try {
        await this.projectItem(item);
        projected += 1;
      } catch (error) {
        this.logger.warn(
          `Could not project promotional item ${item.id}: ${(error as Error).message}`,
        );
      }
    }

    return { projected, skipped: items.length - projected };
  }

  private async projectItem(item: ProjectableItem): Promise<string> {
    if (!item.businessId || !item.business) {
      throw new Error('Brand-owned content cannot be projected to legacy Offer');
    }
    const data = {
      businessId: item.businessId,
      businessName: item.business.name,
      headline: item.title,
      description: item.shortDescription || item.title,
      imageUrl:
        item.imageUrl ||
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&h=400&fit=crop',
      mediaType: item.mediaType || 'image',
      startDate: item.startDate,
      endDate: item.endDate ?? new Date('2030-12-31T23:59:59Z'),
      ctaLabel: item.itemType === 'COUPON' ? 'Redeem Coupon' : 'Claim Offer',
      ctaType: item.ctaType,
      leadDestination: item.destinationUrl ?? '',
      redemptionCode: item.coupon?.code ?? null,
      redemptionInstructions:
        item.offerDetail?.redemptionInstructions ?? null,
      status: 'approved',
    };

    if (item.legacyOfferId) {
      const existing = await this.prisma.offer.findUnique({
        where: { id: item.legacyOfferId },
        select: { id: true },
      });
      if (existing) {
        await this.prisma.offer.update({
          where: { id: item.legacyOfferId },
          data,
        });
        return item.legacyOfferId;
      }
    }

    const offer = await this.prisma.offer.create({ data });
    await this.prisma.promotionalItem.update({
      where: { id: item.id },
      data: { legacyOfferId: offer.id },
    });
    return offer.id;
  }
}
