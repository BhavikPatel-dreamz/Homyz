-- Dedicated host referrals and safe, listing-specific co-host permissions.
-- This migration is review-only in this change: do not apply it to a shared or
-- production database. Existing accepted co-hosts are intentionally mapped to
-- CALENDAR_ONLY instead of being granted expanded access.

CREATE TYPE "CoHostPermissionLevel" AS ENUM ('FULL_ACCESS', 'CALENDAR_AND_MESSAGING', 'CALENDAR_ONLY');
CREATE TYPE "HostReferralStatus" AS ENUM ('ATTRIBUTED', 'ONBOARDING_STARTED', 'LISTING_PUBLISHED', 'QUALIFYING_STAY_COMPLETED', 'CLOSED');
CREATE TYPE "HostReferralRewardStatus" AS ENUM ('PENDING', 'QUALIFIED', 'APPROVED', 'REJECTED', 'PAID');

ALTER TABLE "User" ADD COLUMN "hostReferralCode" TEXT;
CREATE UNIQUE INDEX "User_hostReferralCode_key" ON "User"("hostReferralCode");

ALTER TABLE "ListingCoHost"
  ADD COLUMN "permissionLevel" "CoHostPermissionLevel" NOT NULL DEFAULT 'CALENDAR_ONLY';

ALTER TABLE "Listing" ADD COLUMN "primaryHostCoHostId" TEXT;
CREATE UNIQUE INDEX "Listing_primaryHostCoHostId_key" ON "Listing"("primaryHostCoHostId");
ALTER TABLE "Listing"
  ADD CONSTRAINT "Listing_primaryHostCoHostId_fkey"
  FOREIGN KEY ("primaryHostCoHostId") REFERENCES "ListingCoHost"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ListingCoHostAudit" (
  "id" TEXT NOT NULL,
  "listingCoHostId" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "previousLevel" "CoHostPermissionLevel",
  "nextLevel" "CoHostPermissionLevel",
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ListingCoHostAudit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ListingCoHostAudit_listingCoHostId_fkey" FOREIGN KEY ("listingCoHostId") REFERENCES "ListingCoHost"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ListingCoHostAudit_listingCoHostId_createdAt_idx" ON "ListingCoHostAudit"("listingCoHostId", "createdAt");

CREATE TABLE "HostReferral" (
  "id" TEXT NOT NULL,
  "inviterHostId" TEXT NOT NULL,
  "referredUserId" TEXT NOT NULL,
  "status" "HostReferralStatus" NOT NULL DEFAULT 'ATTRIBUTED',
  "rewardStatus" "HostReferralRewardStatus" NOT NULL DEFAULT 'PENDING',
  "rewardAmountCents" INTEGER,
  "currency" TEXT NOT NULL DEFAULT 'SAR',
  "attributionDeadlineAt" TIMESTAMP(3),
  "onboardingStartedAt" TIMESTAMP(3),
  "listingPublishedAt" TIMESTAMP(3),
  "qualifyingBookingId" TEXT,
  "qualifiedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "HostReferral_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "HostReferral_inviterHostId_fkey" FOREIGN KEY ("inviterHostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "HostReferral_referredUserId_fkey" FOREIGN KEY ("referredUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "HostReferral_qualifyingBookingId_fkey" FOREIGN KEY ("qualifyingBookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "HostReferral_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "HostReferral_referredUserId_key" ON "HostReferral"("referredUserId");
CREATE UNIQUE INDEX "HostReferral_qualifyingBookingId_key" ON "HostReferral"("qualifyingBookingId");
CREATE INDEX "HostReferral_inviterHostId_createdAt_idx" ON "HostReferral"("inviterHostId", "createdAt");
CREATE INDEX "HostReferral_rewardStatus_createdAt_idx" ON "HostReferral"("rewardStatus", "createdAt");
CREATE INDEX "HostReferral_status_attributionDeadlineAt_idx" ON "HostReferral"("status", "attributionDeadlineAt");
