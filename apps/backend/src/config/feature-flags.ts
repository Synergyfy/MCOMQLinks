/**
 * Phase 0 feature flags.
 *
 * Flags are environment-controlled so a change can be disabled without a code
 * revert. Defaults are the safe production behaviour.
 */
function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return !['false', '0', 'off', 'no'].includes(raw.toLowerCase());
}

export const FEATURES = {
  /** Scope promotional content reads/writes by businessId. */
  businessIdScoping: envBool('FEATURE_BUSINESS_ID_SCOPING', true),

  /** Include QUICK_CLAIM lead capture in the tracking contract. */
  leadCapture: envBool('FEATURE_LEAD_CAPTURE', true),

  /** Send notification emails through the configured email webhook. */
  emailNotifications: envBool('FEATURE_EMAIL_NOTIFICATIONS', false),

  /** Phase 3 public group campaign experiences. */
  groupCampaigns: envBool('FEATURE_GROUP_CAMPAIGNS', true),

  /** Phase 3 public business campaign experiences. */
  businessCampaigns: envBool('FEATURE_BUSINESS_CAMPAIGNS', true),

  /** Phase 3 public brand campaign experiences. */
  brandCampaigns: envBool('FEATURE_BRAND_CAMPAIGNS', true),

  /** Phase 4 managed QR codes and the /q resolver. */
  managedQr: envBool('FEATURE_MANAGED_QR', true),

  /** Phase 4 canonical TrackingEvent writes. */
  trackingEvents: envBool('FEATURE_TRACKING_EVENTS', true),

  /** Phase 4 reporting surfaces. */
  analyticsV2: envBool('FEATURE_ANALYTICS_V2', true),

  /** Phase 4 signed partner conversion webhook. */
  conversionWebhook: envBool('FEATURE_CONVERSION_WEBHOOK', false),

  /** Phase 5 optional customer accounts and CHS consumer SSO. */
  customerAccounts: envBool('FEATURE_CUSTOMER_ACCOUNTS', false),

  /** Phase 5 customer dashboard surfaces. */
  customerDashboard: envBool('FEATURE_CUSTOMER_DASHBOARD', false),

  /** Phase 5 customer notifications. */
  customerNotifications: envBool('FEATURE_CUSTOMER_NOTIFICATIONS', true),

  /** Phase 5 customer data export. */
  customerDataExport: envBool('FEATURE_CUSTOMER_DATA_EXPORT', true),

  /** Phase 5 business <-> 247GBS support desk. */
  supportDesk: envBool('FEATURE_SUPPORT_DESK', true),

  /** Phase 5 operational alerts and reminders. */
  operationalAlerts: envBool('FEATURE_OPERATIONAL_ALERTS', true),

  /** Dev-only customer login. Hard-disabled in production regardless of env. */
  customerDevLogin: envBool('FEATURE_CUSTOMER_DEV_LOGIN', false),
};

export type FeatureName = keyof typeof FEATURES;

export function isFeatureEnabled(feature: FeatureName): boolean {
  return FEATURES[feature];
}
