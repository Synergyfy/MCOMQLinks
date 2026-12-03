import type { RotationStrategy } from '../../common/domain.constants';

export interface RotatorHighStreetSummary {
  id: string;
  slug: string;
  name: string;
  campaignName: string;
  city: string | null;
  borough: string | null;
  postcode: string | null;
  status: string;
  isActive: boolean;
  scope: string;
}

export interface RotatorBusinessSummary {
  id: string;
  name: string;
  logoUrl: string | null;
  status: string;
  subscriptionStatus: string;
  planExpiresAt: Date | null;
  membershipActive: boolean;
  membershipExpiresAt: Date | null;
  priorityBoost: boolean;
}

export interface RotatorContentSummary {
  id: string;
  itemType: string;
  title: string;
  shortDescription: string;
  imageUrl: string | null;
  mediaType: string;
  destinationType: string;
  destinationUrl: string | null;
  ctaLabel: string;
  ctaType: string;
  status: string;
  startDate: Date;
  endDate: Date | null;
  legacyOfferId: string | null;
  couponCode: string | null;
}

export interface RotatorItemDefinition {
  id: string;
  promotionalItemId: string;
  businessId: string;
  position: number;
  weight: number;
  priority: number;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  scarcityLimit: number | null;
  deliveredCount: number;
  claimCount: number;
  pausedAt: Date | null;
  pauseReason: string | null;
  content: RotatorContentSummary;
  business: RotatorBusinessSummary;
}

export interface RotatorDefinition {
  highStreet: RotatorHighStreetSummary;
  rotator: {
    id: string;
    slug: string;
    name: string;
    rotatorType: string;
    status: string;
    strategy: RotationStrategy;
    fallbackBehavior: string;
    customLink: string | null;
    pointer: number;
    lastItemId: string | null;
    startDate: Date | null;
    endDate: Date | null;
  } | null;
  items: RotatorItemDefinition[];
}

/**
 * Volatile fields read on every selection. They are deliberately not cached so
 * the pointer and scarcity counters stay correct under concurrency.
 */
export interface RotatorDynamicState {
  pointer: number;
  lastItemId: string | null;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  items: Map<
    string,
    {
      status: string;
      startDate: Date | null;
      endDate: Date | null;
      scarcityLimit: number | null;
      deliveredCount: number;
      claimCount: number;
    }
  >;
}

export interface EligibleRotatorItem extends RotatorItemDefinition {
  effectiveWeight: number;
  deliveredCount: number;
  claimCount: number;
  scarcityLimit: number | null;
}

export interface RotatorFallback {
  type: 'default' | 'link' | 'expired';
  url?: string;
  message?: string;
}

export interface RotatorSelection {
  item: EligibleRotatorItem | null;
  strategy: RotationStrategy;
  pointer: number;
  nextPointer: number;
  fallback: RotatorFallback;
}

export interface PublicRotatorItem {
  rotatorItemId: string;
  promotionalItemId: string;
  offerId: string | null;
  businessId: string;
  businessName: string;
  businessLogoUrl: string | null;
  itemType: string;
  title: string;
  description: string;
  imageUrl: string | null;
  mediaType: string;
  destinationType: string;
  destinationUrl: string | null;
  ctaLabel: string;
  ctaType: string;
  isPremium: boolean;
  startDate: string | null;
  endDate: string | null;
}

export interface PublicHighStreetExperience {
  highStreet: RotatorHighStreetSummary & { highStreetId: string };
  rotator: {
    id: string;
    slug: string;
    name: string;
    strategy: RotationStrategy;
    status: string;
  } | null;
  items: PublicRotatorItem[];
  fallback: RotatorFallback;
}

export interface RotatorNextResult {
  highStreet: RotatorHighStreetSummary & { highStreetId: string };
  rotator: PublicHighStreetExperience['rotator'];
  item: PublicRotatorItem;
  totalEligible: number;
  fallback: RotatorFallback;
}

export interface RotatorTrackingContext {
  email?: string;
  phone?: string;
  duration?: number;
  visitorId?: string;
  device?: string;
  sessionId?: string;
}

