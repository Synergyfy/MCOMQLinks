-- Phase 2 — High Street Rotator
-- Additive and idempotent. Run after `phase1-completion.sql`.
--
-- The physical table `Location` is retained and mapped to the Prisma model
-- `HighStreet` via `@@map("Location")`. This keeps the legacy `/r/:id` links,
-- foreign keys and existing data intact while the domain moves to High Street.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. High Street fields (table: Location)
-- ---------------------------------------------------------------------------
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "borough" TEXT;
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "country" TEXT NOT NULL DEFAULT 'United Kingdom';
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "parentId" TEXT;
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);

-- Backfill status from the legacy boolean where it still makes sense.
UPDATE "Location"
SET "status" = CASE WHEN "isActive" THEN 'active' ELSE 'paused' END
WHERE "status" IS NULL OR "status" = '';

CREATE INDEX IF NOT EXISTS "Location_status_idx" ON "Location"("status");
CREATE INDEX IF NOT EXISTS "Location_city_borough_idx" ON "Location"("city", "borough");
CREATE INDEX IF NOT EXISTS "Location_parentId_idx" ON "Location"("parentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Location_parentId_fkey'
  ) THEN
    ALTER TABLE "Location"
      ADD CONSTRAINT "Location_parentId_fkey"
      FOREIGN KEY ("parentId") REFERENCES "Location"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- CampaignRequest already had a scalar highStreetId; make the reference real.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequest_highStreetId_fkey'
  ) THEN
    ALTER TABLE "CampaignRequest"
      ADD CONSTRAINT "CampaignRequest_highStreetId_fkey"
      FOREIGN KEY ("highStreetId") REFERENCES "Location"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Rotator
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Rotator" (
  "id"               TEXT NOT NULL,
  "slug"             TEXT NOT NULL,
  "name"             TEXT NOT NULL,
  "rotatorType"      TEXT NOT NULL DEFAULT 'HIGH_STREET',
  "highStreetId"     TEXT,
  "legacyConfigId"   TEXT,
  "status"           TEXT NOT NULL DEFAULT 'draft',
  "strategy"         TEXT NOT NULL DEFAULT 'sequential',
  "configuration"    TEXT NOT NULL DEFAULT '{}',
  "fallbackBehavior" TEXT NOT NULL DEFAULT 'default',
  "customLink"       TEXT,
  "pointer"          INTEGER NOT NULL DEFAULT 0,
  "lastItemId"       TEXT,
  "startDate"        TIMESTAMP(3),
  "endDate"          TIMESTAMP(3),
  "createdById"      TEXT,
  "activatedById"    TEXT,
  "activatedAt"      TIMESTAMP(3),
  "pausedAt"         TIMESTAMP(3),
  "pauseReason"      TEXT,
  "closedAt"         TIMESTAMP(3),
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Rotator_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Rotator_slug_key" ON "Rotator"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "Rotator_legacyConfigId_key" ON "Rotator"("legacyConfigId");
CREATE INDEX IF NOT EXISTS "Rotator_highStreetId_rotatorType_status_idx" ON "Rotator"("highStreetId", "rotatorType", "status");
CREATE INDEX IF NOT EXISTS "Rotator_highStreetId_status_idx" ON "Rotator"("highStreetId", "status");
CREATE INDEX IF NOT EXISTS "Rotator_status_idx" ON "Rotator"("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_highStreetId_fkey'
  ) THEN
    ALTER TABLE "Rotator"
      ADD CONSTRAINT "Rotator_highStreetId_fkey"
      FOREIGN KEY ("highStreetId") REFERENCES "Location"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. RotatorItem
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "RotatorItem" (
  "id"                TEXT NOT NULL,
  "rotatorId"         TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "businessId"        TEXT NOT NULL,
  "position"          INTEGER NOT NULL DEFAULT 0,
  "weight"            INTEGER NOT NULL DEFAULT 1,
  "priority"          INTEGER NOT NULL DEFAULT 0,
  "status"            TEXT NOT NULL DEFAULT 'included',
  "startDate"         TIMESTAMP(3),
  "endDate"           TIMESTAMP(3),
  "scarcityLimit"     INTEGER,
  "deliveredCount"    INTEGER NOT NULL DEFAULT 0,
  "claimCount"        INTEGER NOT NULL DEFAULT 0,
  "pausedAt"          TIMESTAMP(3),
  "pauseReason"       TEXT,
  "createdById"       TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RotatorItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RotatorItem_rotatorId_promotionalItemId_key"
  ON "RotatorItem"("rotatorId", "promotionalItemId");
CREATE INDEX IF NOT EXISTS "RotatorItem_rotatorId_status_position_idx"
  ON "RotatorItem"("rotatorId", "status", "position");
CREATE INDEX IF NOT EXISTS "RotatorItem_rotatorId_position_idx"
  ON "RotatorItem"("rotatorId", "position");
CREATE INDEX IF NOT EXISTS "RotatorItem_promotionalItemId_idx"
  ON "RotatorItem"("promotionalItemId");
CREATE INDEX IF NOT EXISTS "RotatorItem_businessId_status_idx"
  ON "RotatorItem"("businessId", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_rotatorId_fkey'
  ) THEN
    ALTER TABLE "RotatorItem"
      ADD CONSTRAINT "RotatorItem_rotatorId_fkey"
      FOREIGN KEY ("rotatorId") REFERENCES "Rotator"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_promotionalItemId_fkey'
  ) THEN
    ALTER TABLE "RotatorItem"
      ADD CONSTRAINT "RotatorItem_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_businessId_fkey'
  ) THEN
    ALTER TABLE "RotatorItem"
      ADD CONSTRAINT "RotatorItem_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Rotator context on Activity (append-only bridge to Phase 4 TrackingEvent)
-- ---------------------------------------------------------------------------
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "businessId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "highStreetId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "rotatorId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "rotatorItemId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "promotionalItemId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "sessionId" TEXT;

CREATE INDEX IF NOT EXISTS "Activity_offerId_type_createdAt_idx" ON "Activity"("offerId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_businessId_type_createdAt_idx" ON "Activity"("businessId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_highStreetId_type_createdAt_idx" ON "Activity"("highStreetId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_rotatorId_type_createdAt_idx" ON "Activity"("rotatorId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_rotatorItemId_type_createdAt_idx" ON "Activity"("rotatorItemId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_promotionalItemId_type_createdAt_idx" ON "Activity"("promotionalItemId", "type", "createdAt");

-- ---------------------------------------------------------------------------
-- 5. Extension declarations (installed extensions only)
--    No extension is required for Phase 2; all JSON stays text to match the
--    existing schema and migration style.
-- ---------------------------------------------------------------------------

COMMIT;
