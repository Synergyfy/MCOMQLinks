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
