ALTER TABLE "InformationDocumentTranslation"
  ADD COLUMN IF NOT EXISTS "puckDraft" JSONB,
  ADD COLUMN IF NOT EXISTS "puckPublished" JSONB,
  ADD COLUMN IF NOT EXISTS "puckStatus" TEXT NOT NULL DEFAULT 'MISSING',
  ADD COLUMN IF NOT EXISTS "puckDraftUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "puckPublishedAt" TIMESTAMP(3);

-- Preserve earlier Arabic drafts stored inside metadata. A prior approved
-- translation is only promoted if the parent page is already live.
UPDATE "InformationDocumentTranslation" AS t
SET "puckDraft" = t.metadata->'puckDraft',
    "puckDraftUpdatedAt" = NOW(),
    "puckStatus" = CASE
      WHEN t.metadata->>'translationStatus' = 'IN_REVIEW' THEN 'NEEDS_REVIEW'
      ELSE 'DRAFT'
    END
FROM "InformationDocument" AS d
WHERE t."documentId" = d.id
  AND t.locale = 'ar'
  AND t."puckDraft" IS NULL
  AND jsonb_typeof(t.metadata->'puckDraft') = 'object';

UPDATE "InformationDocumentTranslation" AS t
SET "puckPublished" = t."puckDraft",
    "puckPublishedAt" = NOW(),
    "puckStatus" = 'PUBLISHED'
FROM "InformationDocument" AS d
WHERE t."documentId" = d.id
  AND t.locale = 'ar'
  AND d.status = 'PUBLISHED'
  AND d."approvalStatus" = 'APPROVED'
  AND t.metadata->>'translationStatus' IN ('APPROVED', 'PUBLISHED')
  AND t."puckDraft" IS NOT NULL
  AND t."puckPublished" IS NULL;
