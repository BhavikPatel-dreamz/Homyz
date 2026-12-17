-- Historical environments acquired "Listing"."country" and the property
-- check-in/check-out schedule columns outside the checked-in migration chain.
-- The following 20261102120000_property_local_reservation_schedule migration
-- reads these columns, so a fresh database cannot reach it without this
-- additive bridge. Existing databases are unaffected by IF NOT EXISTS.
ALTER TABLE "Listing"
  ADD COLUMN IF NOT EXISTS "country" TEXT,
  ADD COLUMN IF NOT EXISTS "checkInStart" TEXT DEFAULT '15:00',
  ADD COLUMN IF NOT EXISTS "checkInEnd" TEXT DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS "checkOutTime" TEXT DEFAULT '11:00';
