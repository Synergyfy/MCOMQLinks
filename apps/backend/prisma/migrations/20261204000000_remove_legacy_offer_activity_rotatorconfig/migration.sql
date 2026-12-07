-- Remove the first-generation Offer/Activity/RotatorConfig stack.
-- Canonical promotional content is PromotionalItem/RotatorItem and canonical
-- analytics is TrackingEvent.

-- Preserve attribution where a legacy Offer id can be mapped to a promotion.
UPDATE "TrackingEvent" te
SET "promotionalItemId" = pi."id"
FROM "PromotionalItem" pi
WHERE te."promotionalItemId" IS NULL
  AND te."offerId" = pi."legacyOfferId";

UPDATE "Lead" l
SET "promotionalItemId" = pi."id"
FROM "PromotionalItem" pi
WHERE l."promotionalItemId" IS NULL
  AND l."offerId" = pi."legacyOfferId";

UPDATE "Conversion" c
SET "promotionalItemId" = pi."id"
FROM "PromotionalItem" pi
WHERE c."promotionalItemId" IS NULL
  AND c."offerId" = pi."legacyOfferId";

-- Structured offer metadata.
ALTER TABLE "PromotionalOffer"
  ADD COLUMN IF NOT EXISTS "offerType" TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS "originalPrice" DOUBLE PRECISION;

ALTER TABLE "PromotionalItem"
  ADD COLUMN IF NOT EXISTS "revisionOfId" TEXT;
CREATE INDEX IF NOT EXISTS "PromotionalItem_revisionOfId_idx"
  ON "PromotionalItem"("revisionOfId");

-- Legacy write surfaces.
DROP TABLE IF EXISTS "Activity" CASCADE;
DROP TABLE IF EXISTS "Offer" CASCADE;
DROP TABLE IF EXISTS "RotatorConfig" CASCADE;
DROP TABLE IF EXISTS "CmsSetting" CASCADE;
DROP TABLE IF EXISTS "AdUnit" CASCADE;

-- Legacy identifier columns.
ALTER TABLE "TrackingEvent"
  DROP COLUMN IF EXISTS "offerId",
  DROP COLUMN IF EXISTS "legacyActivityId";

ALTER TABLE "Lead"
  DROP COLUMN IF EXISTS "offerId";

ALTER TABLE "Conversion"
  DROP COLUMN IF EXISTS "offerId";

ALTER TABLE "PromotionalItem"
  DROP COLUMN IF EXISTS "legacyOfferId";

ALTER TABLE "Rotator"
  DROP COLUMN IF EXISTS "legacyConfigId";
