-- Track automated Central Hub business location/profile syncs.
ALTER TABLE "BusinessProfile"
  ADD COLUMN IF NOT EXISTS "centralSyncedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "centralSyncAttemptedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "centralSyncError" TEXT;

CREATE INDEX IF NOT EXISTS "BusinessProfile_centralSyncAttemptedAt_idx"
  ON "BusinessProfile"("centralSyncAttemptedAt");
