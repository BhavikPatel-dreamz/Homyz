CREATE TYPE "CampaignRedemptionStatus" AS ENUM ('RESERVED', 'CONFIRMED', 'RELEASED', 'VOIDED');

CREATE TABLE "CampaignRedemption" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "campaignVersionId" TEXT NOT NULL,
  "bookingId" TEXT,
  "guestId" TEXT NOT NULL,
  "couponCode" TEXT,
  "status" "CampaignRedemptionStatus" NOT NULL DEFAULT 'RESERVED',
  "reservedAmount" INTEGER NOT NULL,
  "confirmedAmount" INTEGER,
  "hostContributionAmount" INTEGER NOT NULL DEFAULT 0,
  "homyzContributionAmount" INTEGER NOT NULL DEFAULT 0,
  "restoredHomyzContributionAmount" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'SAR',
  "idempotencyKey" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "confirmedAt" TIMESTAMP(3),
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "CampaignRedemption_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CampaignRedemption_bookingId_key" ON "CampaignRedemption"("bookingId");
CREATE UNIQUE INDEX "CampaignRedemption_idempotencyKey_key" ON "CampaignRedemption"("idempotencyKey");
CREATE INDEX "CampaignRedemption_campaignId_status_idx" ON "CampaignRedemption"("campaignId", "status");
CREATE INDEX "CampaignRedemption_campaignId_guestId_status_idx" ON "CampaignRedemption"("campaignId", "guestId", "status");
CREATE INDEX "CampaignRedemption_guestId_createdAt_idx" ON "CampaignRedemption"("guestId", "createdAt");
CREATE INDEX "CampaignRedemption_status_expiresAt_idx" ON "CampaignRedemption"("status", "expiresAt");

ALTER TABLE "CampaignRedemption"
  ADD CONSTRAINT "CampaignRedemption_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "CampaignRedemption"
  ADD CONSTRAINT "CampaignRedemption_guestId_fkey"
  FOREIGN KEY ("guestId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
