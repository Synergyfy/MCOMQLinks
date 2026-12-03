/**
 * Canonical domain constants (Phase 0).
 *
 * These strings are stored in the database today, so they must remain
 * backward compatible. New code should import the constants instead of
 * repeating string literals.
 */

/**
 * MCOM Links is business-only. Agents, Account Managers, consultants and
 * affiliates live in the 247GBS Affiliates platform and must never hold a
 * local role here. CUSTOMER is reserved for the later customer dashboard.
 */
export const USER_ROLES = {
  ADMIN: 'ADMIN',
  BUSINESS: 'BUSINESS',
  CUSTOMER: 'CUSTOMER',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export function normalizeRole(role?: string | null): UserRole {
  const value = (role || USER_ROLES.BUSINESS).toUpperCase();
  return value as UserRole;
}

export const OFFER_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
} as const;

export type OfferStatus = (typeof OFFER_STATUS)[keyof typeof OFFER_STATUS];

export const OFFER_STATUSES: readonly OfferStatus[] = Object.values(
  OFFER_STATUS,
);

/**
 * Statuses a business owner may set directly. Approval, rejection and expiry
 * are governance actions and must go through the admin workflow.
 */
export const BUSINESS_OFFER_STATUSES: readonly OfferStatus[] = [
  OFFER_STATUS.DRAFT,
  OFFER_STATUS.SUBMITTED,
];

export const ROTATION_STRATEGIES = {
  SEQUENTIAL: 'sequential',
  RANDOM: 'random',
  SCARCITY: 'scarcity',
  SPLIT: 'split',
} as const;

export type RotationStrategy =
  (typeof ROTATION_STRATEGIES)[keyof typeof ROTATION_STRATEGIES];

export const ROTATION_STRATEGY_LIST: readonly RotationStrategy[] = Object.values(
  ROTATION_STRATEGIES,
);

export const SUBSCRIPTION_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING: 'pending',
} as const;

export type SubscriptionStatus =
  (typeof SUBSCRIPTION_STATUS)[keyof typeof SUBSCRIPTION_STATUS];

export function isBusinessOfferStatus(status: string): boolean {
  return BUSINESS_OFFER_STATUSES.includes(status as OfferStatus);
}

export function isRotationStrategy(value: string): boolean {
  return ROTATION_STRATEGY_LIST.includes(value as RotationStrategy);
}

// ---------------------------------------------------------------------------
// Phase 1: content, campaign, task and assignment lifecycle
// ---------------------------------------------------------------------------

export const CONTENT_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  CHANGES_REQUIRED: 'changes_required',
  APPROVED: 'approved',
  SCHEDULED: 'scheduled',
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
} as const;

export type ContentStatus =
  (typeof CONTENT_STATUS)[keyof typeof CONTENT_STATUS];

export const CONTENT_STATUSES: readonly ContentStatus[] =
  Object.values(CONTENT_STATUS);

// ---------------------------------------------------------------------------
// Phase 2: High Street and rotator lifecycle
// ---------------------------------------------------------------------------

export const HIGH_STREET_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
} as const;

export type HighStreetStatus =
  (typeof HIGH_STREET_STATUS)[keyof typeof HIGH_STREET_STATUS];

export const ROTATOR_TYPE = {
  HIGH_STREET: 'HIGH_STREET',
  GROUP: 'GROUP',
  BUSINESS_CAMPAIGN: 'BUSINESS_CAMPAIGN',
  BRAND: 'BRAND',
  SPECIAL: 'SPECIAL',
} as const;

export type RotatorType = (typeof ROTATOR_TYPE)[keyof typeof ROTATOR_TYPE];

export const ROTATOR_STATUS = {
  DRAFT: 'draft',
  CONFIGURED: 'configured',
  SCHEDULED: 'scheduled',
  ACTIVE: 'active',
  PAUSED: 'paused',
  CLOSED: 'closed',
} as const;

