-- Phase 1 completion: preview, versions, pause, participation and MCOM refs.
-- Additive and idempotent. Run after `phase1-remove-agent-workspace.sql`.

BEGIN;

-- Catalog references to MCOM Mall
ALTER TABLE "BusinessProduct" ADD COLUMN IF NOT EXISTS "mcomProductId" TEXT;
ALTER TABLE "BusinessProduct" ADD COLUMN IF NOT EXISTS "mcomMallUrl" TEXT;
ALTER TABLE "BusinessService" ADD COLUMN IF NOT EXISTS "mcomServiceId" TEXT;
ALTER TABLE "BusinessService" ADD COLUMN IF NOT EXISTS "mcomMallUrl" TEXT;

-- Promotion versioning, participation and pause
ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "participationInterest" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "participationUpdatedAt" TIMESTAMP(3);
ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "pausedAt" TIMESTAMP(3);
ALTER TABLE "PromotionalItem" ADD COLUMN IF NOT EXISTS "pauseReason" TEXT;

CREATE INDEX IF NOT EXISTS "PromotionalItem_participationInterest_idx" ON "PromotionalItem"("participationInterest");

-- Approval history version + snapshot
ALTER TABLE "Approval" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Approval" ADD COLUMN IF NOT EXISTS "snapshot" TEXT;

COMMIT;
