-- Phase 3 — Campaigns (Groups, Business Campaigns, Brand Campaigns)
-- Additive and idempotent. Run after `phase2-migration.sql`.
--
-- The High Street rotator remains a separate context. Phase 3 adds group,
-- business-campaign and brand-campaign owners, one delivery rotator per
-- campaign, brand-owned content and campaign attribution on Activity.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. New owner tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Brand" (
  "id"          TEXT NOT NULL,
  "slug"        TEXT NOT NULL,
  "name"        TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "logoUrl"     TEXT,
  "websiteUrl"  TEXT,
  "partnerType" TEXT NOT NULL DEFAULT 'brand',
  "disclosure"  TEXT,
  "status"      TEXT NOT NULL DEFAULT 'draft',
  "createdById" TEXT,
  "archivedAt"  TIMESTAMP(3),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Brand_slug_key" ON "Brand"("slug");
CREATE INDEX IF NOT EXISTS "Brand_status_idx" ON "Brand"("status");

CREATE TABLE IF NOT EXISTS "Group" (
  "id"           TEXT NOT NULL,
  "slug"         TEXT NOT NULL,
  "name"         TEXT NOT NULL,
  "description"  TEXT NOT NULL DEFAULT '',
  "imageUrl"     TEXT,
  "highStreetId" TEXT,
  "status"       TEXT NOT NULL DEFAULT 'draft',
  "createdById"  TEXT,
  "archivedAt"   TIMESTAMP(3),
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Group_slug_key" ON "Group"("slug");
CREATE INDEX IF NOT EXISTS "Group_status_idx" ON "Group"("status");
CREATE INDEX IF NOT EXISTS "Group_highStreetId_idx" ON "Group"("highStreetId");

CREATE TABLE IF NOT EXISTS "GroupMembership" (
  "id"           TEXT NOT NULL,
  "groupId"      TEXT NOT NULL,
  "businessId"   TEXT NOT NULL,
  "role"         TEXT NOT NULL DEFAULT 'member',
  "status"       TEXT NOT NULL DEFAULT 'active',
  "approvedById" TEXT,
  "joinedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "removedAt"    TIMESTAMP(3),
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GroupMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GroupMembership_groupId_businessId_key"
  ON "GroupMembership"("groupId", "businessId");
CREATE INDEX IF NOT EXISTS "GroupMembership_groupId_status_idx"
  ON "GroupMembership"("groupId", "status");
CREATE INDEX IF NOT EXISTS "GroupMembership_businessId_status_idx"
  ON "GroupMembership"("businessId", "status");

-- ---------------------------------------------------------------------------
-- 2. Campaigns and participation
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Campaign" (
  "id"             TEXT NOT NULL,
  "slug"           TEXT NOT NULL,
  "name"           TEXT NOT NULL,
  "campaignType"   TEXT NOT NULL,
  "groupId"        TEXT,
  "businessId"     TEXT,
  "brandId"        TEXT,
  "status"         TEXT NOT NULL DEFAULT 'draft',
  "objective"      TEXT NOT NULL DEFAULT '',
  "audience"       TEXT,
  "desiredOutcome" TEXT,
  "budget"         DOUBLE PRECISION,
  "disclosure"     TEXT,
  "startDate"      TIMESTAMP(3),
  "endDate"        TIMESTAMP(3),
  "createdById"    TEXT,
  "approvedById"   TEXT,
  "approvedAt"     TIMESTAMP(3),
  "activatedById"  TEXT,
  "activatedAt"    TIMESTAMP(3),
  "pausedAt"       TIMESTAMP(3),
  "completedAt"    TIMESTAMP(3),
  "closedAt"       TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Campaign_slug_key" ON "Campaign"("slug");
CREATE INDEX IF NOT EXISTS "Campaign_campaignType_status_idx"
  ON "Campaign"("campaignType", "status");
CREATE INDEX IF NOT EXISTS "Campaign_groupId_status_idx"
  ON "Campaign"("groupId", "status");
CREATE INDEX IF NOT EXISTS "Campaign_businessId_status_idx"
  ON "Campaign"("businessId", "status");
CREATE INDEX IF NOT EXISTS "Campaign_brandId_status_idx"
  ON "Campaign"("brandId", "status");
CREATE INDEX IF NOT EXISTS "Campaign_status_startDate_endDate_idx"
  ON "Campaign"("status", "startDate", "endDate");

CREATE TABLE IF NOT EXISTS "CampaignParticipant" (
  "id"                TEXT NOT NULL,
  "campaignId"        TEXT NOT NULL,
  "businessId"        TEXT,
  "brandId"           TEXT,
  "promotionalItemId" TEXT NOT NULL,
  "status"            TEXT NOT NULL DEFAULT 'nominated',
  "source"            TEXT NOT NULL DEFAULT 'admin',
  "notes"             TEXT,
  "createdById"       TEXT,
  "decidedById"       TEXT,
  "decidedAt"         TIMESTAMP(3),
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"         TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CampaignParticipant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CampaignParticipant_campaignId_promotionalItemId_key"
  ON "CampaignParticipant"("campaignId", "promotionalItemId");
CREATE INDEX IF NOT EXISTS "CampaignParticipant_campaignId_status_idx"
  ON "CampaignParticipant"("campaignId", "status");
CREATE INDEX IF NOT EXISTS "CampaignParticipant_businessId_status_idx"
  ON "CampaignParticipant"("businessId", "status");
CREATE INDEX IF NOT EXISTS "CampaignParticipant_brandId_status_idx"
  ON "CampaignParticipant"("brandId", "status");
CREATE INDEX IF NOT EXISTS "CampaignParticipant_promotionalItemId_idx"
  ON "CampaignParticipant"("promotionalItemId");

CREATE TABLE IF NOT EXISTS "CampaignTarget" (
  "id"           TEXT NOT NULL,
  "campaignId"   TEXT NOT NULL,
  "highStreetId" TEXT,
  "rotatorId"    TEXT,
  "status"       TEXT NOT NULL DEFAULT 'active',
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CampaignTarget_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CampaignTarget_campaignId_highStreetId_key"
  ON "CampaignTarget"("campaignId", "highStreetId");
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignTarget_campaignId_rotatorId_key"
  ON "CampaignTarget"("campaignId", "rotatorId");
CREATE INDEX IF NOT EXISTS "CampaignTarget_campaignId_status_idx"
  ON "CampaignTarget"("campaignId", "status");
CREATE INDEX IF NOT EXISTS "CampaignTarget_highStreetId_idx"
  ON "CampaignTarget"("highStreetId");
CREATE INDEX IF NOT EXISTS "CampaignTarget_rotatorId_idx"
  ON "CampaignTarget"("rotatorId");

CREATE TABLE IF NOT EXISTS "CampaignRequestItem" (
  "id"                TEXT NOT NULL,
  "requestId"         TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "businessId"        TEXT NOT NULL,
  "note"              TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignRequestItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CampaignRequestItem_requestId_promotionalItemId_key"
  ON "CampaignRequestItem"("requestId", "promotionalItemId");
CREATE INDEX IF NOT EXISTS "CampaignRequestItem_requestId_idx"
  ON "CampaignRequestItem"("requestId");
CREATE INDEX IF NOT EXISTS "CampaignRequestItem_businessId_idx"
  ON "CampaignRequestItem"("businessId");

-- ---------------------------------------------------------------------------
-- 3. Existing table changes
-- ---------------------------------------------------------------------------
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "groupId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "campaignId" TEXT;
ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "brandId" TEXT;

ALTER TABLE "CampaignRequest" ADD COLUMN IF NOT EXISTS "desiredOutcome" TEXT;
ALTER TABLE "CampaignRequest" ADD COLUMN IF NOT EXISTS "destinationUrl" TEXT;
ALTER TABLE "CampaignRequest" ADD COLUMN IF NOT EXISTS "contactDetails" TEXT;
ALTER TABLE "CampaignRequest" ADD COLUMN IF NOT EXISTS "campaignId" TEXT;
ALTER TABLE "CampaignRequest" ADD COLUMN IF NOT EXISTS "convertedAt" TIMESTAMP(3);

ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "brandId" TEXT;
ALTER TABLE "PromotionalItem" ALTER COLUMN "businessId" DROP NOT NULL;

ALTER TABLE "Rotator" ADD COLUMN IF NOT EXISTS "groupId" TEXT;
ALTER TABLE "Rotator" ADD COLUMN IF NOT EXISTS "businessId" TEXT;
ALTER TABLE "Rotator" ADD COLUMN IF NOT EXISTS "brandId" TEXT;
ALTER TABLE "Rotator" ADD COLUMN IF NOT EXISTS "campaignId" TEXT;

ALTER TABLE "RotatorItem" ADD COLUMN IF NOT EXISTS "brandId" TEXT;
ALTER TABLE "RotatorItem" ADD COLUMN IF NOT EXISTS "campaignId" TEXT;
ALTER TABLE "RotatorItem" ALTER COLUMN "businessId" DROP NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. Indexes on existing tables
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "Activity_groupId_type_createdAt_idx"
  ON "Activity"("groupId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_campaignId_type_createdAt_idx"
  ON "Activity"("campaignId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_brandId_type_createdAt_idx"
  ON "Activity"("brandId", "type", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "CampaignRequest_campaignId_key"
  ON "CampaignRequest"("campaignId");
CREATE INDEX IF NOT EXISTS "CampaignRequest_campaignId_idx"
  ON "CampaignRequest"("campaignId");

CREATE INDEX IF NOT EXISTS "PromotionalItem_brandId_idx"
  ON "PromotionalItem"("brandId");
CREATE INDEX IF NOT EXISTS "PromotionalItem_brandId_status_idx"
  ON "PromotionalItem"("brandId", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "Rotator_campaignId_key"
  ON "Rotator"("campaignId");
CREATE INDEX IF NOT EXISTS "Rotator_groupId_rotatorType_status_idx"
  ON "Rotator"("groupId", "rotatorType", "status");
CREATE INDEX IF NOT EXISTS "Rotator_businessId_rotatorType_status_idx"
  ON "Rotator"("businessId", "rotatorType", "status");
CREATE INDEX IF NOT EXISTS "Rotator_brandId_rotatorType_status_idx"
  ON "Rotator"("brandId", "rotatorType", "status");
CREATE INDEX IF NOT EXISTS "Rotator_campaignId_status_idx"
  ON "Rotator"("campaignId", "status");

CREATE INDEX IF NOT EXISTS "RotatorItem_brandId_status_idx"
  ON "RotatorItem"("brandId", "status");
CREATE INDEX IF NOT EXISTS "RotatorItem_campaignId_status_idx"
  ON "RotatorItem"("campaignId", "status");

-- ---------------------------------------------------------------------------
-- 5. Foreign keys
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Group_highStreetId_fkey') THEN
    ALTER TABLE "Group" ADD CONSTRAINT "Group_highStreetId_fkey"
      FOREIGN KEY ("highStreetId") REFERENCES "Location"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupMembership_groupId_fkey') THEN
    ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_groupId_fkey"
      FOREIGN KEY ("groupId") REFERENCES "Group"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupMembership_businessId_fkey') THEN
    ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Campaign_groupId_fkey') THEN
    ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_groupId_fkey"
      FOREIGN KEY ("groupId") REFERENCES "Group"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Campaign_businessId_fkey') THEN
    ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Campaign_brandId_fkey') THEN
    ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_brandId_fkey"
      FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignParticipant_campaignId_fkey') THEN
    ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignParticipant_businessId_fkey') THEN
    ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignParticipant_brandId_fkey') THEN
    ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_brandId_fkey"
      FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignParticipant_promotionalItemId_fkey') THEN
    ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignTarget_campaignId_fkey') THEN
    ALTER TABLE "CampaignTarget" ADD CONSTRAINT "CampaignTarget_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignTarget_highStreetId_fkey') THEN
    ALTER TABLE "CampaignTarget" ADD CONSTRAINT "CampaignTarget_highStreetId_fkey"
      FOREIGN KEY ("highStreetId") REFERENCES "Location"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignTarget_rotatorId_fkey') THEN
    ALTER TABLE "CampaignTarget" ADD CONSTRAINT "CampaignTarget_rotatorId_fkey"
      FOREIGN KEY ("rotatorId") REFERENCES "Rotator"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequestItem_requestId_fkey') THEN
    ALTER TABLE "CampaignRequestItem" ADD CONSTRAINT "CampaignRequestItem_requestId_fkey"
      FOREIGN KEY ("requestId") REFERENCES "CampaignRequest"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequestItem_promotionalItemId_fkey') THEN
    ALTER TABLE "CampaignRequestItem" ADD CONSTRAINT "CampaignRequestItem_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequestItem_businessId_fkey') THEN
    ALTER TABLE "CampaignRequestItem" ADD CONSTRAINT "CampaignRequestItem_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequest_campaignId_fkey') THEN
    ALTER TABLE "CampaignRequest" ADD CONSTRAINT "CampaignRequest_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionalItem_brandId_fkey') THEN
    ALTER TABLE "PromotionalItem" ADD CONSTRAINT "PromotionalItem_brandId_fkey"
      FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_groupId_fkey') THEN
    ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_groupId_fkey"
      FOREIGN KEY ("groupId") REFERENCES "Group"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_businessId_fkey') THEN
    ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_brandId_fkey') THEN
    ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_brandId_fkey"
      FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_campaignId_fkey') THEN
    ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_brandId_fkey') THEN
    ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_brandId_fkey"
      FOREIGN KEY ("brandId") REFERENCES "Brand"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_campaignId_fkey') THEN
    ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Ownership and campaign-type invariants
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Campaign_owner_type_check') THEN
    ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_owner_type_check" CHECK (
      ("campaignType" = 'GROUP' AND "groupId" IS NOT NULL AND "businessId" IS NULL AND "brandId" IS NULL)
      OR ("campaignType" = 'BUSINESS' AND "businessId" IS NOT NULL AND "groupId" IS NULL AND "brandId" IS NULL)
      OR ("campaignType" = 'BRAND' AND "brandId" IS NOT NULL AND "groupId" IS NULL AND "businessId" IS NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignParticipant_owner_check') THEN
    ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_owner_check" CHECK (
      ("businessId" IS NOT NULL AND "brandId" IS NULL)
      OR ("businessId" IS NULL AND "brandId" IS NOT NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionalItem_owner_check') THEN
    ALTER TABLE "PromotionalItem" ADD CONSTRAINT "PromotionalItem_owner_check" CHECK (
      ("businessId" IS NOT NULL AND "brandId" IS NULL)
      OR ("businessId" IS NULL AND "brandId" IS NOT NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RotatorItem_owner_check') THEN
    ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_owner_check" CHECK (
      ("businessId" IS NOT NULL AND "brandId" IS NULL)
      OR ("businessId" IS NULL AND "brandId" IS NOT NULL)
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Rotator_context_check') THEN
    ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_context_check" CHECK (
      ("rotatorType" = 'HIGH_STREET' AND "highStreetId" IS NOT NULL AND "groupId" IS NULL AND "businessId" IS NULL AND "brandId" IS NULL AND "campaignId" IS NULL)
      OR ("rotatorType" = 'GROUP' AND "groupId" IS NOT NULL AND "highStreetId" IS NULL AND "businessId" IS NULL AND "brandId" IS NULL)
      OR ("rotatorType" = 'BUSINESS_CAMPAIGN' AND "businessId" IS NOT NULL AND "campaignId" IS NOT NULL AND "highStreetId" IS NULL AND "groupId" IS NULL AND "brandId" IS NULL)
      OR ("rotatorType" = 'BRAND' AND "brandId" IS NOT NULL AND "campaignId" IS NOT NULL AND "highStreetId" IS NULL AND "groupId" IS NULL AND "businessId" IS NULL)
      OR ("rotatorType" = 'SPECIAL')
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 7. Reporting/cleanup indexes for campaign request conversion
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "CampaignRequest_convertedAt_idx"
  ON "CampaignRequest"("convertedAt");

COMMIT;
