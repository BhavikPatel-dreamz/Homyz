-- 20261123120000_phase_042_promotional_campaigns was merged into this history
-- from a parallel branch after 20261125090000_add_campaign_redemptions had
-- already replaced its CampaignRedemption shape. Fresh chains therefore create
-- the legacy table first, while databases deployed between the two branches
-- only have the current shape (or no redemption table at all).
--
-- Preserve any legacy rows by renaming (not dropping) the legacy table, its
-- indexes, and its enum. The rename only happens when the legacy shape is
-- present; databases that already have the current shape are untouched.
DO $$
DECLARE
  legacy_table boolean;
BEGIN
  legacy_table := EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'CampaignRedemption'
      AND column_name = 'userId'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'CampaignRedemption'
      AND column_name = 'guestId'
  );

  IF legacy_table AND NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE relname = 'LegacyCampaignRedemption'
      AND relkind = 'r'
  ) THEN
    ALTER TABLE "CampaignRedemption" RENAME TO "LegacyCampaignRedemption";

    -- Rename legacy indexes so the current migration can reuse their names.
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'CampaignRedemption_pkey' AND relkind = 'i') THEN
      ALTER INDEX "CampaignRedemption_pkey" RENAME TO "LegacyCampaignRedemption_pkey";
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'CampaignRedemption_bookingId_key' AND relkind = 'i') THEN
      ALTER INDEX "CampaignRedemption_bookingId_key" RENAME TO "LegacyCampaignRedemption_bookingId_key";
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'CampaignRedemption_idempotencyKey_key' AND relkind = 'i') THEN
      ALTER INDEX "CampaignRedemption_idempotencyKey_key" RENAME TO "LegacyCampaignRedemption_idempotencyKey_key";
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'CampaignRedemption_campaignId_status_idx' AND relkind = 'i') THEN
      ALTER INDEX "CampaignRedemption_campaignId_status_idx" RENAME TO "LegacyCampaignRedemption_campaignId_status_idx";
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'CampaignRedemption_userId_idx' AND relkind = 'i') THEN
      ALTER INDEX "CampaignRedemption_userId_idx" RENAME TO "LegacyCampaignRedemption_userId_idx";
    END IF;
  END IF;
END $$;

-- Only the legacy enum carries the COMMITTED/ADJUSTED labels. Rename it so the
-- current migration can create the current CampaignRedemptionStatus enum.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'CampaignRedemptionStatus'
      AND e.enumlabel = 'COMMITTED'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'LegacyCampaignRedemptionStatus'
  ) THEN
    ALTER TYPE "CampaignRedemptionStatus" RENAME TO "LegacyCampaignRedemptionStatus";
  END IF;
END $$;