export type RotatorStatus =
  (typeof ROTATOR_STATUS)[keyof typeof ROTATOR_STATUS];

export const ROTATOR_STATUSES: readonly RotatorStatus[] =
  Object.values(ROTATOR_STATUS);

export const ROTATOR_ITEM_STATUS = {
  ELIGIBLE: 'eligible',
  INCLUDED: 'included',
  PAUSED: 'paused',
  REMOVED: 'removed',
} as const;

export type RotatorItemStatus =
  (typeof ROTATOR_ITEM_STATUS)[keyof typeof ROTATOR_ITEM_STATUS];

/** Statuses that make a rotator public, subject to its scheduling window. */
export const PUBLIC_ROTATOR_STATUSES: readonly RotatorStatus[] = [
  ROTATOR_STATUS.ACTIVE,
  ROTATOR_STATUS.SCHEDULED,
];

/**
 * Content statuses that can appear in a rotator. `approved` is the Phase 1
 * projection status; `scheduled`/`active` are the Phase 1 completion states.
 */
export const ROTATOR_ELIGIBLE_CONTENT_STATUSES: readonly ContentStatus[] = [
  CONTENT_STATUS.APPROVED,
  CONTENT_STATUS.SCHEDULED,
  CONTENT_STATUS.ACTIVE,
];

export function isRotatorItemIncluded(status: string): boolean {
  return status === ROTATOR_ITEM_STATUS.INCLUDED;
}

export function isRotatorEligibleContent(status: string): boolean {
  return ROTATOR_ELIGIBLE_CONTENT_STATUSES.includes(status as ContentStatus);
}

/** Statuses a business may set directly on their own content. */
export const BUSINESS_CONTENT_STATUSES: readonly ContentStatus[] = [
  CONTENT_STATUS.DRAFT,
  CONTENT_STATUS.SUBMITTED,
];

/** Statuses an Admin reviewer may decide. */
export const REVIEW_DECISION_STATUSES: readonly ContentStatus[] = [
  CONTENT_STATUS.APPROVED,
  CONTENT_STATUS.REJECTED,
  CONTENT_STATUS.CHANGES_REQUIRED,
];

/** Explicit lifecycle graph. Any transition not listed here is rejected. */
export const CONTENT_TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  [CONTENT_STATUS.DRAFT]: [
    CONTENT_STATUS.SUBMITTED,
    CONTENT_STATUS.DRAFT,
  ],
  [CONTENT_STATUS.SUBMITTED]: [
    CONTENT_STATUS.UNDER_REVIEW,
    CONTENT_STATUS.CHANGES_REQUIRED,
    CONTENT_STATUS.APPROVED,
    CONTENT_STATUS.REJECTED,
    CONTENT_STATUS.DRAFT,
  ],
  [CONTENT_STATUS.UNDER_REVIEW]: [
    CONTENT_STATUS.CHANGES_REQUIRED,
    CONTENT_STATUS.APPROVED,
    CONTENT_STATUS.REJECTED,
  ],
  [CONTENT_STATUS.CHANGES_REQUIRED]: [
    CONTENT_STATUS.SUBMITTED,
    CONTENT_STATUS.DRAFT,
  ],
  [CONTENT_STATUS.APPROVED]: [
    CONTENT_STATUS.DRAFT,
    CONTENT_STATUS.SCHEDULED,
    CONTENT_STATUS.ACTIVE,
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.CHANGES_REQUIRED,
    CONTENT_STATUS.COMPLETED,
    CONTENT_STATUS.EXPIRED,
  ],
  [CONTENT_STATUS.SCHEDULED]: [
    CONTENT_STATUS.DRAFT,
    CONTENT_STATUS.ACTIVE,
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.COMPLETED,
  ],
  [CONTENT_STATUS.ACTIVE]: [
    CONTENT_STATUS.DRAFT,
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.COMPLETED,
    CONTENT_STATUS.EXPIRED,
  ],
  [CONTENT_STATUS.PAUSED]: [
    CONTENT_STATUS.DRAFT,
    CONTENT_STATUS.ACTIVE,
    CONTENT_STATUS.COMPLETED,
    CONTENT_STATUS.EXPIRED,
  ],
  [CONTENT_STATUS.COMPLETED]: [],
  [CONTENT_STATUS.REJECTED]: [CONTENT_STATUS.DRAFT],
  [CONTENT_STATUS.EXPIRED]: [CONTENT_STATUS.DRAFT],
};

