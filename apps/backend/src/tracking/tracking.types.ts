import type { TrackingEventType } from '../common/domain.constants';

export interface TrackingContext {
  businessId?: string | null;
  highStreetId?: string | null;
  rotatorId?: string | null;
  rotatorItemId?: string | null;
  campaignId?: string | null;
  groupId?: string | null;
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
}

export interface ItemTrackingContext extends TrackingContext {
  itemId: string;
}
