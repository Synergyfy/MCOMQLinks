import { Prisma } from '@prisma/client';

/**
 * Businesses used to be identified by a free-text name on offers. Phase 0 adds
 * `Offer.businessId`; all new reads/writes use the ID and legacy rows fall back
 * to the name only while `businessId` is still null.
 */
export interface BusinessIdentity {
  id: string;
  name: string;
}

export function offerBusinessWhere(
  business: BusinessIdentity,
): Prisma.OfferWhereInput {
  return {
    OR: [
      { businessId: business.id },
      { businessId: null, businessName: business.name },
    ],
  };
}

export function activityBusinessWhere(
  business: BusinessIdentity,
): Prisma.ActivityWhereInput {
  return { offer: offerBusinessWhere(business) };
}

export function offerBelongsToBusiness(
  offer: { businessId?: string | null; businessName?: string | null },
  business: BusinessIdentity,
): boolean {
  if (offer.businessId) {
    return offer.businessId === business.id;
  }
  return offer.businessName === business.name;
}
