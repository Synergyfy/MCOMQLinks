import type { RotationStrategy } from '../../common/domain.constants';

export type RotatorContextType =
  | 'HIGH_STREET'
  | 'GROUP'
  | 'BUSINESS_CAMPAIGN'
  | 'BRAND';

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

export interface RotatorGroupSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  highStreetId: string | null;
  status: string;
}

export interface RotatorCampaignSummary {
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

export interface RotatorBrandSummary {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  status: string;
  disclosure: string | null;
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
  disclosure: string | null;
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
  couponCode: string | null;
}

export interface RotatorItemDefinition {
  id: string;
  promotionalItemId: string;
  businessId: string | null;
  brandId: string | null;
  campaignId: string | null;
  campaignStatus: string | null;
  campaignType: string | null;
  campaignDisclosure: string | null;
  campaignStartDate: Date | null;
  campaignEndDate: Date | null;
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
  business: RotatorBusinessSummary | null;
  brand: RotatorBrandSummary | null;
}

export interface RotatorDefinition {
  context: RotatorContextSummary;
  highStreet: RotatorHighStreetSummary | null;
  group: RotatorGroupSummary | null;
  campaign: RotatorCampaignSummary | null;
  brand: RotatorBrandSummary | null;
  business: RotatorBusinessSummary | null;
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
  /** Active member business IDs for a group rotator. */
  groupMemberBusinessIds: string[];
  /** High Street IDs and rotator IDs explicitly targeted by a brand campaign. */
  targetHighStreetIds: string[];
  targetRotatorIds: string[];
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
  businessId: string | null;
  businessName: string;
  businessLogoUrl: string | null;
  brandId: string | null;
  brandName: string | null;
  groupId: string | null;
  campaignId: string | null;
  campaignType: string | null;
  ownerType: 'BUSINESS' | 'BRAND';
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
  disclosure: string | null;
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

export interface PublicRotatorExperience {
  context: RotatorContextSummary;
  group: RotatorGroupSummary | null;
  campaign: RotatorCampaignSummary | null;
  brand: RotatorBrandSummary | null;
  business: RotatorBusinessSummary | null;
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

export interface PublicRotatorNextResult {
  context: RotatorContextSummary;
  group: RotatorGroupSummary | null;
  campaign: RotatorCampaignSummary | null;
  brand: RotatorBrandSummary | null;
  business: RotatorBusinessSummary | null;
  rotator: PublicRotatorExperience['rotator'];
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
