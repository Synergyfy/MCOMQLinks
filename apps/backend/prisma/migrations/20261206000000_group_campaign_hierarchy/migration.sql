-- Group campaigns form an ordered fallback chain for /g/:slug.
-- Lower "groupPriority" values are tried first; 0 is the master campaign.
ALTER TABLE "Campaign"
  ADD COLUMN IF NOT EXISTS "groupPriority" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "Campaign_groupId_groupPriority_idx"
  ON "Campaign"("groupId", "groupPriority");

-- Backfill existing group campaigns so the oldest is the master, matching the
-- previous behaviour where a single campaign was served for the group.
WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "groupId"
      ORDER BY "createdAt" ASC, "id" ASC
    ) - 1 AS rank
  FROM "Campaign"
  WHERE "groupId" IS NOT NULL
    AND "campaignType" = 'GROUP'
)
UPDATE "Campaign" c
SET "groupPriority" = ranked.rank
FROM ranked
WHERE c."id" = ranked."id";
