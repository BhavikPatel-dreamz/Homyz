-- Historical environments acquired the legacy classification columns on
-- "Listing" outside the checked-in migration chain. The following
-- 20261201143000_property_classification_hierarchy migration indexes and
-- backfills these columns, so a fresh database needs this additive bridge.
ALTER TABLE "Listing"
  ADD COLUMN IF NOT EXISTS "propertyType" TEXT,
  ADD COLUMN IF NOT EXISTS "listingType" TEXT;
