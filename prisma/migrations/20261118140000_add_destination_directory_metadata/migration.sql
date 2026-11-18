-- Extend the existing canonical Destination directory. These nullable fields
-- are additive, so established traveler history and taxonomy references stay
-- intact while CMS can manage cities that have no listing inventory yet.
ALTER TABLE "Destination"
  ADD COLUMN IF NOT EXISTS "region" TEXT,
  ADD COLUMN IF NOT EXISTS "displayTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "coverImageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "Destination_countryCode_cityName_idx"
  ON "Destination"("countryCode", "cityName");
CREATE INDEX IF NOT EXISTS "Destination_isActive_cityName_idx"
  ON "Destination"("isActive", "cityName");
