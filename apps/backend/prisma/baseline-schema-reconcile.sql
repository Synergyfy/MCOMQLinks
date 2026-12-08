-- Baseline reconciliation for a fresh MCOM Links database.
--
-- The four tracked Prisma migrations predate the CMS, promo banner and ad unit
-- features, and the hand-written Phase 1 SQL created `updatedAt` columns with a
-- database default while `schema.prisma` declares `@updatedAt` without one.
--
-- Apply this once after `prisma migrate deploy` and before the hand-written
-- phase migrations on a brand-new database. It is idempotent.

BEGIN;

-- Legacy CMS / promo / ad tables that are present in schema.prisma but were
-- never captured in the tracked migration history.
CREATE TABLE IF NOT EXISTS "CmsSetting" (
  "id"        TEXT NOT NULL DEFAULT 'homepage-settings',
  "content"   TEXT NOT NULL DEFAULT '{}',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CmsSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PromoBanner" (
  "id"              TEXT NOT NULL DEFAULT 'promo-settings',
  "bannerText"      TEXT NOT NULL DEFAULT '🎉 Special Offer: Get 20% off Premium Rotator spots this month!',
  "ctaText"         TEXT NOT NULL DEFAULT 'Upgrade Now',
  "ctaLink"         TEXT NOT NULL DEFAULT '/pricing',
  "backgroundColor" TEXT NOT NULL DEFAULT '#2563eb',
  "textColor"       TEXT NOT NULL DEFAULT '#ffffff',
  "isActive"        BOOLEAN NOT NULL DEFAULT true,
  "startDate"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endDate"         TIMESTAMP(3) NOT NULL DEFAULT '2099-12-31 23:59:59.999 +00:00',
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PromoBanner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdUnit" (
  "id"              TEXT NOT NULL,
  "businessName"    TEXT NOT NULL,
  "headline"        TEXT NOT NULL,
  "description"     TEXT,
  "mediaType"       TEXT NOT NULL DEFAULT 'image',
  "imageUrl"        TEXT NOT NULL,
  "targetUrl"       TEXT NOT NULL,
  "placement"       TEXT NOT NULL DEFAULT 'homepage',
  "status"          TEXT NOT NULL DEFAULT 'pending',
  "rejectionReason" TEXT,
  "budget"          DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "impressions"     INTEGER NOT NULL DEFAULT 0,
  "clicks"          INTEGER NOT NULL DEFAULT 0,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdUnit_pkey" PRIMARY KEY ("id")
);

-- Align the hand-written Phase 1 tables with the Prisma `@updatedAt` contract.
-- Prisma always supplies updatedAt on create/update; the DB default is not
-- declared in schema.prisma and creates avoidable drift.
ALTER TABLE "Approval" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "BusinessProduct" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "BusinessProfile" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "BusinessService" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "CampaignRequest" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "Coupon" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "PromotionalItem" ALTER COLUMN "updatedAt" DROP DEFAULT;
ALTER TABLE "PromotionalOffer" ALTER COLUMN "updatedAt" DROP DEFAULT;

COMMIT;
