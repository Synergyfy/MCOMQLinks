-- Phase 0 schema migration (PostgreSQL)
-- Safe to run more than once. The repository has no historical migrations, so
-- this script is written as an idempotent delta for existing databases.
-- For a brand-new database prefer `pnpm --filter backend exec prisma db push`.

BEGIN;

ALTER TABLE "Activity" ADD COLUMN IF NOT EXISTS "metadata" TEXT;

ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "businessId" TEXT;
ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "redemptionInstructions" TEXT;
ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "googleMapsLocation" TEXT;
ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "targetRadius" INTEGER;

CREATE INDEX IF NOT EXISTS "Offer_businessId_idx" ON "Offer" ("businessId");
CREATE INDEX IF NOT EXISTS "Offer_status_idx" ON "Offer" ("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Offer_businessId_fkey'
  ) THEN
    ALTER TABLE "Offer"
      ADD CONSTRAINT "Offer_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

COMMIT;
