import { notFound } from "next/navigation";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { InformationLandingPage } from "@/components/information/information-pages";
import { StaticPageClient } from "@/app/[slug]/static-page-client";
import type { StaticPagePayload } from "@/lib/cms/content-types";
import { cmsPublicService } from "@/services/cms-public.service";
import { informationPublicService } from "@/services/information-public.service";

// This literal route safely supersedes the root catch-all only when its
// database landing is published. Existing CMS content keeps its public URL.
export default async function HostingResourcesPage() {
  const landing = await informationPublicService.getPublishedLanding("hosting-resources");
  if (landing) {
    const categories = await informationPublicService.listPublishedCategories("en", "HOST");
    return <InformationLandingPage document={landing} categories={categories} articleBasePath="/hosting-resources" searchPath="/hosting-resources/search" />;
  }
  const legacy = await cmsPublicService.getPublishedContent<StaticPagePayload>(CmsContentTypeEnum.STATIC_PAGE, "hosting-resources", "en");
  if (!legacy) notFound();
  return <StaticPageClient slug={legacy.slug || "hosting-resources"} title={legacy.title} payload={legacy.payload} publishedAt={legacy.publishedAt?.toISOString()} isPreview={false} />;
}
