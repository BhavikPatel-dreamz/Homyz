ALTER TABLE "PageSettings"
  ALTER COLUMN "availableLocales" SET DEFAULT ARRAY['en', 'es', 'fr', 'de', 'hi', 'ar']::TEXT[];

UPDATE "PageSettings"
SET "defaultLocale" = 'en',
    "availableLocales" = ARRAY['en', 'es', 'fr', 'de', 'hi', 'ar']::TEXT[]
WHERE "defaultLocale" <> 'en';
