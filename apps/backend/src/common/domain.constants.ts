/**
 * Canonical domain constants (Phase 0).
 *
 * These strings are stored in the database today, so they must remain
 * backward compatible. New code should import the constants instead of
 * repeating string literals.
 */

export const USER_ROLES = {
  ADMIN: 'ADMIN',
  AGENT: 'AGENT',
  BUSINESS: 'BUSINESS',
  ACCOUNT_MANAGER: 'ACCOUNT_MANAGER',
  CUSTOMER: 'CUSTOMER',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

/**
 * CHS has historically emitted CONSULTANT for users that operate as field
 * agents. Until CHS exposes ACCOUNT_MANAGER as a first-class role, CONSULTANT
 * is normalised to AGENT locally.
 */
export const LEGACY_ROLE_MAP: Record<string, UserRole> = {
  CONSULTANT: USER_ROLES.AGENT,
};

export function normalizeRole(role?: string | null): UserRole {
  const value = (role || USER_ROLES.BUSINESS).toUpperCase();
  return (LEGACY_ROLE_MAP[value] || value) as UserRole;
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

/** Statuses a business/agent may set directly on their own content. */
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
    CONTENT_STATUS.SCHEDULED,
    CONTENT_STATUS.ACTIVE,
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.CHANGES_REQUIRED,
    CONTENT_STATUS.COMPLETED,
    CONTENT_STATUS.EXPIRED,
  ],
  [CONTENT_STATUS.SCHEDULED]: [
    CONTENT_STATUS.ACTIVE,
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.COMPLETED,
  ],
  [CONTENT_STATUS.ACTIVE]: [
    CONTENT_STATUS.PAUSED,
    CONTENT_STATUS.COMPLETED,
    CONTENT_STATUS.EXPIRED,
  ],
  [CONTENT_STATUS.PAUSED]: [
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

export const ASSIGNMENT_ROLES = {
  ACCOUNT_MANAGER: 'ACCOUNT_MANAGER',
  AGENT: 'AGENT',
} as const;

export type AssignmentRole =
  (typeof ASSIGNMENT_ROLES)[keyof typeof ASSIGNMENT_ROLES];

export const ASSIGNMENT_ROLE_LIST: readonly AssignmentRole[] = Object.values(
  ASSIGNMENT_ROLES,
);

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

export const TASK_STATUS = {
  OPEN: 'open',
  ACCEPTED: 'accepted',
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
  CHANGES_REQUIRED: 'changes_requested',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export type TaskStatus = (typeof TASK_STATUS)[keyof typeof TASK_STATUS];

export const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  [TASK_STATUS.OPEN]: [
    TASK_STATUS.ACCEPTED,
    TASK_STATUS.CANCELLED,
  ],
  [TASK_STATUS.ACCEPTED]: [
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.SUBMITTED,
    TASK_STATUS.CANCELLED,
  ],
  [TASK_STATUS.IN_PROGRESS]: [
    TASK_STATUS.SUBMITTED,
    TASK_STATUS.CANCELLED,
  ],
  [TASK_STATUS.SUBMITTED]: [
    TASK_STATUS.CHANGES_REQUIRED,
    TASK_STATUS.COMPLETED,
  ],
  [TASK_STATUS.CHANGES_REQUIRED]: [
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.SUBMITTED,
    TASK_STATUS.CANCELLED,
  ],
  [TASK_STATUS.COMPLETED]: [],
  [TASK_STATUS.CANCELLED]: [],
};

export function canTransitionTask(from: string, to: string): boolean {
  const allowed = TASK_TRANSITIONS[from as TaskStatus];
  return Boolean(allowed && allowed.includes(to as TaskStatus));
}
