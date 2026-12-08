import type { RotationStrategy } from '../../common/domain.constants';

export type RotatorContextType = 'HIGH_STREET';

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

export interface RotatorCampaignSummary {
  id: string;
  slug: string;
  name: string;
  contentType: string;
  placement: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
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

export interface RotatorContextSummary {
  type: RotatorContextType;
  id: string;
  slug: string;
  name: string;
  campaignName: string;
  status: string;
  city: string | null;
  borough: string | null;
  postcode: string | null;
  scope: string;
  disclosure: null;
}

export interface RotatorInstruction {
  title: string;
  body: string;
}

export interface RotatorContentSummary {
  id: string;
  campaignId: string;
  campaignSlug: string;
  contentType: string;
  title: string;
  shortDescription: string;
  category: string | null;
  duration: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  mediaType: string;
  destinationType: string;
  destinationUrl: string | null;
  ctaLabel: string;
  ctaType: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  externalCouponCode: string | null;
  instructions: RotatorInstruction[];
}

export interface RotatorItemDefinition {
  id: string;
  campaignId: string;
  businessId: string | null;
  position: number;
  weight: number;
  priority: number;
  /** Live priority resolved from the business's current plan variant. */
  planPriority?: number | null;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  scarcityLimit: number | null;
  deliveredCount: number;
  claimCount: number;
  pausedAt: Date | null;
  pauseReason: string | null;
  content: RotatorContentSummary;
  business: RotatorBusinessSummary | null;
}

export interface RotatorDefinition {
  context: RotatorContextSummary;
  highStreet: RotatorHighStreetSummary | null;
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
  campaignId: string;
  campaignSlug: string;
  businessId: string | null;
  businessName: string;
  businessLogoUrl: string | null;
  highStreetId: string | null;
  campaignType: string | null;
  contentType: string;
  placement: string;
  title: string;
  description: string;
  category: string | null;
  duration: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  mediaType: string;
  destinationType: string;
  destinationUrl: string | null;
  ctaLabel: string;
  ctaType: string;
  externalCouponCode: string | null;
  instructions: RotatorInstruction[];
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
  device?: string;
  sessionId?: string;
  attributionToken?: string;
}
