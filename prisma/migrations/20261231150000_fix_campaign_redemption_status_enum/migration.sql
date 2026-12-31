-- Align CampaignRedemption.status with the current CampaignRedemptionStatus enum.
-- Some databases deployed across the parallel phase_042 / add_campaign_redemptions
-- migration merge retained the renamed LegacyCampaignRedemptionStatus type on
-- CampaignRedemption.status, causing runtime operator errors (42883) when Prisma
-- queries status with CampaignRedemptionStatus values.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'CampaignRedemption'
      AND column_name = 'status'
      AND udt_name = 'LegacyCampaignRedemptionStatus'
  ) AND EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'CampaignRedemptionStatus'
  ) THEN
    ALTER TABLE "CampaignRedemption"
      ALTER COLUMN "status" DROP DEFAULT;

    ALTER TABLE "CampaignRedemption"
      ALTER COLUMN "status" TYPE "CampaignRedemptionStatus"
      USING (
        CASE "status"::text
          WHEN 'COMMITTED' THEN 'CONFIRMED'
          WHEN 'ADJUSTED' THEN 'CONFIRMED'
          ELSE "status"::text
        END
      )::"CampaignRedemptionStatus";

    ALTER TABLE "CampaignRedemption"
      ALTER COLUMN "status" SET DEFAULT 'RESERVED'::"CampaignRedemptionStatus";
  END IF;
END $$;

-- Ensure legacy NOT NULL columns not tracked by the current Prisma schema do not
-- block inserts into CampaignRedemption when redeeming a campaign offer.
DO $$
DECLARE
  legacy_col text;
BEGIN
  FOREACH legacy_col IN ARRAY ARRAY[
    'discountAmountCents',
    'hostContributionCents',
    'platformContributionCents'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'CampaignRedemption'
        AND column_name = legacy_col
        AND is_nullable = 'NO'
        AND column_default IS NULL
    ) THEN
      EXECUTE format(
        'ALTER TABLE "CampaignRedemption" ALTER COLUMN %I SET DEFAULT 0',
        legacy_col
      );
    END IF;
  END LOOP;
END $$;

