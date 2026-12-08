-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT,
    "role" TEXT NOT NULL DEFAULT 'BUSINESS',
    "postalCode" TEXT,
    "mcomUserId" TEXT,
    "mcomAccessToken" TEXT,
    "mcomRefreshToken" TEXT,
    "mcomPermissions" TEXT,
    "autoRenew" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QRCode" (
    "id" TEXT NOT NULL,
    "publicCode" TEXT NOT NULL,
    "sourceKey" TEXT,
    "label" TEXT NOT NULL,
    "destinationType" TEXT NOT NULL,
    "highStreetId" TEXT,
    "groupId" TEXT,
    "campaignId" TEXT,
    "assignedBusinessId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "currentDynamicLinkId" TEXT,
    "scanCount" INTEGER NOT NULL DEFAULT 0,
    "lastScanAt" TIMESTAMP(3),
    "createdById" TEXT,
    "activatedById" TEXT,
    "activatedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "pauseReason" TEXT,
    "retiredAt" TIMESTAMP(3),
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QRCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DynamicLink" (
    "id" TEXT NOT NULL,
    "qrCodeId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "destinationPath" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "fallbackPath" TEXT,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DynamicLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackingEvent" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT,
    "eventType" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sessionId" TEXT,
    "customerId" TEXT,
    "businessId" TEXT,
    "highStreetId" TEXT,
    "rotatorId" TEXT,
    "rotatorItemId" TEXT,
    "campaignId" TEXT,
    "groupId" TEXT,
    "qrCodeId" TEXT,
    "dynamicLinkId" TEXT,
    "destinationUrl" TEXT,
    "device" TEXT,
    "userAgentHash" TEXT,
    "ipHash" TEXT,
    "consentState" TEXT NOT NULL DEFAULT 'unknown',
    "consentVersion" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "businessId" TEXT,
    "campaignId" TEXT,
    "qrCodeId" TEXT,
    "trackingEventId" TEXT,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "consentState" TEXT NOT NULL DEFAULT 'granted',
    "consentVersion" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "source" TEXT NOT NULL DEFAULT 'CLAIM',
    "metadata" TEXT,
    "customerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversion" (
    "id" TEXT NOT NULL,
    "businessId" TEXT,
    "campaignId" TEXT,
    "leadId" TEXT,
    "qrCodeId" TEXT,
    "trackingEventId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "valueCents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "externalReference" TEXT,
    "customerId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Conversion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "userId" TEXT,
    "threadId" TEXT,
    "authorRole" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProfile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "logoUrl" TEXT,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "address" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#2563eb',
    "secondaryColor" TEXT NOT NULL DEFAULT '#f8fafc',
    "ownerName" TEXT NOT NULL DEFAULT '',
    "plan" TEXT NOT NULL DEFAULT 'None',
    "subscriptionStatus" TEXT NOT NULL DEFAULT 'pending',
    "status" TEXT NOT NULL DEFAULT 'active',
    "chsAccountId" TEXT,
    "highStreetId" TEXT,
    "borough" TEXT,
    "city" TEXT,
    "postcode" TEXT,
    "activePlanId" TEXT,
    "planExpiresAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredImage" (
    "id" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "filename" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Approval" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "version" INTEGER NOT NULL DEFAULT 1,
    "snapshot" TEXT,
    "requestedById" TEXT,
    "reviewerId" TEXT,
    "decisionNotes" TEXT,
    "changesRequested" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "highStreetId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMembership" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "status" TEXT NOT NULL DEFAULT 'active',
    "approvedById" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaignType" TEXT NOT NULL DEFAULT 'BUSINESS',
    "contentType" TEXT NOT NULL,
    "placement" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "groupId" TEXT,
    "highStreetId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "activatedById" TEXT,
    "activatedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "pausedReason" TEXT,
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "title" TEXT NOT NULL,
    "shortDescription" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT,
    "mediaType" TEXT NOT NULL DEFAULT 'image',
    "destinationType" TEXT NOT NULL DEFAULT 'EXTERNAL',
    "destinationUrl" TEXT,
    "ctaLabel" TEXT NOT NULL DEFAULT 'Find out more',
    "ctaType" TEXT NOT NULL DEFAULT 'redirect',
    "category" TEXT,
    "duration" TEXT,
    "externalCouponCode" TEXT,
    "offerType" TEXT,
    "price" DOUBLE PRECISION,
    "originalPrice" DOUBLE PRECISION,
    "terms" TEXT,
    "validityNotes" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignInstructionStep" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignInstructionStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignCollectionItem" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "includedCampaignId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignCollectionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'info',
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "dedupeKey" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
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

-- CreateTable
CREATE TABLE "McomWebhookEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "error" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "McomWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Location" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "campaignName" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT,
    "borough" TEXT,
    "postcode" TEXT,
    "country" TEXT NOT NULL DEFAULT 'United Kingdom',
    "scope" TEXT NOT NULL DEFAULT 'hyperlocal',
    "status" TEXT NOT NULL DEFAULT 'active',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "parentId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rotator" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rotatorType" TEXT NOT NULL DEFAULT 'HIGH_STREET',
    "highStreetId" TEXT,
    "groupId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "strategy" TEXT NOT NULL DEFAULT 'sequential',
    "configuration" TEXT NOT NULL DEFAULT '{}',
    "fallbackBehavior" TEXT NOT NULL DEFAULT 'default',
    "customLink" TEXT,
    "pointer" INTEGER NOT NULL DEFAULT 0,
    "lastItemId" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "createdById" TEXT,
    "activatedById" TEXT,
    "activatedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "pauseReason" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rotator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RotatorItem" (
    "id" TEXT NOT NULL,
    "rotatorId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "businessId" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'included',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "scarcityLimit" INTEGER,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "claimCount" INTEGER NOT NULL DEFAULT 0,
    "pausedAt" TIMESTAMP(3),
    "pauseReason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RotatorItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemLog" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'system',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlobalConfig" (
    "id" TEXT NOT NULL DEFAULT 'global-settings',
    "emergencyPause" BOOLEAN NOT NULL DEFAULT false,
    "priorityRule" TEXT NOT NULL DEFAULT 'override',
    "brandColor" TEXT NOT NULL DEFAULT '#0a0a0a',
    "headerText" TEXT NOT NULL DEFAULT 'Supporting Local Business',
    "footerText" TEXT NOT NULL DEFAULT 'Powered by MCOMLinks System',
    "showSocials" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlobalConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeasonalRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeasonalRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "monthlyPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "quarterlyPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "annualPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "features" TEXT NOT NULL DEFAULT '[]',
    "limitations" TEXT NOT NULL DEFAULT '[]',
    "configuration" TEXT NOT NULL DEFAULT '{}',
    "tagline" TEXT,
    "bestFor" TEXT,
    "isFree" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "type" TEXT NOT NULL DEFAULT 'STANDARD',
    "trialDuration" INTEGER,
    "seasonId" TEXT,
    "stripeMonthlyPriceId" TEXT,
    "stripeQuarterlyPriceId" TEXT,
    "stripeAnnualPriceId" TEXT,
    "paypalMonthlyPlanId" TEXT,
    "paypalQuarterlyPlanId" TEXT,
    "paypalAnnualPlanId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanTierLevel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "durationDays" INTEGER,
    "isCalendarYear" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanTierLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanVariant" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "tierLevelId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "features" TEXT NOT NULL DEFAULT '[]',
    "limitations" TEXT NOT NULL DEFAULT '[]',
    "configuration" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanPrice" (
    "id" TEXT NOT NULL,
    "planVariantId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "amount" DOUBLE PRECISION NOT NULL,
    "stripePriceId" TEXT,
    "paypalPlanId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planVariantId" TEXT NOT NULL,
    "priceId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isTrial" BOOLEAN NOT NULL DEFAULT false,
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipPayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "paymentMethod" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembershipPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromoBanner" (
    "id" TEXT NOT NULL DEFAULT 'promo-settings',
    "bannerText" TEXT NOT NULL DEFAULT '🎉 Special Offer: Get 20% off Premium Rotator spots this month!',
    "ctaText" TEXT NOT NULL DEFAULT 'Upgrade Now',
    "ctaLink" TEXT NOT NULL DEFAULT '/pricing',
    "backgroundColor" TEXT NOT NULL DEFAULT '#2563eb',
    "textColor" TEXT NOT NULL DEFAULT '#ffffff',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endDate" TIMESTAMP(3) NOT NULL DEFAULT '2099-12-31 23:59:59.999 +00:00',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromoBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chsCustomerId" TEXT,
    "displayName" TEXT,
    "avatarUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "analyticsOptIn" BOOLEAN NOT NULL DEFAULT false,
    "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
    "accountOptIn" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerBusinessFollow" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerBusinessFollow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerGroupFollow" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerGroupFollow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerConsent" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerConsent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportThread" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportThread_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_mcomUserId_key" ON "User"("mcomUserId");

-- CreateIndex
CREATE UNIQUE INDEX "QRCode_publicCode_key" ON "QRCode"("publicCode");

-- CreateIndex
CREATE UNIQUE INDEX "QRCode_sourceKey_key" ON "QRCode"("sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "QRCode_currentDynamicLinkId_key" ON "QRCode"("currentDynamicLinkId");

-- CreateIndex
CREATE INDEX "QRCode_status_idx" ON "QRCode"("status");

-- CreateIndex
CREATE INDEX "QRCode_destinationType_status_idx" ON "QRCode"("destinationType", "status");

-- CreateIndex
CREATE INDEX "QRCode_highStreetId_status_idx" ON "QRCode"("highStreetId", "status");

-- CreateIndex
CREATE INDEX "QRCode_groupId_status_idx" ON "QRCode"("groupId", "status");

-- CreateIndex
CREATE INDEX "QRCode_campaignId_status_idx" ON "QRCode"("campaignId", "status");

-- CreateIndex
CREATE INDEX "QRCode_assignedBusinessId_status_idx" ON "QRCode"("assignedBusinessId", "status");

-- CreateIndex
CREATE INDEX "DynamicLink_qrCodeId_status_idx" ON "DynamicLink"("qrCodeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DynamicLink_qrCodeId_version_key" ON "DynamicLink"("qrCodeId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "TrackingEvent_eventKey_key" ON "TrackingEvent"("eventKey");

-- CreateIndex
CREATE INDEX "TrackingEvent_eventType_occurredAt_idx" ON "TrackingEvent"("eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_businessId_eventType_occurredAt_idx" ON "TrackingEvent"("businessId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_highStreetId_eventType_occurredAt_idx" ON "TrackingEvent"("highStreetId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_rotatorId_eventType_occurredAt_idx" ON "TrackingEvent"("rotatorId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_campaignId_eventType_occurredAt_idx" ON "TrackingEvent"("campaignId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_groupId_eventType_occurredAt_idx" ON "TrackingEvent"("groupId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_qrCodeId_eventType_occurredAt_idx" ON "TrackingEvent"("qrCodeId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_rotatorItemId_eventType_occurredAt_idx" ON "TrackingEvent"("rotatorItemId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_sessionId_occurredAt_idx" ON "TrackingEvent"("sessionId", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_customerId_occurredAt_idx" ON "TrackingEvent"("customerId", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_customerId_eventType_occurredAt_idx" ON "TrackingEvent"("customerId", "eventType", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_qrCodeId_sessionId_occurredAt_idx" ON "TrackingEvent"("qrCodeId", "sessionId", "occurredAt");

-- CreateIndex
CREATE INDEX "TrackingEvent_occurredAt_idx" ON "TrackingEvent"("occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_trackingEventId_key" ON "Lead"("trackingEventId");

-- CreateIndex
CREATE INDEX "Lead_businessId_createdAt_idx" ON "Lead"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_campaignId_createdAt_idx" ON "Lead"("campaignId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_qrCodeId_createdAt_idx" ON "Lead"("qrCodeId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_status_createdAt_idx" ON "Lead"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_customerId_createdAt_idx" ON "Lead"("customerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Conversion_trackingEventId_key" ON "Conversion"("trackingEventId");

-- CreateIndex
CREATE INDEX "Conversion_businessId_occurredAt_idx" ON "Conversion"("businessId", "occurredAt");

-- CreateIndex
CREATE INDEX "Conversion_campaignId_occurredAt_idx" ON "Conversion"("campaignId", "occurredAt");

-- CreateIndex
CREATE INDEX "Conversion_status_occurredAt_idx" ON "Conversion"("status", "occurredAt");

-- CreateIndex
CREATE INDEX "Conversion_customerId_occurredAt_idx" ON "Conversion"("customerId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Conversion_source_externalReference_key" ON "Conversion"("source", "externalReference");

-- CreateIndex
CREATE INDEX "SupportMessage_threadId_createdAt_idx" ON "SupportMessage"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "SupportMessage_userId_createdAt_idx" ON "SupportMessage"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProfile_chsAccountId_key" ON "BusinessProfile"("chsAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProfile_userId_key" ON "BusinessProfile"("userId");

-- CreateIndex
CREATE INDEX "BusinessProfile_highStreetId_idx" ON "BusinessProfile"("highStreetId");

-- CreateIndex
CREATE INDEX "BusinessProfile_status_idx" ON "BusinessProfile"("status");

-- CreateIndex
CREATE INDEX "Approval_entityType_entityId_idx" ON "Approval"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "Approval_status_idx" ON "Approval"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Group_slug_key" ON "Group"("slug");

-- CreateIndex
CREATE INDEX "Group_status_idx" ON "Group"("status");

-- CreateIndex
CREATE INDEX "Group_highStreetId_idx" ON "Group"("highStreetId");

-- CreateIndex
CREATE INDEX "GroupMembership_groupId_status_idx" ON "GroupMembership"("groupId", "status");

-- CreateIndex
CREATE INDEX "GroupMembership_businessId_status_idx" ON "GroupMembership"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMembership_groupId_businessId_key" ON "GroupMembership"("groupId", "businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_slug_key" ON "Campaign"("slug");

-- CreateIndex
CREATE INDEX "Campaign_campaignType_status_idx" ON "Campaign"("campaignType", "status");

-- CreateIndex
CREATE INDEX "Campaign_placement_status_idx" ON "Campaign"("placement", "status");

-- CreateIndex
CREATE INDEX "Campaign_businessId_status_idx" ON "Campaign"("businessId", "status");

-- CreateIndex
CREATE INDEX "Campaign_highStreetId_status_idx" ON "Campaign"("highStreetId", "status");

-- CreateIndex
CREATE INDEX "Campaign_contentType_idx" ON "Campaign"("contentType");

-- CreateIndex
CREATE INDEX "Campaign_status_startDate_endDate_idx" ON "Campaign"("status", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "CampaignInstructionStep_campaignId_position_idx" ON "CampaignInstructionStep"("campaignId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignInstructionStep_campaignId_position_key" ON "CampaignInstructionStep"("campaignId", "position");

-- CreateIndex
CREATE INDEX "CampaignCollectionItem_campaignId_position_idx" ON "CampaignCollectionItem"("campaignId", "position");

-- CreateIndex
CREATE INDEX "CampaignCollectionItem_includedCampaignId_idx" ON "CampaignCollectionItem"("includedCampaignId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignCollectionItem_campaignId_includedCampaignId_key" ON "CampaignCollectionItem"("campaignId", "includedCampaignId");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_type_createdAt_idx" ON "Notification"("type", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_businessId_idx" ON "AuditLog"("businessId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "McomWebhookEvent_eventId_key" ON "McomWebhookEvent"("eventId");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_event_idx" ON "McomWebhookEvent"("event");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_status_idx" ON "McomWebhookEvent"("status");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_receivedAt_idx" ON "McomWebhookEvent"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Location_slug_key" ON "Location"("slug");

-- CreateIndex
CREATE INDEX "Location_status_idx" ON "Location"("status");

-- CreateIndex
CREATE INDEX "Location_city_borough_idx" ON "Location"("city", "borough");

-- CreateIndex
CREATE INDEX "Location_parentId_idx" ON "Location"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Rotator_slug_key" ON "Rotator"("slug");

-- CreateIndex
CREATE INDEX "Rotator_highStreetId_rotatorType_status_idx" ON "Rotator"("highStreetId", "rotatorType", "status");

-- CreateIndex
CREATE INDEX "Rotator_status_idx" ON "Rotator"("status");

-- CreateIndex
CREATE INDEX "Rotator_highStreetId_status_idx" ON "Rotator"("highStreetId", "status");

-- CreateIndex
CREATE INDEX "Rotator_groupId_rotatorType_status_idx" ON "Rotator"("groupId", "rotatorType", "status");

-- CreateIndex
CREATE INDEX "RotatorItem_rotatorId_status_position_idx" ON "RotatorItem"("rotatorId", "status", "position");

-- CreateIndex
CREATE INDEX "RotatorItem_rotatorId_position_idx" ON "RotatorItem"("rotatorId", "position");

-- CreateIndex
CREATE INDEX "RotatorItem_campaignId_status_idx" ON "RotatorItem"("campaignId", "status");

-- CreateIndex
CREATE INDEX "RotatorItem_businessId_status_idx" ON "RotatorItem"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RotatorItem_rotatorId_campaignId_key" ON "RotatorItem"("rotatorId", "campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_slug_key" ON "Plan"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PlanTierLevel_name_key" ON "PlanTierLevel"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_key" ON "Membership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MembershipPayment_transactionId_key" ON "MembershipPayment"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerProfile_userId_key" ON "CustomerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerProfile_chsCustomerId_key" ON "CustomerProfile"("chsCustomerId");

-- CreateIndex
CREATE INDEX "CustomerProfile_status_idx" ON "CustomerProfile"("status");

-- CreateIndex
CREATE INDEX "CustomerBusinessFollow_customerId_createdAt_idx" ON "CustomerBusinessFollow"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerBusinessFollow_businessId_idx" ON "CustomerBusinessFollow"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerBusinessFollow_customerId_businessId_key" ON "CustomerBusinessFollow"("customerId", "businessId");

-- CreateIndex
CREATE INDEX "CustomerGroupFollow_customerId_createdAt_idx" ON "CustomerGroupFollow"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomerGroupFollow_groupId_idx" ON "CustomerGroupFollow"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerGroupFollow_customerId_groupId_key" ON "CustomerGroupFollow"("customerId", "groupId");

-- CreateIndex
CREATE INDEX "CustomerConsent_customerId_purpose_createdAt_idx" ON "CustomerConsent"("customerId", "purpose", "createdAt");

-- CreateIndex
CREATE INDEX "SupportThread_businessId_status_idx" ON "SupportThread"("businessId", "status");

-- CreateIndex
CREATE INDEX "SupportThread_status_lastMessageAt_idx" ON "SupportThread"("status", "lastMessageAt");

-- AddForeignKey
ALTER TABLE "QRCode" ADD CONSTRAINT "QRCode_currentDynamicLinkId_fkey" FOREIGN KEY ("currentDynamicLinkId") REFERENCES "DynamicLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DynamicLink" ADD CONSTRAINT "DynamicLink_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "QRCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "SupportThread"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProfile" ADD CONSTRAINT "BusinessProfile_highStreetId_fkey" FOREIGN KEY ("highStreetId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProfile" ADD CONSTRAINT "BusinessProfile_activePlanId_fkey" FOREIGN KEY ("activePlanId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProfile" ADD CONSTRAINT "BusinessProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_highStreetId_fkey" FOREIGN KEY ("highStreetId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMembership" ADD CONSTRAINT "GroupMembership_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_highStreetId_fkey" FOREIGN KEY ("highStreetId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignInstructionStep" ADD CONSTRAINT "CampaignInstructionStep_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignCollectionItem" ADD CONSTRAINT "CampaignCollectionItem_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignCollectionItem" ADD CONSTRAINT "CampaignCollectionItem_includedCampaignId_fkey" FOREIGN KEY ("includedCampaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Location" ADD CONSTRAINT "Location_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_highStreetId_fkey" FOREIGN KEY ("highStreetId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rotator" ADD CONSTRAINT "Rotator_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_rotatorId_fkey" FOREIGN KEY ("rotatorId") REFERENCES "Rotator"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RotatorItem" ADD CONSTRAINT "RotatorItem_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanVariant" ADD CONSTRAINT "PlanVariant_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanVariant" ADD CONSTRAINT "PlanVariant_tierLevelId_fkey" FOREIGN KEY ("tierLevelId") REFERENCES "PlanTierLevel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPrice" ADD CONSTRAINT "PlanPrice_planVariantId_fkey" FOREIGN KEY ("planVariantId") REFERENCES "PlanVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_planVariantId_fkey" FOREIGN KEY ("planVariantId") REFERENCES "PlanVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_priceId_fkey" FOREIGN KEY ("priceId") REFERENCES "PlanPrice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "MembershipPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipPayment" ADD CONSTRAINT "MembershipPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerProfile" ADD CONSTRAINT "CustomerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerBusinessFollow" ADD CONSTRAINT "CustomerBusinessFollow_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerBusinessFollow" ADD CONSTRAINT "CustomerBusinessFollow_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerGroupFollow" ADD CONSTRAINT "CustomerGroupFollow_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerGroupFollow" ADD CONSTRAINT "CustomerGroupFollow_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerConsent" ADD CONSTRAINT "CustomerConsent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportThread" ADD CONSTRAINT "SupportThread_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

