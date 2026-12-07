-- AlterTable
ALTER TABLE "BusinessProduct" ADD COLUMN     "linkUrl" TEXT;

-- AlterTable
ALTER TABLE "BusinessService" ADD COLUMN     "linkUrl" TEXT;

-- Preserve any existing MCOM Mall links as the new generic product/service link.
UPDATE "BusinessProduct"
SET "linkUrl" = "mcomMallUrl"
WHERE "linkUrl" IS NULL AND "mcomMallUrl" IS NOT NULL;

UPDATE "BusinessService"
SET "linkUrl" = "mcomMallUrl"
WHERE "linkUrl" IS NULL AND "mcomMallUrl" IS NOT NULL;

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
