-- Preserve the booking-currency ledger and add a separate campaign-currency
-- ledger for budget accounting. Prior records were created only when both
-- currencies matched, so their existing amounts are a safe historical
-- backfill for the configured campaign currency.
ALTER TABLE "CampaignRedemption"
  ADD COLUMN "campaignCurrency" TEXT NOT NULL DEFAULT 'SAR',
  ADD COLUMN "campaignReservedAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "campaignHostContributionAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "campaignHomyzContributionAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "restoredCampaignHomyzContributionAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "campaignExchangeRate" DOUBLE PRECISION,
  ADD COLUMN "campaignExchangeRateSource" TEXT,
  ADD COLUMN "campaignExchangeRateDateKey" TEXT,
  ADD COLUMN "campaignExchangeRateTimestamp" TIMESTAMP(3);

UPDATE "CampaignRedemption"
SET
  "campaignCurrency" = "currency",
  "campaignReservedAmount" = "reservedAmount",
  "campaignHostContributionAmount" = "hostContributionAmount",
  "campaignHomyzContributionAmount" = "homyzContributionAmount",
  "restoredCampaignHomyzContributionAmount" = "restoredHomyzContributionAmount";

CREATE INDEX "CampaignRedemption_campaignId_campaignCurrency_status_idx"
  ON "CampaignRedemption"("campaignId", "campaignCurrency", "status");