export function canTransitionContent(
  from: string,
  to: string,
): boolean {
  const allowed = CONTENT_TRANSITIONS[from as ContentStatus];
  return Boolean(allowed && allowed.includes(to as ContentStatus));
}

export const ITEM_TYPES = {
  PRODUCT: 'PRODUCT',
  SERVICE: 'SERVICE',
  OFFER: 'OFFER',
  COUPON: 'COUPON',
  ANNOUNCEMENT: 'ANNOUNCEMENT',
} as const;

export type ItemType = (typeof ITEM_TYPES)[keyof typeof ITEM_TYPES];

export const DESTINATION_TYPES = {
  INTERNAL: 'INTERNAL',
  EXTERNAL: 'EXTERNAL',
  PHONE: 'PHONE',
  EMAIL: 'EMAIL',
  BOOKING: 'BOOKING',
} as const;

export type DestinationType =
  (typeof DESTINATION_TYPES)[keyof typeof DESTINATION_TYPES];

export const CAMPAIGN_REQUEST_STATUS = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  CHANGES_REQUIRED: 'changes_required',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;

export type CampaignRequestStatus =
  (typeof CAMPAIGN_REQUEST_STATUS)[keyof typeof CAMPAIGN_REQUEST_STATUS];

export const CAMPAIGN_REQUEST_TRANSITIONS: Record<
  CampaignRequestStatus,
  readonly CampaignRequestStatus[]
> = {
  [CAMPAIGN_REQUEST_STATUS.DRAFT]: [CAMPAIGN_REQUEST_STATUS.SUBMITTED],
  [CAMPAIGN_REQUEST_STATUS.SUBMITTED]: [
    CAMPAIGN_REQUEST_STATUS.UNDER_REVIEW,
    CAMPAIGN_REQUEST_STATUS.APPROVED,
    CAMPAIGN_REQUEST_STATUS.REJECTED,
    CAMPAIGN_REQUEST_STATUS.CHANGES_REQUIRED,
  ],
  [CAMPAIGN_REQUEST_STATUS.UNDER_REVIEW]: [
    CAMPAIGN_REQUEST_STATUS.APPROVED,
    CAMPAIGN_REQUEST_STATUS.REJECTED,
    CAMPAIGN_REQUEST_STATUS.CHANGES_REQUIRED,
  ],
  [CAMPAIGN_REQUEST_STATUS.CHANGES_REQUIRED]: [
    CAMPAIGN_REQUEST_STATUS.SUBMITTED,
    CAMPAIGN_REQUEST_STATUS.CANCELLED,
  ],
  [CAMPAIGN_REQUEST_STATUS.APPROVED]: [CAMPAIGN_REQUEST_STATUS.CANCELLED],
  [CAMPAIGN_REQUEST_STATUS.REJECTED]: [CAMPAIGN_REQUEST_STATUS.DRAFT],
  [CAMPAIGN_REQUEST_STATUS.CANCELLED]: [],
};

export function canTransitionCampaignRequest(
  from: string,
  to: string,
): boolean {
  const allowed =
    CAMPAIGN_REQUEST_TRANSITIONS[from as CampaignRequestStatus];
  return Boolean(allowed && allowed.includes(to as CampaignRequestStatus));
}

// ---------------------------------------------------------------------------
// Phase 3: Groups, campaigns and brands
// ---------------------------------------------------------------------------

