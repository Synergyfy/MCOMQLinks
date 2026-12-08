-- Phase 5 — Customer accounts, saved content, coupons and support
-- Additive and idempotent. Run after `phase4-migration.sql`.
--
-- Customer identity is optional. Public browsing and anonymous tracking remain
-- unchanged. CouponRedemption stores scalar IDs on purpose so redemption
-- history survives content deletion, matching the Phase 4 tracking rule.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Customer profile and consent
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "CustomerProfile" (
  "id"             TEXT NOT NULL,
  "userId"         TEXT NOT NULL,
  "chsCustomerId"  TEXT,
  "displayName"    TEXT,
  "avatarUrl"      TEXT,
  "status"         TEXT NOT NULL DEFAULT 'active',
  "analyticsOptIn" BOOLEAN NOT NULL DEFAULT false,
  "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
  "accountOptIn"   BOOLEAN NOT NULL DEFAULT true,
  "lastLoginAt"    TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerProfile_userId_key"
  ON "CustomerProfile"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerProfile_chsCustomerId_key"
  ON "CustomerProfile"("chsCustomerId");
CREATE INDEX IF NOT EXISTS "CustomerProfile_status_idx"
  ON "CustomerProfile"("status");

CREATE TABLE IF NOT EXISTS "CustomerConsent" (
  "id"         TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "purpose"    TEXT NOT NULL,
  "state"      TEXT NOT NULL,
  "version"    TEXT NOT NULL,
  "source"     TEXT NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerConsent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CustomerConsent_customerId_purpose_createdAt_idx"
  ON "CustomerConsent"("customerId", "purpose", "createdAt");

-- ---------------------------------------------------------------------------
-- 2. Saved offers and follows
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "SavedOffer" (
  "id"                TEXT NOT NULL,
  "customerId"        TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedOffer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SavedOffer_customerId_promotionalItemId_key"
  ON "SavedOffer"("customerId", "promotionalItemId");
CREATE INDEX IF NOT EXISTS "SavedOffer_customerId_createdAt_idx"
  ON "SavedOffer"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "SavedOffer_promotionalItemId_idx"
  ON "SavedOffer"("promotionalItemId");

CREATE TABLE IF NOT EXISTS "CustomerBusinessFollow" (
  "id"         TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerBusinessFollow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerBusinessFollow_customerId_businessId_key"
  ON "CustomerBusinessFollow"("customerId", "businessId");
CREATE INDEX IF NOT EXISTS "CustomerBusinessFollow_customerId_createdAt_idx"
  ON "CustomerBusinessFollow"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "CustomerBusinessFollow_businessId_idx"
  ON "CustomerBusinessFollow"("businessId");

CREATE TABLE IF NOT EXISTS "CustomerGroupFollow" (
  "id"         TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "groupId"    TEXT NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerGroupFollow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomerGroupFollow_customerId_groupId_key"
  ON "CustomerGroupFollow"("customerId", "groupId");
CREATE INDEX IF NOT EXISTS "CustomerGroupFollow_customerId_createdAt_idx"
  ON "CustomerGroupFollow"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "CustomerGroupFollow_groupId_idx"
  ON "CustomerGroupFollow"("groupId");

-- ---------------------------------------------------------------------------
-- 3. Coupon redemptions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "CouponRedemption" (
  "id"                TEXT NOT NULL,
  "customerId"        TEXT,
  "businessId"        TEXT,
  "campaignId"        TEXT,
  "groupId"           TEXT,
  "couponId"          TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "code"              TEXT NOT NULL,
  "status"            TEXT NOT NULL DEFAULT 'recorded',
  "source"            TEXT NOT NULL DEFAULT 'CUSTOMER',
  "idempotencyKey"    TEXT,
  "trackingEventId"   TEXT,
  "redeemedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt"          TIMESTAMP(3),
  "voidedById"        TEXT,
  "metadata"          TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CouponRedemption" ADD COLUMN IF NOT EXISTS "businessId" TEXT;
ALTER TABLE "CouponRedemption" ADD COLUMN IF NOT EXISTS "campaignId" TEXT;
ALTER TABLE "CouponRedemption" ADD COLUMN IF NOT EXISTS "groupId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "CouponRedemption_trackingEventId_key"
  ON "CouponRedemption"("trackingEventId");
CREATE UNIQUE INDEX IF NOT EXISTS "CouponRedemption_customerId_idempotencyKey_key"
  ON "CouponRedemption"("customerId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "CouponRedemption_customerId_redeemedAt_idx"
  ON "CouponRedemption"("customerId", "redeemedAt");
CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_customerId_idx"
  ON "CouponRedemption"("couponId", "customerId");
CREATE INDEX IF NOT EXISTS "CouponRedemption_promotionalItemId_redeemedAt_idx"
  ON "CouponRedemption"("promotionalItemId", "redeemedAt");
CREATE INDEX IF NOT EXISTS "CouponRedemption_businessId_redeemedAt_idx"
  ON "CouponRedemption"("businessId", "redeemedAt");
CREATE INDEX IF NOT EXISTS "CouponRedemption_campaignId_redeemedAt_idx"
  ON "CouponRedemption"("campaignId", "redeemedAt");
CREATE INDEX IF NOT EXISTS "CouponRedemption_status_redeemedAt_idx"
  ON "CouponRedemption"("status", "redeemedAt");

-- ---------------------------------------------------------------------------
-- 4. Support threads
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "SupportThread" (
  "id"            TEXT NOT NULL,
  "businessId"    TEXT NOT NULL,
  "subject"       TEXT NOT NULL,
  "status"        TEXT NOT NULL DEFAULT 'open',
  "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdById"   TEXT,
  "resolvedAt"    TIMESTAMP(3),
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupportThread_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SupportThread_businessId_status_idx"
  ON "SupportThread"("businessId", "status");
CREATE INDEX IF NOT EXISTS "SupportThread_status_lastMessageAt_idx"
  ON "SupportThread"("status", "lastMessageAt");

ALTER TABLE "SupportMessage" ADD COLUMN IF NOT EXISTS "threadId" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN IF NOT EXISTS "authorRole" TEXT;
ALTER TABLE "SupportMessage" ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "SupportMessage_threadId_createdAt_idx"
  ON "SupportMessage"("threadId", "createdAt");
CREATE INDEX IF NOT EXISTS "SupportMessage_userId_createdAt_idx"
  ON "SupportMessage"("userId", "createdAt");

-- ---------------------------------------------------------------------------
-- 5. Existing model columns
-- ---------------------------------------------------------------------------
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "customerId" TEXT;
CREATE INDEX IF NOT EXISTS "Lead_customerId_createdAt_idx"
  ON "Lead"("customerId", "createdAt");

ALTER TABLE "Conversion" ADD COLUMN IF NOT EXISTS "customerId" TEXT;
CREATE INDEX IF NOT EXISTS "Conversion_customerId_occurredAt_idx"
  ON "Conversion"("customerId", "occurredAt");

ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Notification_dedupeKey_key"
  ON "Notification"("dedupeKey");
CREATE INDEX IF NOT EXISTS "Notification_type_createdAt_idx"
  ON "Notification"("type", "createdAt");

CREATE INDEX IF NOT EXISTS "TrackingEvent_customerId_occurredAt_idx"
  ON "TrackingEvent"("customerId", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_customerId_eventType_occurredAt_idx"
  ON "TrackingEvent"("customerId", "eventType", "occurredAt");

-- ---------------------------------------------------------------------------
-- 6. Foreign keys (guarded so the script can be re-run)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerProfile_userId_fkey'
  ) THEN
    ALTER TABLE "CustomerProfile"
      ADD CONSTRAINT "CustomerProfile_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerConsent_customerId_fkey'
  ) THEN
    ALTER TABLE "CustomerConsent"
      ADD CONSTRAINT "CustomerConsent_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SavedOffer_customerId_fkey'
  ) THEN
    ALTER TABLE "SavedOffer"
      ADD CONSTRAINT "SavedOffer_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SavedOffer_promotionalItemId_fkey'
  ) THEN
    ALTER TABLE "SavedOffer"
      ADD CONSTRAINT "SavedOffer_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerBusinessFollow_customerId_fkey'
  ) THEN
    ALTER TABLE "CustomerBusinessFollow"
      ADD CONSTRAINT "CustomerBusinessFollow_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerBusinessFollow_businessId_fkey'
  ) THEN
    ALTER TABLE "CustomerBusinessFollow"
      ADD CONSTRAINT "CustomerBusinessFollow_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerGroupFollow_customerId_fkey'
  ) THEN
    ALTER TABLE "CustomerGroupFollow"
      ADD CONSTRAINT "CustomerGroupFollow_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerGroupFollow_groupId_fkey'
  ) THEN
    ALTER TABLE "CustomerGroupFollow"
      ADD CONSTRAINT "CustomerGroupFollow_groupId_fkey"
      FOREIGN KEY ("groupId") REFERENCES "Group"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupportThread_businessId_fkey'
  ) THEN
    ALTER TABLE "SupportThread"
      ADD CONSTRAINT "SupportThread_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupportMessage_threadId_fkey'
  ) THEN
    ALTER TABLE "SupportMessage"
      ADD CONSTRAINT "SupportMessage_threadId_fkey"
      FOREIGN KEY ("threadId") REFERENCES "SupportThread"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 7. Domain checks
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerProfile_status_check'
  ) THEN
    ALTER TABLE "CustomerProfile"
      ADD CONSTRAINT "CustomerProfile_status_check"
      CHECK ("status" IN ('active', 'suspended', 'deleted'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerConsent_purpose_check'
  ) THEN
    ALTER TABLE "CustomerConsent"
      ADD CONSTRAINT "CustomerConsent_purpose_check"
      CHECK ("purpose" IN ('analytics', 'marketing', 'account'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CustomerConsent_state_check'
  ) THEN
    ALTER TABLE "CustomerConsent"
      ADD CONSTRAINT "CustomerConsent_state_check"
      CHECK ("state" IN ('granted', 'denied', 'withdrawn'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_status_check'
  ) THEN
    ALTER TABLE "CouponRedemption"
      ADD CONSTRAINT "CouponRedemption_status_check"
      CHECK ("status" IN ('recorded', 'voided'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_source_check'
  ) THEN
    ALTER TABLE "CouponRedemption"
      ADD CONSTRAINT "CouponRedemption_source_check"
      CHECK ("source" IN ('CUSTOMER', 'PUBLIC', 'ADMIN'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupportThread_status_check'
  ) THEN
    ALTER TABLE "SupportThread"
      ADD CONSTRAINT "SupportThread_status_check"
      CHECK ("status" IN ('open', 'waiting_business', 'waiting_support', 'resolved'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SupportMessage_authorRole_check'
  ) THEN
    ALTER TABLE "SupportMessage"
      ADD CONSTRAINT "SupportMessage_authorRole_check"
      CHECK ("authorRole" IS NULL OR "authorRole" IN ('business', 'support'));
  END IF;
END $$;

COMMIT;
