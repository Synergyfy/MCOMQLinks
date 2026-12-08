-- Phase 4 — Managed QR codes, destination versions and analytics
-- Additive and idempotent. Run after `phase3-migration.sql`.
--
-- Canonical tracking lives in TrackingEvent. Activity remains a compatibility
-- projection for Phase 2/3 dashboards. QR destinations are versioned through
-- DynamicLink; QRCode.currentDynamicLinkId points at the active version.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Activity compatibility columns
-- ---------------------------------------------------------------------------
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "qrCodeId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "dynamicLinkId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "destinationUrl" TEXT;

CREATE INDEX IF NOT EXISTS "Activity_qrCodeId_type_createdAt_idx"
  ON "Activity"("qrCodeId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_dynamicLinkId_createdAt_idx"
  ON "Activity"("dynamicLinkId", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_sessionId_createdAt_idx"
  ON "Activity"("sessionId", "createdAt");

-- ---------------------------------------------------------------------------
-- 2. QR codes and dynamic destination versions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "QRCode" (
  "id"                   TEXT NOT NULL,
  "publicCode"           TEXT NOT NULL,
  "sourceKey"            TEXT,
  "label"                TEXT NOT NULL,
  "destinationType"      TEXT NOT NULL,
  "highStreetId"         TEXT,
  "groupId"              TEXT,
  "campaignId"           TEXT,
  "brandId"              TEXT,
  "promotionalItemId"    TEXT,
  "assignedBusinessId"   TEXT,
  "status"               TEXT NOT NULL DEFAULT 'draft',
  "currentDynamicLinkId" TEXT,
  "scanCount"            INTEGER NOT NULL DEFAULT 0,
  "lastScanAt"           TIMESTAMP(3),
  "createdById"          TEXT,
  "activatedById"        TEXT,
  "activatedAt"          TIMESTAMP(3),
  "pausedAt"             TIMESTAMP(3),
  "pauseReason"          TEXT,
  "retiredAt"            TIMESTAMP(3),
  "metadata"             TEXT,
  "createdAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"            TIMESTAMP(3) NOT NULL,
  CONSTRAINT "QRCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QRCode_publicCode_key"
  ON "QRCode"("publicCode");
CREATE UNIQUE INDEX IF NOT EXISTS "QRCode_sourceKey_key"
  ON "QRCode"("sourceKey");
CREATE UNIQUE INDEX IF NOT EXISTS "QRCode_currentDynamicLinkId_key"
  ON "QRCode"("currentDynamicLinkId");
CREATE INDEX IF NOT EXISTS "QRCode_status_idx" ON "QRCode"("status");
CREATE INDEX IF NOT EXISTS "QRCode_destinationType_status_idx"
  ON "QRCode"("destinationType", "status");
CREATE INDEX IF NOT EXISTS "QRCode_highStreetId_status_idx"
  ON "QRCode"("highStreetId", "status");
CREATE INDEX IF NOT EXISTS "QRCode_groupId_status_idx"
  ON "QRCode"("groupId", "status");
CREATE INDEX IF NOT EXISTS "QRCode_campaignId_status_idx"
  ON "QRCode"("campaignId", "status");
CREATE INDEX IF NOT EXISTS "QRCode_brandId_status_idx"
  ON "QRCode"("brandId", "status");
CREATE INDEX IF NOT EXISTS "QRCode_promotionalItemId_idx"
  ON "QRCode"("promotionalItemId");
CREATE INDEX IF NOT EXISTS "QRCode_assignedBusinessId_status_idx"
  ON "QRCode"("assignedBusinessId", "status");

CREATE TABLE IF NOT EXISTS "DynamicLink" (
  "id"              TEXT NOT NULL,
  "qrCodeId"        TEXT,
  "version"         INTEGER NOT NULL DEFAULT 1,
  "targetType"      TEXT NOT NULL,
  "targetId"        TEXT NOT NULL,
  "destinationPath" TEXT NOT NULL,
  "status"          TEXT NOT NULL DEFAULT 'active',
  "fallbackPath"    TEXT,
  "reason"          TEXT,
  "createdById"     TEXT,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DynamicLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DynamicLink_qrCodeId_version_key"
  ON "DynamicLink"("qrCodeId", "version");
CREATE INDEX IF NOT EXISTS "DynamicLink_qrCodeId_status_idx"
  ON "DynamicLink"("qrCodeId", "status");

-- The two QRCode <-> DynamicLink foreign keys are added after both tables
-- exist. Guarded so the script can be re-run safely.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DynamicLink_qrCodeId_fkey'
  ) THEN
    ALTER TABLE "DynamicLink"
      ADD CONSTRAINT "DynamicLink_qrCodeId_fkey"
      FOREIGN KEY ("qrCodeId") REFERENCES "QRCode"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'QRCode_currentDynamicLinkId_fkey'
  ) THEN
    ALTER TABLE "QRCode"
      ADD CONSTRAINT "QRCode_currentDynamicLinkId_fkey"
      FOREIGN KEY ("currentDynamicLinkId") REFERENCES "DynamicLink"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Tracking events, leads and conversions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TrackingEvent" (
  "id"                TEXT NOT NULL,
  "eventKey"          TEXT,
  "eventType"         TEXT NOT NULL,
  "occurredAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sessionId"         TEXT,
  "customerId"        TEXT,
  "businessId"        TEXT,
  "highStreetId"      TEXT,
  "rotatorId"         TEXT,
  "rotatorItemId"     TEXT,
  "promotionalItemId" TEXT,
  "offerId"           TEXT,
  "campaignId"        TEXT,
  "groupId"           TEXT,
  "brandId"           TEXT,
  "qrCodeId"          TEXT,
  "dynamicLinkId"     TEXT,
  "destinationUrl"    TEXT,
  "device"            TEXT,
  "userAgentHash"     TEXT,
  "ipHash"            TEXT,
  "consentState"      TEXT NOT NULL DEFAULT 'unknown',
  "consentVersion"    TEXT,
  "metadata"          TEXT,
  "legacyActivityId"  TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrackingEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TrackingEvent_eventKey_key"
  ON "TrackingEvent"("eventKey");
CREATE UNIQUE INDEX IF NOT EXISTS "TrackingEvent_legacyActivityId_key"
  ON "TrackingEvent"("legacyActivityId");
CREATE INDEX IF NOT EXISTS "TrackingEvent_eventType_occurredAt_idx"
  ON "TrackingEvent"("eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_businessId_eventType_occurredAt_idx"
  ON "TrackingEvent"("businessId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_highStreetId_eventType_occurredAt_idx"
  ON "TrackingEvent"("highStreetId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_rotatorId_eventType_occurredAt_idx"
  ON "TrackingEvent"("rotatorId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_campaignId_eventType_occurredAt_idx"
  ON "TrackingEvent"("campaignId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_groupId_eventType_occurredAt_idx"
  ON "TrackingEvent"("groupId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_brandId_eventType_occurredAt_idx"
  ON "TrackingEvent"("brandId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_qrCodeId_eventType_occurredAt_idx"
  ON "TrackingEvent"("qrCodeId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_promotionalItemId_eventType_occurredAt_idx"
  ON "TrackingEvent"("promotionalItemId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_rotatorItemId_eventType_occurredAt_idx"
  ON "TrackingEvent"("rotatorItemId", "eventType", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_sessionId_occurredAt_idx"
  ON "TrackingEvent"("sessionId", "occurredAt");
CREATE INDEX IF NOT EXISTS "TrackingEvent_occurredAt_idx"
  ON "TrackingEvent"("occurredAt");

CREATE TABLE IF NOT EXISTS "Lead" (
  "id"                TEXT NOT NULL,
  "businessId"        TEXT,
  "promotionalItemId" TEXT,
  "offerId"           TEXT,
  "campaignId"        TEXT,
  "qrCodeId"          TEXT,
  "trackingEventId"   TEXT,
  "name"              TEXT,
  "email"             TEXT,
  "phone"             TEXT,
  "consentState"      TEXT NOT NULL DEFAULT 'granted',
  "consentVersion"    TEXT,
  "status"            TEXT NOT NULL DEFAULT 'new',
  "source"            TEXT NOT NULL DEFAULT 'CLAIM',
  "metadata"          TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Lead_trackingEventId_key"
  ON "Lead"("trackingEventId");
CREATE INDEX IF NOT EXISTS "Lead_businessId_createdAt_idx"
  ON "Lead"("businessId", "createdAt");
CREATE INDEX IF NOT EXISTS "Lead_campaignId_createdAt_idx"
  ON "Lead"("campaignId", "createdAt");
CREATE INDEX IF NOT EXISTS "Lead_qrCodeId_createdAt_idx"
  ON "Lead"("qrCodeId", "createdAt");
CREATE INDEX IF NOT EXISTS "Lead_status_createdAt_idx"
  ON "Lead"("status", "createdAt");

CREATE TABLE IF NOT EXISTS "Conversion" (
  "id"                TEXT NOT NULL,
  "businessId"        TEXT,
  "campaignId"        TEXT,
  "promotionalItemId" TEXT,
  "offerId"           TEXT,
  "leadId"            TEXT,
  "qrCodeId"          TEXT,
  "trackingEventId"   TEXT,
  "status"            TEXT NOT NULL DEFAULT 'confirmed',
  "valueCents"        INTEGER,
  "currency"          TEXT NOT NULL DEFAULT 'GBP',
  "source"            TEXT NOT NULL DEFAULT 'MANUAL',
  "externalReference" TEXT,
  "occurredAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Conversion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Conversion_trackingEventId_key"
  ON "Conversion"("trackingEventId");
CREATE UNIQUE INDEX IF NOT EXISTS "Conversion_source_externalReference_key"
  ON "Conversion"("source", "externalReference");
CREATE INDEX IF NOT EXISTS "Conversion_businessId_occurredAt_idx"
  ON "Conversion"("businessId", "occurredAt");
CREATE INDEX IF NOT EXISTS "Conversion_campaignId_occurredAt_idx"
  ON "Conversion"("campaignId", "occurredAt");
CREATE INDEX IF NOT EXISTS "Conversion_status_occurredAt_idx"
  ON "Conversion"("status", "occurredAt");

-- ---------------------------------------------------------------------------
-- 4. Value constraints (guarded so the script is re-runnable)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'QRCode_status_check'
  ) THEN
    ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_status_check"
      CHECK ("status" IN ('draft', 'active', 'paused', 'retired'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'QRCode_destinationType_check'
  ) THEN
    ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_destinationType_check"
      CHECK ("destinationType" IN (
        'HIGH_STREET', 'GROUP', 'BUSINESS_CAMPAIGN', 'BRAND_CAMPAIGN', 'OFFER'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'QRCode_target_check'
  ) THEN
    ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_target_check"
      CHECK (
        (
          "destinationType" = 'HIGH_STREET'
          AND "highStreetId" IS NOT NULL
          AND "groupId" IS NULL
          AND "campaignId" IS NULL
          AND "brandId" IS NULL
          AND "promotionalItemId" IS NULL
        ) OR (
          "destinationType" = 'GROUP'
          AND "highStreetId" IS NULL
          AND "groupId" IS NOT NULL
          AND "campaignId" IS NULL
          AND "brandId" IS NULL
          AND "promotionalItemId" IS NULL
        ) OR (
          "destinationType" = 'BUSINESS_CAMPAIGN'
          AND "highStreetId" IS NULL
          AND "groupId" IS NULL
          AND "campaignId" IS NOT NULL
          AND "brandId" IS NULL
          AND "promotionalItemId" IS NULL
        ) OR (
          "destinationType" = 'BRAND_CAMPAIGN'
          AND "highStreetId" IS NULL
          AND "groupId" IS NULL
          AND "campaignId" IS NULL
          AND "brandId" IS NOT NULL
          AND "promotionalItemId" IS NULL
        ) OR (
          "destinationType" = 'OFFER'
          AND "highStreetId" IS NULL
          AND "groupId" IS NULL
          AND "campaignId" IS NULL
          AND "brandId" IS NULL
          AND "promotionalItemId" IS NOT NULL
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'QRCode_scanCount_check'
  ) THEN
    ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_scanCount_check"
      CHECK ("scanCount" >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DynamicLink_status_check'
  ) THEN
    ALTER TABLE "DynamicLink" ADD CONSTRAINT "DynamicLink_status_check"
      CHECK ("status" IN ('active', 'superseded', 'retired'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DynamicLink_version_check'
  ) THEN
    ALTER TABLE "DynamicLink" ADD CONSTRAINT "DynamicLink_version_check"
      CHECK ("version" >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'TrackingEvent_eventType_check'
  ) THEN
    ALTER TABLE "TrackingEvent" ADD CONSTRAINT "TrackingEvent_eventType_check"
      CHECK ("eventType" IN (
        'QR_SCAN', 'IMPRESSION', 'OFFER_VIEW', 'CLICK', 'LEAD',
        'REDEMPTION', 'CONVERSION', 'CALL_CLICK', 'DIRECTIONS', 'SAVE',
        'ENGAGEMENT'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'TrackingEvent_consentState_check'
  ) THEN
    ALTER TABLE "TrackingEvent" ADD CONSTRAINT "TrackingEvent_consentState_check"
      CHECK ("consentState" IN ('unknown', 'granted', 'denied'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Lead_consentState_check'
  ) THEN
    ALTER TABLE "Lead" ADD CONSTRAINT "Lead_consentState_check"
      CHECK ("consentState" IN ('granted', 'denied'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Lead_status_check'
  ) THEN
    ALTER TABLE "Lead" ADD CONSTRAINT "Lead_status_check"
      CHECK ("status" IN (
        'new', 'contacted', 'qualified', 'converted', 'invalid', 'withdrawn'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Lead_source_check'
  ) THEN
    ALTER TABLE "Lead" ADD CONSTRAINT "Lead_source_check"
      CHECK ("source" IN ('CLAIM', 'QUICK_CLAIM', 'MANUAL'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Conversion_status_check'
  ) THEN
    ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_status_check"
      CHECK ("status" IN ('confirmed', 'reversed'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Conversion_source_check'
  ) THEN
    ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_source_check"
      CHECK ("source" IN ('REDEMPTION', 'MANUAL', 'WEBHOOK'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Conversion_valueCents_check'
  ) THEN
    ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_valueCents_check"
      CHECK ("valueCents" IS NULL OR "valueCents" >= 0);
  END IF;
END $$;

COMMIT;
