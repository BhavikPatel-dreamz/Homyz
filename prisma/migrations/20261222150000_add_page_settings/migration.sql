-- CreateEnum
CREATE TYPE "PageType" AS ENUM ('LANDING', 'ARTICLE', 'POLICY', 'CATEGORY', 'HELP_CENTER', 'HOSTING_RESOURCES', 'CUSTOM');
CREATE TYPE "TwitterCardType" AS ENUM ('SUMMARY', 'SUMMARY_LARGE_IMAGE', 'APP', 'PLAYER');
CREATE TYPE "ContentWidth" AS ENUM ('NARROW', 'STANDARD', 'WIDE', 'FULL');
CREATE TYPE "SectionSpacing" AS ENUM ('COMPACT', 'COMFORTABLE', 'SPACIOUS');
CREATE TYPE "SitemapChangeFreq" AS ENUM ('ALWAYS', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'NEVER');

-- CreateTable
CREATE TABLE "PageSettings" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "internalName" TEXT,
    "publicTitle" TEXT,
    "slug" TEXT,
    "description" TEXT,
    "pageType" "PageType" NOT NULL DEFAULT 'LANDING',
    "parentDocumentId" TEXT,
    "categoryId" TEXT,
    "featuredMediaAssetId" TEXT,
    "statusDisplay" TEXT,
    "seoTitle" TEXT,
    "metaDescription" TEXT,
    "canonicalUrl" TEXT,
    "robotsIndex" BOOLEAN NOT NULL DEFAULT true,
    "robotsFollow" BOOLEAN NOT NULL DEFAULT true,
    "searchVisibility" BOOLEAN NOT NULL DEFAULT true,
    "breadcrumbTitle" TEXT,
    "structuredData" JSONB,
    "ogTitle" TEXT,
    "ogDescription" TEXT,
    "ogImageAssetId" TEXT,
    "ogUrl" TEXT,
    "twitterCard" "TwitterCardType" NOT NULL DEFAULT 'SUMMARY_LARGE_IMAGE',
    "twitterSite" TEXT,
    "twitterCreator" TEXT,
    "headerVisible" BOOLEAN NOT NULL DEFAULT true,
    "footerVisible" BOOLEAN NOT NULL DEFAULT true,
    "breadcrumbVisible" BOOLEAN NOT NULL DEFAULT true,
    "contentWidth" "ContentWidth" NOT NULL DEFAULT 'WIDE',
    "fullWidthLayout" BOOLEAN NOT NULL DEFAULT false,
    "pageBackground" TEXT,
    "sectionSpacing" "SectionSpacing" NOT NULL DEFAULT 'COMFORTABLE',
    "themeSettings" JSONB,
    "defaultLocale" TEXT NOT NULL DEFAULT 'en',
    "availableLocales" TEXT[] DEFAULT ARRAY['en']::TEXT[],
    "localizedSlugs" JSONB,
    "customCss" TEXT,
    "customHeadScripts" TEXT,
    "customBodyScripts" TEXT,
    "sitemapEnabled" BOOLEAN NOT NULL DEFAULT true,
    "sitemapPriority" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "sitemapChangeFreq" "SitemapChangeFreq" NOT NULL DEFAULT 'WEEKLY',
    "noindex" BOOLEAN NOT NULL DEFAULT false,
    "nofollow" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,

    CONSTRAINT "PageSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PageSettings_documentId_key" ON "PageSettings"("documentId");
CREATE UNIQUE INDEX "PageSettings_slug_key" ON "PageSettings"("slug");
CREATE INDEX "PageSettings_documentId_idx" ON "PageSettings"("documentId");

-- AddForeignKey
ALTER TABLE "PageSettings" ADD CONSTRAINT "PageSettings_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "InformationDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PageSettings" ADD CONSTRAINT "PageSettings_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PageSettings" ADD CONSTRAINT "PageSettings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