export const GROUP_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  ARCHIVED: 'archived',
} as const;

export type GroupStatus = (typeof GROUP_STATUS)[keyof typeof GROUP_STATUS];

export const GROUP_MEMBERSHIP_STATUS = {
  INVITED: 'invited',
  ACTIVE: 'active',
  PAUSED: 'paused',
  REMOVED: 'removed',
} as const;

export type GroupMembershipStatus =
  (typeof GROUP_MEMBERSHIP_STATUS)[keyof typeof GROUP_MEMBERSHIP_STATUS];

export const GROUP_MEMBERSHIP_ROLE = {
  MEMBER: 'member',
  COORDINATOR: 'coordinator',
} as const;

export type GroupMembershipRole =
  (typeof GROUP_MEMBERSHIP_ROLE)[keyof typeof GROUP_MEMBERSHIP_ROLE];

export const BRAND_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  ARCHIVED: 'archived',
} as const;

export type BrandStatus = (typeof BRAND_STATUS)[keyof typeof BRAND_STATUS];

export const CAMPAIGN_TYPE = {
  GROUP: 'GROUP',
  BUSINESS: 'BUSINESS',
  BRAND: 'BRAND',
} as const;

export type CampaignType =
  (typeof CAMPAIGN_TYPE)[keyof typeof CAMPAIGN_TYPE];

