-- Persisted homepage section configuration used by the Phase 02 CMS editor.
-- The IF NOT EXISTS guards keep this safe for environments provisioned from
-- the current schema before migrations are applied.
CREATE TABLE IF NOT EXISTS "CmsHomepage" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "draftRevisionId" TEXT,
  "publishedRevisionId" TEXT,
  "publishedAt" TIMESTAMP(3),
  "createdById" TEXT,
  "updatedById" TEXT,
  "publishedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CmsHomepage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CmsHomepage_key_key" ON "CmsHomepage"("key");
CREATE INDEX IF NOT EXISTS "CmsHomepage_publishedRevisionId_idx" ON "CmsHomepage"("publishedRevisionId");
CREATE INDEX IF NOT EXISTS "CmsHomepage_updatedAt_idx" ON "CmsHomepage"("updatedAt");

CREATE TABLE IF NOT EXISTS "CmsHomepagePreset" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "configuration" JSONB NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CmsHomepagePreset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CmsHomepagePreset_name_templateId_key"
  ON "CmsHomepagePreset"("name", "templateId");
CREATE INDEX IF NOT EXISTS "CmsHomepagePreset_templateId_idx"
  ON "CmsHomepagePreset"("templateId");

CREATE TABLE IF NOT EXISTS "CmsHomepageRevision" (
  "id" TEXT NOT NULL,
  "homepageId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "configuration" JSONB NOT NULL,
  "changeSummary" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CmsHomepageRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CmsHomepageRevision_homepageId_revisionNumber_key"
  ON "CmsHomepageRevision"("homepageId", "revisionNumber");
CREATE INDEX IF NOT EXISTS "CmsHomepageRevision_homepageId_createdAt_idx"
  ON "CmsHomepageRevision"("homepageId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepageRevision_homepageId_fkey'
  ) THEN
    ALTER TABLE "CmsHomepageRevision"
      ADD CONSTRAINT "CmsHomepageRevision_homepageId_fkey"
      FOREIGN KEY ("homepageId") REFERENCES "CmsHomepage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepage_createdById_fkey'
  ) THEN
    ALTER TABLE "CmsHomepage"
      ADD CONSTRAINT "CmsHomepage_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepage_updatedById_fkey'
  ) THEN
    ALTER TABLE "CmsHomepage"
      ADD CONSTRAINT "CmsHomepage_updatedById_fkey"
      FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepage_publishedById_fkey'
  ) THEN
    ALTER TABLE "CmsHomepage"
      ADD CONSTRAINT "CmsHomepage_publishedById_fkey"
      FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepagePreset_createdById_fkey'
  ) THEN
    ALTER TABLE "CmsHomepagePreset"
      ADD CONSTRAINT "CmsHomepagePreset_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CmsHomepageRevision_createdById_fkey'
  ) THEN
    ALTER TABLE "CmsHomepageRevision"
      ADD CONSTRAINT "CmsHomepageRevision_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
