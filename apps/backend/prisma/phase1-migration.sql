-- Phase 1 schema migration (PostgreSQL)
--
-- Additive and idempotent. Existing Phase 0 data remains valid; new tables and
-- nullable columns are safe for the previous application version to ignore.
-- For a brand-new database prefer `pnpm --filter backend exec prisma db push`.

BEGIN;

-- ---------------------------------------------------------------------------
-- BusinessProfile: CHS identity, high street link and location metadata
-- ---------------------------------------------------------------------------

ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "chsAccountId" TEXT;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "highStreetId" TEXT;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "borough" TEXT;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "postcode" TEXT;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "BusinessProfile" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "BusinessProfile_chsAccountId_key" ON "BusinessProfile"("chsAccountId");
CREATE INDEX IF NOT EXISTS "BusinessProfile_highStreetId_idx" ON "BusinessProfile"("highStreetId");
CREATE INDEX IF NOT EXISTS "BusinessProfile_status_idx" ON "BusinessProfile"("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BusinessProfile_highStreetId_fkey'
  ) THEN
    ALTER TABLE "BusinessProfile"
      ADD CONSTRAINT "BusinessProfile_highStreetId_fkey"
      FOREIGN KEY ("highStreetId") REFERENCES "Location"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- BusinessAssignment
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "BusinessAssignment" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "assignedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BusinessAssignment_businessId_userId_role_key"
  ON "BusinessAssignment"("businessId", "userId", "role");
CREATE INDEX IF NOT EXISTS "BusinessAssignment_businessId_idx" ON "BusinessAssignment"("businessId");
CREATE INDEX IF NOT EXISTS "BusinessAssignment_userId_idx" ON "BusinessAssignment"("userId");
CREATE INDEX IF NOT EXISTS "BusinessAssignment_role_active_idx" ON "BusinessAssignment"("role", "active");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BusinessAssignment_businessId_fkey') THEN
    ALTER TABLE "BusinessAssignment" ADD CONSTRAINT "BusinessAssignment_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BusinessAssignment_userId_fkey') THEN
    ALTER TABLE "BusinessAssignment" ADD CONSTRAINT "BusinessAssignment_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BusinessAssignment_assignedById_fkey') THEN
    ALTER TABLE "BusinessAssignment" ADD CONSTRAINT "BusinessAssignment_assignedById_fkey"
      FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Catalog: BusinessProduct / BusinessService
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "BusinessProduct" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "category" TEXT,
  "price" DOUBLE PRECISION,
  "imageUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessProduct_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "BusinessProduct_businessId_idx" ON "BusinessProduct"("businessId");
CREATE INDEX IF NOT EXISTS "BusinessProduct_status_idx" ON "BusinessProduct"("status");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BusinessProduct_businessId_fkey') THEN
    ALTER TABLE "BusinessProduct" ADD CONSTRAINT "BusinessProduct_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "BusinessService" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "category" TEXT,
  "price" DOUBLE PRECISION,
  "duration" TEXT,
  "imageUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessService_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "BusinessService_businessId_idx" ON "BusinessService"("businessId");
CREATE INDEX IF NOT EXISTS "BusinessService_status_idx" ON "BusinessService"("status");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BusinessService_businessId_fkey') THEN
    ALTER TABLE "BusinessService" ADD CONSTRAINT "BusinessService_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- PromotionalItem / PromotionalOffer / Coupon
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "PromotionalItem" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "itemType" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "shortDescription" TEXT NOT NULL DEFAULT '',
  "imageUrl" TEXT,
  "mediaType" TEXT NOT NULL DEFAULT 'image',
  "destinationType" TEXT NOT NULL DEFAULT 'INTERNAL',
  "destinationUrl" TEXT,
  "ctaLabel" TEXT NOT NULL DEFAULT 'Find out more',
  "ctaType" TEXT NOT NULL DEFAULT 'redirect',
  "productId" TEXT,
  "serviceId" TEXT,
  "legacyOfferId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endDate" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "approvedById" TEXT,
  "rejectionReason" TEXT,
  "changesRequested" TEXT,
  "publishedAt" TIMESTAMP(3),
  "archivedAt" TIMESTAMP(3),
  "createdById" TEXT,
  "preparedByAgentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PromotionalItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PromotionalItem_businessId_idx" ON "PromotionalItem"("businessId");
