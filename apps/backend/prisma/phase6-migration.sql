-- Phase 6 — Launch readiness and hardening (additive)
-- Idempotent. Run after `phase5-migration.sql`.
--
-- Adds the supporting index for QR scan deduplication. No tables or columns
-- are changed, so rollback is simply an application rollback + feature flag
-- change.

BEGIN;

CREATE INDEX IF NOT EXISTS "TrackingEvent_qrCodeId_sessionId_occurredAt_idx"
  ON "TrackingEvent"("qrCodeId", "sessionId", "occurredAt");

COMMIT;
