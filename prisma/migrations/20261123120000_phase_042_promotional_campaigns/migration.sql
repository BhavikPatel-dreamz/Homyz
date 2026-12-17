-- This migration comes from a parallel campaign branch and was merged into the
-- history after the current CampaignRedemption shape had already shipped.
-- Keep it replay-safe: enum creation, tables, indexes and constraints are
-- idempotent, and the legacy CampaignRedemption-specific objects are only
-- created when the legacy shape is present. Databases that already have the
-- current shape are left untouched.

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignFundingType" AS ENUM ('HOST', 'PLATFORM', 'SHARED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignDiscountType" AS ENUM ('PERCENTAGE', 'FIXED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignStackingPolicy" AS ENUM ('EXCLUSIVE', 'COMBINE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignOfferStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignListingSource" AS ENUM ('AUTO', 'MANUAL', 'PINNED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignParticipationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignRedemptionStatus" AS ENUM ('RESERVED', 'COMMITTED', 'RELEASED', 'ADJUSTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CampaignBudgetEntryType" AS ENUM ('RESERVE', 'COMMIT', 'RELEASE', 'REFUND_ADJUSTMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "PromotionalCampaign" (
    "id" TEXT NOT NULL,
    "cmsContentId" TEXT,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'SAR',
    "discountType" "CampaignDiscountType" NOT NULL,
    "discountValue" DOUBLE PRECISION NOT NULL,
    "maxDiscountPerBooking" INTEGER,
    "minBookingAmount" INTEGER,
    "minNights" INTEGER,
    "maxNights" INTEGER,
    "eligibleCheckInStart" DATE,
    "eligibleCheckInEnd" DATE,
    "stayDateStart" DATE,
    "stayDateEnd" DATE,
    "fundingType" "CampaignFundingType" NOT NULL,
    "hostSharePercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stackingPolicy" "CampaignStackingPolicy" NOT NULL DEFAULT 'EXCLUSIVE',
    "totalBudgetCents" INTEGER,
    "maxRedemptions" INTEGER,
    "maxRedemptionsPerGuest" INTEGER,
    "eligibilityRules" JSONB,
    "maxListings" INTEGER,
    "termsVersion" INTEGER NOT NULL DEFAULT 1,
    "status" "CampaignOfferStatus" NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "reservedCents" INTEGER NOT NULL DEFAULT 0,
    "committedCents" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PromotionalCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CampaignListingEligibility" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "source" "CampaignListingSource" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignListingEligibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CampaignHostParticipation" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "listingIds" TEXT[],
    "fundingResponsibility" "CampaignFundingType" NOT NULL,
    "status" "CampaignParticipationStatus" NOT NULL DEFAULT 'PENDING',
    "termsVersion" INTEGER NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignHostParticipation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CampaignRedemption" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'SAR',
    "discountAmountCents" INTEGER NOT NULL,
    "hostContributionCents" INTEGER NOT NULL,
    "platformContributionCents" INTEGER NOT NULL,
    "refundedHostCents" INTEGER NOT NULL DEFAULT 0,
    "refundedPlatformCents" INTEGER NOT NULL DEFAULT 0,
    "status" "CampaignRedemptionStatus" NOT NULL DEFAULT 'RESERVED',
    "idempotencyKey" TEXT NOT NULL,
    "snapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CampaignBudgetEntry" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "redemptionId" TEXT,
    "type" "CampaignBudgetEntryType" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignBudgetEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PromotionalCampaign_cmsContentId_key" ON "PromotionalCampaign"("cmsContentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PromotionalCampaign_status_startAt_endAt_idx" ON "PromotionalCampaign"("status", "startAt", "endAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PromotionalCampaign_cmsContentId_idx" ON "PromotionalCampaign"("cmsContentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CampaignListingEligibility_listingId_idx" ON "CampaignListingEligibility"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignListingEligibility_campaignId_listingId_key" ON "CampaignListingEligibility"("campaignId", "listingId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CampaignHostParticipation_hostId_status_idx" ON "CampaignHostParticipation"("hostId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignHostParticipation_campaignId_hostId_key" ON "CampaignHostParticipation"("campaignId", "hostId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignRedemption_bookingId_key" ON "CampaignRedemption"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignRedemption_idempotencyKey_key" ON "CampaignRedemption"("idempotencyKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CampaignRedemption_campaignId_status_idx" ON "CampaignRedemption"("campaignId", "status");

-- CreateIndex
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'CampaignRedemption' AND column_name = 'userId'
  ) THEN
    CREATE INDEX IF NOT EXISTS "CampaignRedemption_userId_idx" ON "CampaignRedemption"("userId");
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CampaignBudgetEntry_idempotencyKey_key" ON "CampaignBudgetEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CampaignBudgetEntry_campaignId_createdAt_idx" ON "CampaignBudgetEntry"("campaignId", "createdAt");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "PromotionalCampaign" ADD CONSTRAINT "PromotionalCampaign_cmsContentId_fkey" FOREIGN KEY ("cmsContentId") REFERENCES "CmsContent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignListingEligibility" ADD CONSTRAINT "CampaignListingEligibility_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionalCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignListingEligibility" ADD CONSTRAINT "CampaignListingEligibility_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignHostParticipation" ADD CONSTRAINT "CampaignHostParticipation_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionalCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignHostParticipation" ADD CONSTRAINT "CampaignHostParticipation_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'CampaignRedemption' AND column_name = 'userId'
  ) THEN
    ALTER TABLE "CampaignRedemption" ADD CONSTRAINT "CampaignRedemption_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionalCampaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignRedemption" ADD CONSTRAINT "CampaignRedemption_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'CampaignRedemption' AND column_name = 'userId'
  ) THEN
    ALTER TABLE "CampaignRedemption" ADD CONSTRAINT "CampaignRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignBudgetEntry" ADD CONSTRAINT "CampaignBudgetEntry_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionalCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "CampaignBudgetEntry" ADD CONSTRAINT "CampaignBudgetEntry_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "CampaignRedemption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