CREATE INDEX IF NOT EXISTS "PromotionalItem_status_idx" ON "PromotionalItem"("status");
CREATE INDEX IF NOT EXISTS "PromotionalItem_businessId_status_idx" ON "PromotionalItem"("businessId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "PromotionalItem_legacyOfferId_key" ON "PromotionalItem"("legacyOfferId");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionalItem_businessId_fkey') THEN
    ALTER TABLE "PromotionalItem" ADD CONSTRAINT "PromotionalItem_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "PromotionalOffer" (
  "id" TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "price" DOUBLE PRECISION,
  "terms" TEXT,
  "redemptionInstructions" TEXT,
  "validityNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PromotionalOffer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PromotionalOffer_promotionalItemId_key"
  ON "PromotionalOffer"("promotionalItemId");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionalOffer_promotionalItemId_fkey') THEN
    ALTER TABLE "PromotionalOffer" ADD CONSTRAINT "PromotionalOffer_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "Coupon" (
  "id" TEXT NOT NULL,
  "promotionalItemId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "maxRedemptions" INTEGER,
  "perCustomerLimit" INTEGER NOT NULL DEFAULT 1,
  "terms" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Coupon_promotionalItemId_key" ON "Coupon"("promotionalItemId");
CREATE INDEX IF NOT EXISTS "Coupon_code_idx" ON "Coupon"("code");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Coupon_promotionalItemId_fkey') THEN
    ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_promotionalItemId_fkey"
      FOREIGN KEY ("promotionalItemId") REFERENCES "PromotionalItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Approval / CampaignRequest
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "Approval" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "requestedById" TEXT,
  "reviewerId" TEXT,
  "decisionNotes" TEXT,
  "changesRequested" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Approval_entityType_entityId_idx" ON "Approval"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "Approval_status_idx" ON "Approval"("status");

CREATE TABLE IF NOT EXISTS "CampaignRequest" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "objective" TEXT NOT NULL DEFAULT '',
  "audience" TEXT,
  "highStreetId" TEXT,
  "requestedStartDate" TIMESTAMP(3),
  "requestedEndDate" TIMESTAMP(3),
  "budget" DOUBLE PRECISION,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "adminNotes" TEXT,
  "reviewedById" TEXT,
  "submittedAt" TIMESTAMP(3),
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CampaignRequest_businessId_idx" ON "CampaignRequest"("businessId");
CREATE INDEX IF NOT EXISTS "CampaignRequest_status_idx" ON "CampaignRequest"("status");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CampaignRequest_businessId_fkey') THEN
    ALTER TABLE "CampaignRequest" ADD CONSTRAINT "CampaignRequest_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Task / TaskSubmission
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "Task" (
  "id" TEXT NOT NULL,
  "businessId" TEXT,
  "createdById" TEXT,
  "assignedToId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "type" TEXT NOT NULL DEFAULT 'GENERAL',
  "priority" TEXT NOT NULL DEFAULT 'normal',
  "status" TEXT NOT NULL DEFAULT 'open',
  "dueAt" TIMESTAMP(3),
  "acceptedAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewNotes" TEXT,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Task_businessId_idx" ON "Task"("businessId");
CREATE INDEX IF NOT EXISTS "Task_assignedToId_idx" ON "Task"("assignedToId");
CREATE INDEX IF NOT EXISTS "Task_status_idx" ON "Task"("status");
CREATE INDEX IF NOT EXISTS "Task_createdById_idx" ON "Task"("createdById");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Task_businessId_fkey') THEN
    ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_fkey"
      FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Task_createdById_fkey') THEN
    ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Task_assignedToId_fkey') THEN
    ALTER TABLE "Task" ADD CONSTRAINT "Task_assignedToId_fkey"
      FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "TaskSubmission" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "submittedById" TEXT,
  "notes" TEXT,
  "assetUrl" TEXT,
  "status" TEXT NOT NULL DEFAULT 'submitted',
  "reviewNotes" TEXT,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskSubmission_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "TaskSubmission_taskId_idx" ON "TaskSubmission"("taskId");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TaskSubmission_taskId_fkey') THEN
    ALTER TABLE "TaskSubmission" ADD CONSTRAINT "TaskSubmission_taskId_fkey"
      FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TaskSubmission_submittedById_fkey') THEN
    ALTER TABLE "TaskSubmission" ADD CONSTRAINT "TaskSubmission_submittedById_fkey"
      FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TaskSubmission_reviewedById_fkey') THEN
    ALTER TABLE "TaskSubmission" ADD CONSTRAINT "TaskSubmission_reviewedById_fkey"
      FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Notification / AuditLog
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'info',
  "title" TEXT NOT NULL,
  "body" TEXT,
  "link" TEXT,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");
CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification"("createdAt");
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Notification_userId_fkey') THEN
    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "AuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "businessId" TEXT,
  "before" TEXT,
  "after" TEXT,
  "metadata" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
CREATE INDEX IF NOT EXISTS "AuditLog_businessId_idx" ON "AuditLog"("businessId");
CREATE INDEX IF NOT EXISTS "AuditLog_actorId_idx" ON "AuditLog"("actorId");
CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

COMMIT;
