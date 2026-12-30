-- Phase 1.8: Reusable Templates, Saved Sections & Global Sections
-- Additive schema only. Does not modify existing InformationDocument or source records.

DO $$ BEGIN
  CREATE TYPE "PuckReusableKind" AS ENUM ('PAGE_TEMPLATE', 'SAVED_SECTION', 'GLOBAL_SECTION');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PuckReusableStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PuckReusableItem" (
  "id" TEXT NOT NULL,
  "kind" "PuckReusableKind" NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "category" TEXT NOT NULL DEFAULT 'general',
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "thumbnailUrl" TEXT,
  "thumbnailAssetId" TEXT,
  "schemaVersion" INTEGER NOT NULL DEFAULT 2,
  "status" "PuckReusableStatus" NOT NULL DEFAULT 'DRAFT',
  "isStarter" BOOLEAN NOT NULL DEFAULT false,
  "workingData" JSONB NOT NULL,
  "publishedData" JSONB,
  "translations" JSONB,
  "version" INTEGER NOT NULL DEFAULT 1,
  "latestRevisionNumber" INTEGER NOT NULL DEFAULT 0,
  "publishedRevisionId" TEXT,
  "hasUnpublishedChanges" BOOLEAN NOT NULL DEFAULT false,
  "lastPublishedAt" TIMESTAMP(3),
  "lastPublishedById" TEXT,
  "scheduledPublishAt" TIMESTAMP(3),
  "scheduledRevisionId" TEXT,
  "scheduledById" TEXT,
  "scheduledStatus" TEXT,
  "scheduledError" TEXT,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "archivedAt" TIMESTAMP(3),
  CONSTRAINT "PuckReusableItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PuckReusableItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PuckReusableItem_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PuckReusableItem_slug_key" ON "PuckReusableItem"("slug");
CREATE INDEX IF NOT EXISTS "PuckReusableItem_kind_status_updatedAt_idx" ON "PuckReusableItem"("kind", "status", "updatedAt");
CREATE INDEX IF NOT EXISTS "PuckReusableItem_kind_category_idx" ON "PuckReusableItem"("kind", "category");
CREATE INDEX IF NOT EXISTS "PuckReusableItem_scheduledStatus_scheduledPublishAt_idx" ON "PuckReusableItem"("scheduledStatus", "scheduledPublishAt");

CREATE TABLE IF NOT EXISTS "PuckReusableRevision" (
  "id" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "schemaVersion" INTEGER NOT NULL DEFAULT 2,
  "action" TEXT NOT NULL DEFAULT 'SAVE',
  "title" TEXT,
  "summary" TEXT,
  "data" JSONB NOT NULL,
  "translationsSnapshot" JSONB,
  "statusSnapshot" TEXT,
  "previousRevisionId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PuckReusableRevision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PuckReusableRevision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "PuckReusableItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PuckReusableRevision_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "PuckReusableRevision_itemId_revisionNumber_key" ON "PuckReusableRevision"("itemId", "revisionNumber");
CREATE INDEX IF NOT EXISTS "PuckReusableRevision_itemId_createdAt_idx" ON "PuckReusableRevision"("itemId", "createdAt");

CREATE TABLE IF NOT EXISTS "PuckReusableUsage" (
  "id" TEXT NOT NULL,
  "reusableId" TEXT NOT NULL,
  "refType" TEXT NOT NULL,
  "usageScope" TEXT NOT NULL,
  "documentId" TEXT,
  "sourceReusableId" TEXT,
  "pageTitle" TEXT,
  "pageStatus" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PuckReusableUsage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PuckReusableUsage_reusableId_fkey" FOREIGN KEY ("reusableId") REFERENCES "PuckReusableItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "PuckReusableUsage_reusableId_usageScope_idx" ON "PuckReusableUsage"("reusableId", "usageScope");
CREATE INDEX IF NOT EXISTS "PuckReusableUsage_documentId_idx" ON "PuckReusableUsage"("documentId");
CREATE INDEX IF NOT EXISTS "PuckReusableUsage_sourceReusableId_idx" ON "PuckReusableUsage"("sourceReusableId");

