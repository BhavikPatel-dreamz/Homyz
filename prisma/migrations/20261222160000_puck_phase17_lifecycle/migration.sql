-- Phase 1.7: Additive lifecycle, scheduling, and immutable revision snapshot metadata
-- Safe for existing Phase 1.1–1.6 drafts and revisions.

ALTER TABLE "InformationPageLayout"
  ADD COLUMN IF NOT EXISTS "hasUnpublishedChanges" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lastPublishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastPublishedById" TEXT,
  ADD COLUMN IF NOT EXISTS "unpublishedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "scheduledPublishAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "scheduledRevisionId" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledById" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledError" TEXT,
  ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "InformationPageLayout_scheduledStatus_scheduledPublishAt_idx"
  ON "InformationPageLayout"("scheduledStatus", "scheduledPublishAt");

ALTER TABLE "InformationPageRevision"
  ADD COLUMN IF NOT EXISTS "title" TEXT,
  ADD COLUMN IF NOT EXISTS "summary" TEXT,
  ADD COLUMN IF NOT EXISTS "settingsSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "translationsSnapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "statusSnapshot" TEXT;

