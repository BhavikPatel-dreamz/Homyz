-- Additive Puck draft storage. Existing Information documents, publication state,
-- source files, translations, sections and media references are untouched.
CREATE TABLE "InformationPageLayout" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "templateId" TEXT NOT NULL DEFAULT 'blank',
  "workingData" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "latestRevisionNumber" INTEGER NOT NULL DEFAULT 0,
  "publishedRevisionId" TEXT,
  "createdById" TEXT NOT NULL,
  "updatedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InformationPageLayout_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationPageRevision" (
  "id" TEXT NOT NULL,
  "layoutId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "schemaVersion" INTEGER NOT NULL,
  "templateId" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "action" TEXT NOT NULL DEFAULT 'SAVE',
  "previousRevisionId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InformationPageRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InformationPageLayout_documentId_key" ON "InformationPageLayout"("documentId");
CREATE INDEX "InformationPageLayout_updatedAt_idx" ON "InformationPageLayout"("updatedAt");
CREATE UNIQUE INDEX "InformationPageRevision_layoutId_revisionNumber_key" ON "InformationPageRevision"("layoutId", "revisionNumber");
CREATE INDEX "InformationPageRevision_layoutId_createdAt_idx" ON "InformationPageRevision"("layoutId", "createdAt");

ALTER TABLE "InformationPageLayout" ADD CONSTRAINT "InformationPageLayout_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InformationPageLayout" ADD CONSTRAINT "InformationPageLayout_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InformationPageLayout" ADD CONSTRAINT "InformationPageLayout_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InformationPageRevision" ADD CONSTRAINT "InformationPageRevision_layoutId_fkey" FOREIGN KEY ("layoutId") REFERENCES "InformationPageLayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InformationPageRevision" ADD CONSTRAINT "InformationPageRevision_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
