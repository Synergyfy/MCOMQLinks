-- Add an ordered image gallery to campaigns. The first gallery image is also
-- kept in "imageUrl" so existing consumers keep working.
ALTER TABLE "Campaign"
ADD COLUMN "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Backfill the gallery from the existing single image so historical campaigns
-- immediately benefit from the gallery experience.
UPDATE "Campaign"
SET "imageUrls" = ARRAY["imageUrl"]
WHERE "imageUrl" IS NOT NULL AND "imageUrl" <> '';

-- High Street frequency is driven by plan priority weights. Switch existing
-- plain sequential rotators to the fair weighted rotation strategy so the
-- configured priority takes effect.
UPDATE "Rotator"
SET "strategy" = 'split'
WHERE "rotatorType" = 'HIGH_STREET' AND "strategy" = 'sequential';