export const CAMPAIGN_STATUS = {
  DRAFT: 'draft',
  CONFIGURED: 'configured',
  SCHEDULED: 'scheduled',
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export type CampaignStatus =
  (typeof CAMPAIGN_STATUS)[keyof typeof CAMPAIGN_STATUS];

/** Statuses that make a campaign public, subject to its scheduling window. */
export const PUBLIC_CAMPAIGN_STATUSES: readonly CampaignStatus[] = [
  CAMPAIGN_STATUS.ACTIVE,
  CAMPAIGN_STATUS.SCHEDULED,
];

export const CAMPAIGN_TRANSITIONS: Record<
  CampaignStatus,
  readonly CampaignStatus[]
> = {
  [CAMPAIGN_STATUS.DRAFT]: [
    CAMPAIGN_STATUS.CONFIGURED,
    CAMPAIGN_STATUS.CANCELLED,
  ],
  [CAMPAIGN_STATUS.CONFIGURED]: [
    CAMPAIGN_STATUS.SCHEDULED,
    CAMPAIGN_STATUS.ACTIVE,
    CAMPAIGN_STATUS.DRAFT,
    CAMPAIGN_STATUS.CANCELLED,
  ],
  [CAMPAIGN_STATUS.SCHEDULED]: [
    CAMPAIGN_STATUS.ACTIVE,
    CAMPAIGN_STATUS.PAUSED,
    CAMPAIGN_STATUS.COMPLETED,
    CAMPAIGN_STATUS.CANCELLED,
  ],
  [CAMPAIGN_STATUS.ACTIVE]: [
    CAMPAIGN_STATUS.PAUSED,
    CAMPAIGN_STATUS.COMPLETED,
  ],
  [CAMPAIGN_STATUS.PAUSED]: [
    CAMPAIGN_STATUS.ACTIVE,
    CAMPAIGN_STATUS.COMPLETED,
    CAMPAIGN_STATUS.CANCELLED,
  ],
  [CAMPAIGN_STATUS.COMPLETED]: [],
  [CAMPAIGN_STATUS.CANCELLED]: [],
};

export function canTransitionCampaign(from: string, to: string): boolean {
  const allowed = CAMPAIGN_TRANSITIONS[from as CampaignStatus];
  return Boolean(allowed && allowed.includes(to as CampaignStatus));
}

export const CAMPAIGN_PARTICIPANT_STATUS = {
  NOMINATED: 'nominated',
  APPROVED: 'approved',
  INCLUDED: 'included',
  PAUSED: 'paused',
  REMOVED: 'removed',
  REJECTED: 'rejected',
} as const;

export type CampaignParticipantStatus =
  (typeof CAMPAIGN_PARTICIPANT_STATUS)[keyof typeof CAMPAIGN_PARTICIPANT_STATUS];

export const CAMPAIGN_PARTICIPANT_TRANSITIONS: Record<
  CampaignParticipantStatus,
  readonly CampaignParticipantStatus[]
> = {
  [CAMPAIGN_PARTICIPANT_STATUS.NOMINATED]: [
    CAMPAIGN_PARTICIPANT_STATUS.APPROVED,
    CAMPAIGN_PARTICIPANT_STATUS.REJECTED,
    CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
  ],
  [CAMPAIGN_PARTICIPANT_STATUS.APPROVED]: [
    CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
    CAMPAIGN_PARTICIPANT_STATUS.PAUSED,
    CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
  ],
  [CAMPAIGN_PARTICIPANT_STATUS.INCLUDED]: [
    CAMPAIGN_PARTICIPANT_STATUS.PAUSED,
    CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
  ],
  [CAMPAIGN_PARTICIPANT_STATUS.PAUSED]: [
    CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
    CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
  ],
  [CAMPAIGN_PARTICIPANT_STATUS.REMOVED]: [],
  [CAMPAIGN_PARTICIPANT_STATUS.REJECTED]: [],
};

export function canTransitionCampaignParticipant(
  from: string,
  to: string,
): boolean {
  const allowed =
    CAMPAIGN_PARTICIPANT_TRANSITIONS[from as CampaignParticipantStatus];
  return Boolean(allowed && allowed.includes(to as CampaignParticipantStatus));
}

// ---------------------------------------------------------------------------
// Phase 4: managed QR codes and analytics
// ---------------------------------------------------------------------------

export const QR_DESTINATION_TYPE = {
  HIGH_STREET: 'HIGH_STREET',
  GROUP: 'GROUP',
  BUSINESS_CAMPAIGN: 'BUSINESS_CAMPAIGN',
  BRAND_CAMPAIGN: 'BRAND_CAMPAIGN',
  OFFER: 'OFFER',
} as const;

export type QrDestinationType =
  (typeof QR_DESTINATION_TYPE)[keyof typeof QR_DESTINATION_TYPE];

export const QR_DESTINATION_TYPES: readonly QrDestinationType[] =
  Object.values(QR_DESTINATION_TYPE);

export const QR_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  PAUSED: 'paused',
  RETIRED: 'retired',
} as const;

export type QrStatus = (typeof QR_STATUS)[keyof typeof QR_STATUS];

export const DYNAMIC_LINK_STATUS = {
  ACTIVE: 'active',
  SUPERSEDED: 'superseded',
  RETIRED: 'retired',
} as const;

export const TRACKING_EVENT_TYPE = {
  QR_SCAN: 'QR_SCAN',
  IMPRESSION: 'IMPRESSION',
  OFFER_VIEW: 'OFFER_VIEW',
  CLICK: 'CLICK',
  LEAD: 'LEAD',
  REDEMPTION: 'REDEMPTION',
  CONVERSION: 'CONVERSION',
  CALL_CLICK: 'CALL_CLICK',
  DIRECTIONS: 'DIRECTIONS',
  SAVE: 'SAVE',
  ENGAGEMENT: 'ENGAGEMENT',
} as const;

export type TrackingEventType =
  (typeof TRACKING_EVENT_TYPE)[keyof typeof TRACKING_EVENT_TYPE];

export const TRACKING_EVENT_TYPES: readonly TrackingEventType[] =
  Object.values(TRACKING_EVENT_TYPE);

export const CONSENT_STATE = {
  UNKNOWN: 'unknown',
  GRANTED: 'granted',
  DENIED: 'denied',
} as const;

export type ConsentState =
  (typeof CONSENT_STATE)[keyof typeof CONSENT_STATE];

