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

-- CreateIndex
CREATE UNIQUE INDEX "McomWebhookEvent_eventId_key" ON "McomWebhookEvent"("eventId");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_event_idx" ON "McomWebhookEvent"("event");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_status_idx" ON "McomWebhookEvent"("status");

-- CreateIndex
CREATE INDEX "McomWebhookEvent_receivedAt_idx" ON "McomWebhookEvent"("receivedAt");
