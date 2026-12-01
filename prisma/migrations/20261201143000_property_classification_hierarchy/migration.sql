-- Additive, idempotent migration for the unified 3-level property classification hierarchy.
-- Preserves all existing listings, bookings, legacy values, and supports clean rollback.

ALTER TABLE "Listing"
  ALTER COLUMN "propertySize" TYPE DOUBLE PRECISION USING "propertySize"::DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "totalPropertyRoomsRange" TEXT,
  ADD COLUMN IF NOT EXISTS "legacyPropertyType" TEXT,
  ADD COLUMN IF NOT EXISTS "classificationReviewRequired" BOOLEAN NOT NULL DEFAULT false;

-- Indexes to optimize category, propertyType, and listingType searches
CREATE INDEX IF NOT EXISTS "Listing_placeCategory_idx" ON "Listing"("placeCategory");
CREATE INDEX IF NOT EXISTS "Listing_propertyType_idx" ON "Listing"("propertyType");
CREATE INDEX IF NOT EXISTS "Listing_listingType_idx" ON "Listing"("listingType");
CREATE INDEX IF NOT EXISTS "Listing_placeCategory_propertyType_listingType_idx"
  ON "Listing"("placeCategory", "propertyType", "listingType");

-- Preserve original legacy propertyType once before backfill updates unambiguous entries
UPDATE "Listing"
SET "legacyPropertyType" = "propertyType"
WHERE "propertyType" IS NOT NULL
  AND "legacyPropertyType" IS NULL;

-- Backfill canonical category for known, unambiguous property types when placeCategory is missing
UPDATE "Listing"
SET "placeCategory" = CASE
  WHEN UPPER(TRIM("propertyType")) IN ('APARTMENT', 'FLAT', 'CONDO', 'RENTAL_UNIT', 'RENTAL UNIT', 'SERVICED_APARTMENT', 'SERVICED APARTMENT', 'LOFT', 'STUDIO', 'PENTHOUSE', 'DUPLEX') THEN 'APARTMENT'
  WHEN UPPER(TRIM("propertyType")) IN ('HOME', 'HOUSE', 'VACATION HOME', 'VACATION_HOME', 'TOWNHOUSE', 'BUNGALOW', 'CABIN', 'CHALET', 'VILLA', 'COTTAGE', 'CYCLADIC_HOME', 'CYCLADIC HOME') THEN 'HOUSE'
  WHEN UPPER(TRIM("propertyType")) IN ('GUEST_HOUSE', 'GUEST HOUSE', 'GUEST_SUITE', 'GUEST SUITE', 'SECONDARY_UNIT', 'SECONDARY UNIT') THEN 'SECONDARY_UNIT'
  WHEN UPPER(TRIM("propertyType")) IN ('BOAT', 'CASTLE', 'CAVE', 'ICE_DOME', 'ISLAND', 'PLANE', 'CAMPER_RV', 'CAMPER / RV', 'TENT', 'TIPI', 'TRAIN', 'TREEHOUSE', 'YURT', 'BARN', 'CAMPSITE', 'WINDMILL', 'BUS', 'HOLIDAY_PARK', 'RANCH', 'RELIGIOUS_BUILDING', 'RIAD', 'CONTAINER', 'SHIPPING_CONTAINER', 'TOWER', 'DOME', 'EARTH_HOME', 'EARTH HOME', 'EARTHEN_HOME', 'HUT', 'LIGHTHOUSE', 'HOUSEBOAT', 'TINY_HOME', 'FARM', 'FARM_STAY', 'UNIQUE_SPACE', 'OTHER') THEN 'UNIQUE_SPACE'
  WHEN UPPER(TRIM("propertyType")) IN ('BED_AND_BREAKFAST', 'BED & BREAKFAST', 'BED AND BREAKFAST', 'NATURE_LODGE') THEN 'BED_AND_BREAKFAST'
  WHEN UPPER(TRIM("propertyType")) IN ('BOUTIQUE_HOTEL', 'BOUTIQUE HOTEL', 'HOSTEL', 'HERITAGE_HOTEL', 'APARTHOTEL', 'HOTEL', 'RESORT') THEN 'BOUTIQUE_HOTEL'
  ELSE "placeCategory"
END
WHERE "placeCategory" IS NULL
  AND "propertyType" IS NOT NULL;

-- Flag listings whose legacy propertyType does not map cleanly to any active master code for manual review
UPDATE "Listing"
SET "classificationReviewRequired" = true
WHERE "propertyType" IS NOT NULL
  AND UPPER(REGEXP_REPLACE(TRIM("propertyType"), '[^A-Za-z0-9]+', '_', 'g')) NOT IN (
    'RENTAL_UNIT', 'APARTMENT', 'FLAT', 'CONDO', 'SERVICED_APARTMENT', 'LOFT', 'STUDIO', 'PENTHOUSE', 'DUPLEX',
    'HOME', 'HOUSE', 'VACATION_HOME', 'TOWNHOUSE', 'BUNGALOW', 'CABIN', 'CHALET', 'EARTH_HOME', 'EARTHEN_HOME',
    'HUT', 'LIGHTHOUSE', 'VILLA', 'DOME', 'COTTAGE', 'FARM_STAY', 'FARM', 'HOUSEBOAT', 'TINY_HOME', 'CYCLADIC_HOME',
    'GUEST_HOUSE', 'GUEST_SUITE', 'SECONDARY_UNIT',
    'BOAT', 'CASTLE', 'CAVE', 'ICE_DOME', 'ISLAND', 'PLANE', 'CAMPER_RV', 'CAMPER_VAN_MOTORHOME', 'TENT', 'TIPI',
    'TRAIN', 'TREEHOUSE', 'YURT', 'OTHER', 'UNIQUE_SPACE', 'BARN', 'CAMPSITE', 'WINDMILL', 'BUS', 'HOLIDAY_PARK',
    'RANCH', 'RELIGIOUS_BUILDING', 'RIAD', 'CONTAINER', 'SHIPPING_CONTAINER', 'TOWER',
    'BED_AND_BREAKFAST', 'BED_BREAKFAST', 'NATURE_LODGE',
    'BOUTIQUE_HOTEL', 'HOSTEL', 'HERITAGE_HOTEL', 'APARTHOTEL', 'HOTEL', 'RESORT'
  );