export const LEAD_STATUS = {
  NEW: 'new',
  CONTACTED: 'contacted',
  QUALIFIED: 'qualified',
  CONVERTED: 'converted',
  INVALID: 'invalid',
  WITHDRAWN: 'withdrawn',
} as const;

export const CONVERSION_STATUS = {
  CONFIRMED: 'confirmed',
  REVERSED: 'reversed',
} as const;

export const CONVERSION_SOURCE = {
  REDEMPTION: 'REDEMPTION',
  MANUAL: 'MANUAL',
  WEBHOOK: 'WEBHOOK',
} as const;

// ---------------------------------------------------------------------------
// Phase 5: customer accounts, consent, coupons and support
// ---------------------------------------------------------------------------

export const CUSTOMER_STATUS = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  DELETED: 'deleted',
} as const;

export const CUSTOMER_STATUSES: readonly string[] = Object.values(
  CUSTOMER_STATUS,
);

export const CONSENT_PURPOSE = {
  ANALYTICS: 'analytics',
  MARKETING: 'marketing',
  ACCOUNT: 'account',
} as const;

export const CONSENT_PURPOSES: readonly string[] = Object.values(CONSENT_PURPOSE);

export const CONSENT_RECORD_STATE = {
  GRANTED: 'granted',
  DENIED: 'denied',
  WITHDRAWN: 'withdrawn',
} as const;

export const CONSENT_RECORD_STATES: readonly string[] = Object.values(
  CONSENT_RECORD_STATE,
);

export const COUPON_REDEMPTION_STATUS = {
  RECORDED: 'recorded',
  VOIDED: 'voided',
} as const;

export const COUPON_REDEMPTION_SOURCE = {
  CUSTOMER: 'CUSTOMER',
  PUBLIC: 'PUBLIC',
  ADMIN: 'ADMIN',
} as const;

export const SUPPORT_THREAD_STATUS = {
  OPEN: 'open',
  WAITING_BUSINESS: 'waiting_business',
  WAITING_SUPPORT: 'waiting_support',
  RESOLVED: 'resolved',
} as const;

export const SUPPORT_THREAD_STATUSES: readonly string[] = Object.values(
  SUPPORT_THREAD_STATUS,
);

export const SUPPORT_AUTHOR_ROLE = {
  BUSINESS: 'business',
  SUPPORT: 'support',
} as const;

export function isCustomerStatus(value: string): boolean {
  return CUSTOMER_STATUSES.includes(value);
}

export function isConsentPurpose(value: string): boolean {
  return CONSENT_PURPOSES.includes(value);
}

export function isSupportThreadStatus(value: string): boolean {
  return SUPPORT_THREAD_STATUSES.includes(value);
}

/** Legacy tracking aliases accepted by the old public routes. */
export const LEGACY_TRACKING_EVENT_TYPE: Record<string, TrackingEventType> = {
  SCAN: TRACKING_EVENT_TYPE.IMPRESSION,
  IMPRESSION: TRACKING_EVENT_TYPE.IMPRESSION,
  CLAIM: TRACKING_EVENT_TYPE.LEAD,
  QUICK_CLAIM: TRACKING_EVENT_TYPE.LEAD,
  VIEW: TRACKING_EVENT_TYPE.OFFER_VIEW,
  CLICK: TRACKING_EVENT_TYPE.CLICK,
  REDIRECT: TRACKING_EVENT_TYPE.CLICK,
  REDEMPTION: TRACKING_EVENT_TYPE.REDEMPTION,
  CALL_CLICK: TRACKING_EVENT_TYPE.CALL_CLICK,
  DIRECTIONS: TRACKING_EVENT_TYPE.DIRECTIONS,
  SAVE: TRACKING_EVENT_TYPE.SAVE,
  ENGAGEMENT: TRACKING_EVENT_TYPE.ENGAGEMENT,
};
