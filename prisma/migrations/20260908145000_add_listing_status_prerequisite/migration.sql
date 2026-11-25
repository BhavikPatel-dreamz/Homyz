-- The following marketplace snapshot migration creates an index on
-- "Listing"."status", but historical environments acquired this column outside
-- the checked-in migration chain.  A fresh database therefore cannot reach the
-- snapshot migration.  Keep this bridge additive and idempotent: it makes the
-- checked-in chain reproducible without changing any migration that may already
-- be recorded in deployed databases.
DO $$ BEGIN
  CREATE TYPE "ListingStatus" AS ENUM (
    'DRAFT',
    'IN_PROGRESS',
    'PENDING_REVIEW',
    'CHANGES_REQUESTED',
    'APPROVED',
    'REJECTED',
    'ACTIVE'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Listing"
  ADD COLUMN IF NOT EXISTS "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "instantBook" BOOLEAN NOT NULL DEFAULT true;
