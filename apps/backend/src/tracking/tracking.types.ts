import type { TrackingEventType } from '../common/domain.constants';

export interface TrackingContext {
  businessId?: string | null;
  highStreetId?: string | null;
  rotatorId?: string | null;
  rotatorItemId?: string | null;
  promotionalItemId?: string | null;
  offerId?: string | null;
  campaignId?: string | null;
  groupId?: string | null;
  brandId?: string | null;
  qrCodeId?: string | null;
  dynamicLinkId?: string | null;
}

export interface RecordTrackingInput extends TrackingContext {
  eventType: TrackingEventType;
  eventKey?: string | null;
  occurredAt?: Date;
  sessionId?: string | null;
  customerId?: string | null;
  destinationUrl?: string | null;
  device?: string | null;
  userAgentHash?: string | null;
  ipHash?: string | null;
  consentState?: string;
  consentVersion?: string | null;
  metadata?: Record<string, unknown> | null;
  legacyActivityId?: string | null;

  /**
   * Optional Activity compatibility override. The rotator passes its existing
   * legacy type so Phase 2/3 reports keep their exact semantics during the
   * transition.
   */
  activityType?: string | null;
  activityDescription?: string;
  interestScore?: string;
  visitorId?: string;
}

export interface ItemTrackingContext extends TrackingContext {
  itemId: string;
}

export interface CreateLeadInput {
  name?: string;
  email?: string;
  phone?: string;
  consentState: string;
  consentVersion?: string;
  source?: 'CLAIM' | 'QUICK_CLAIM' | 'MANUAL';
  customerId?: string | null;
  sessionId?: string;
  attributionToken?: string;
  rotatorItemId?: string;
  offerId?: string;
  businessId?: string;
  campaignId?: string;
  qrCodeId?: string;
  device?: string;
  metadata?: Record<string, unknown>;
}
