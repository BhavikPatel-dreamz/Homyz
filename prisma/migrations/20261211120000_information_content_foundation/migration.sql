-- Additive information-content foundation. No CmsContent table or existing
-- public route is modified by this migration.
CREATE TYPE "InformationAudience" AS ENUM ('PUBLIC', 'GUEST', 'HOST');
CREATE TYPE "InformationPublicationStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "InformationDocumentKind" AS ENUM ('LANDING', 'ARTICLE', 'POLICY');
CREATE TYPE "InformationSectionKind" AS ENUM ('RICH_TEXT', 'FEATURED_ARTICLES', 'FAQ', 'MEDIA', 'CTA');
CREATE TYPE "InformationRelationKind" AS ENUM ('RELATED', 'NEXT');
CREATE TYPE "InformationApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "InformationAttachmentKind" AS ENUM ('SOURCE', 'DOWNLOAD', 'EMBEDDED_IMAGE');
CREATE TYPE "InformationNavigationPlacement" AS ENUM ('HELP_CENTER', 'HOSTING_RESOURCES', 'POLICY_CENTER');

CREATE TABLE "InformationCategory" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "parentId" TEXT,
  "audience" "InformationAudience" NOT NULL DEFAULT 'PUBLIC',
  "status" "InformationPublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "icon" TEXT,
  "metadata" JSONB,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InformationCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationCategoryTranslation" (
  "id" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "title" TEXT NOT NULL,
  "description" TEXT,
  "metadata" JSONB,
  CONSTRAINT "InformationCategoryTranslation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationDocument" (
  "id" TEXT NOT NULL,
  "kind" "InformationDocumentKind" NOT NULL,
  "slug" TEXT NOT NULL,
  "audience" "InformationAudience" NOT NULL DEFAULT 'PUBLIC',
  "status" "InformationPublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "heroMediaAssetId" TEXT,
  "sourceDocumentNumber" TEXT,
  "sourceFilename" TEXT,
  "sourceStoragePath" TEXT,
  "sourceChecksum" TEXT,
  "sourceDocumentVersion" TEXT,
  "effectiveAt" DATE,
  "lastUpdatedAt" DATE,
  "approvalStatus" "InformationApprovalStatus" NOT NULL DEFAULT 'PENDING',
  "jurisdiction" TEXT,
  "previousPublishedVersionId" TEXT,
  "metadata" JSONB,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InformationDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationDocumentTranslation" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "title" TEXT NOT NULL,
  "excerpt" TEXT,
  "heroTitle" TEXT,
  "heroDescription" TEXT,
  "metaTitle" TEXT,
  "metaDescription" TEXT,
  "metadata" JSONB,
  CONSTRAINT "InformationDocumentTranslation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationSection" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "kind" "InformationSectionKind" NOT NULL DEFAULT 'RICH_TEXT',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "imageMediaAssetId" TEXT,
  "config" JSONB,
  CONSTRAINT "InformationSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationSectionTranslation" (
  "id" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "heading" TEXT,
  "content" JSONB,
  "metadata" JSONB,
  CONSTRAINT "InformationSectionTranslation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationDocumentCategory" (
  "documentId" TEXT NOT NULL,
  "categoryId" TEXT NOT NULL,
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "InformationDocumentCategory_pkey" PRIMARY KEY ("documentId", "categoryId")
);

CREATE TABLE "InformationDocumentRelation" (
  "sourceDocumentId" TEXT NOT NULL,
  "targetDocumentId" TEXT NOT NULL,
  "kind" "InformationRelationKind" NOT NULL DEFAULT 'RELATED',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "InformationDocumentRelation_pkey" PRIMARY KEY ("sourceDocumentId", "targetDocumentId", "kind")
);

CREATE TABLE "InformationFaq" (
  "id" TEXT NOT NULL,
  "categoryId" TEXT,
  "documentId" TEXT,
  "audience" "InformationAudience" NOT NULL DEFAULT 'PUBLIC',
  "status" "InformationPublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InformationFaq_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InformationFaq_parent_check" CHECK (("categoryId" IS NOT NULL) OR ("documentId" IS NOT NULL))
);

CREATE TABLE "InformationFaqTranslation" (
  "id" TEXT NOT NULL,
  "faqId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "question" TEXT NOT NULL,
  "answer" JSONB NOT NULL,
  CONSTRAINT "InformationFaqTranslation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InformationAttachment" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "kind" "InformationAttachmentKind" NOT NULL DEFAULT 'DOWNLOAD',
  "mediaAssetId" TEXT,
  "storagePath" TEXT,
  "filename" TEXT NOT NULL,
  "displayName" TEXT,
  "mimeType" TEXT,
  "size" INTEGER,
  "locale" TEXT,
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InformationAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InformationAttachment_location_check" CHECK (("mediaAssetId" IS NOT NULL) OR ("storagePath" IS NOT NULL))
);

CREATE TABLE "InformationNavigationItem" (
  "id" TEXT NOT NULL,
  "placement" "InformationNavigationPlacement" NOT NULL,
  "categoryId" TEXT,
  "documentId" TEXT,
  "href" TEXT,
  "audience" "InformationAudience" NOT NULL DEFAULT 'PUBLIC',
  "status" "InformationPublicationStatus" NOT NULL DEFAULT 'DRAFT',
  "displayOrder" INTEGER NOT NULL DEFAULT 0,
  "publishedAt" TIMESTAMP(3),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InformationNavigationItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InformationNavigationItem_destination_check" CHECK (("categoryId" IS NOT NULL) OR ("documentId" IS NOT NULL) OR ("href" IS NOT NULL))
);

CREATE TABLE "InformationNavigationItemTranslation" (
  "id" TEXT NOT NULL,
  "navigationItemId" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "label" TEXT NOT NULL,
  CONSTRAINT "InformationNavigationItemTranslation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InformationCategory_slug_key" ON "InformationCategory"("slug");
CREATE UNIQUE INDEX "InformationCategoryTranslation_categoryId_locale_key" ON "InformationCategoryTranslation"("categoryId", "locale");
CREATE INDEX "InformationCategoryTranslation_locale_idx" ON "InformationCategoryTranslation"("locale");
CREATE INDEX "InformationCategory_parentId_status_displayOrder_idx" ON "InformationCategory"("parentId", "status", "displayOrder");
CREATE INDEX "InformationCategory_status_audience_idx" ON "InformationCategory"("status", "audience");
CREATE UNIQUE INDEX "InformationDocument_slug_key" ON "InformationDocument"("slug");
CREATE UNIQUE INDEX "InformationDocument_sourceChecksum_key" ON "InformationDocument"("sourceChecksum");
CREATE INDEX "InformationDocument_kind_status_audience_displayOrder_idx" ON "InformationDocument"("kind", "status", "audience", "displayOrder");
CREATE INDEX "InformationDocument_status_publishedAt_idx" ON "InformationDocument"("status", "publishedAt");
CREATE INDEX "InformationDocument_sourceDocumentNumber_sourceDocumentVers_idx" ON "InformationDocument"("sourceDocumentNumber", "sourceDocumentVersion");
CREATE UNIQUE INDEX "InformationDocumentTranslation_documentId_locale_key" ON "InformationDocumentTranslation"("documentId", "locale");
CREATE INDEX "InformationDocumentTranslation_locale_idx" ON "InformationDocumentTranslation"("locale");
CREATE UNIQUE INDEX "InformationSection_documentId_key_key" ON "InformationSection"("documentId", "key");
CREATE INDEX "InformationSection_documentId_displayOrder_idx" ON "InformationSection"("documentId", "displayOrder");
CREATE UNIQUE INDEX "InformationSectionTranslation_sectionId_locale_key" ON "InformationSectionTranslation"("sectionId", "locale");
CREATE INDEX "InformationSectionTranslation_locale_idx" ON "InformationSectionTranslation"("locale");
CREATE INDEX "InformationDocumentCategory_categoryId_displayOrder_idx" ON "InformationDocumentCategory"("categoryId", "displayOrder");
CREATE INDEX "InformationDocumentRelation_targetDocumentId_idx" ON "InformationDocumentRelation"("targetDocumentId");
CREATE INDEX "InformationFaq_categoryId_status_displayOrder_idx" ON "InformationFaq"("categoryId", "status", "displayOrder");
CREATE INDEX "InformationFaq_documentId_status_displayOrder_idx" ON "InformationFaq"("documentId", "status", "displayOrder");
CREATE UNIQUE INDEX "InformationFaqTranslation_faqId_locale_key" ON "InformationFaqTranslation"("faqId", "locale");
CREATE INDEX "InformationFaqTranslation_locale_idx" ON "InformationFaqTranslation"("locale");
CREATE INDEX "InformationAttachment_documentId_kind_displayOrder_idx" ON "InformationAttachment"("documentId", "kind", "displayOrder");
CREATE INDEX "InformationNavigationItem_placement_status_audience_display_idx" ON "InformationNavigationItem"("placement", "status", "audience", "displayOrder");
CREATE UNIQUE INDEX "InformationNavigationItemTranslation_navigationItemId_local_key" ON "InformationNavigationItemTranslation"("navigationItemId", "locale");
CREATE INDEX "InformationNavigationItemTranslation_locale_idx" ON "InformationNavigationItemTranslation"("locale");

ALTER TABLE "InformationCategory" ADD CONSTRAINT "InformationCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "InformationCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InformationCategoryTranslation" ADD CONSTRAINT "InformationCategoryTranslation_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InformationCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationDocument" ADD CONSTRAINT "InformationDocument_previousPublishedVersionId_fkey" FOREIGN KEY ("previousPublishedVersionId") REFERENCES "InformationDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InformationDocumentTranslation" ADD CONSTRAINT "InformationDocumentTranslation_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationSection" ADD CONSTRAINT "InformationSection_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationSectionTranslation" ADD CONSTRAINT "InformationSectionTranslation_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "InformationSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationDocumentCategory" ADD CONSTRAINT "InformationDocumentCategory_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationDocumentCategory" ADD CONSTRAINT "InformationDocumentCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InformationCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationDocumentRelation" ADD CONSTRAINT "InformationDocumentRelation_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationDocumentRelation" ADD CONSTRAINT "InformationDocumentRelation_targetDocumentId_fkey" FOREIGN KEY ("targetDocumentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationFaq" ADD CONSTRAINT "InformationFaq_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InformationCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationFaq" ADD CONSTRAINT "InformationFaq_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationFaqTranslation" ADD CONSTRAINT "InformationFaqTranslation_faqId_fkey" FOREIGN KEY ("faqId") REFERENCES "InformationFaq"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationAttachment" ADD CONSTRAINT "InformationAttachment_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InformationNavigationItem" ADD CONSTRAINT "InformationNavigationItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InformationCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InformationNavigationItem" ADD CONSTRAINT "InformationNavigationItem_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InformationNavigationItemTranslation" ADD CONSTRAINT "InformationNavigationItemTranslation_navigationItemId_fkey" FOREIGN KEY ("navigationItemId") REFERENCES "InformationNavigationItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
