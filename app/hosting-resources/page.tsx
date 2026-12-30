import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { HostingResourceLandingPage } from "@/components/information/hosting-resource-pages";
import { StaticPageClient } from "@/app/[slug]/static-page-client";
import type { StaticPagePayload } from "@/lib/cms/content-types";
import { cmsPublicService } from "@/services/cms-public.service";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";
import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const landing = await informationPublicService.getPublishedLanding("hosting-resources");
  if (!landing) {
    return seoService.resolveInformationPageMetadata({
      canonicalPath: "/hosting-resources",
      title: "Hosting Resources",
    });
  }
  const puck = await resolvePublishedPuckPage(landing.id);
  return puck
    ? puckPageMetadata(puck, "/hosting-resources")
    : seoService.resolveInformationPageMetadata({
        canonicalPath: "/hosting-resources",
        title: landing.title,
        description: landing.description,
      });
}

// This literal route safely supersedes the root catch-all only when its
// database landing is published. Existing CMS content keeps its public URL.
export default async function HostingResourcesPage() {
  const landing = await informationPublicService.getPublishedLanding("hosting-resources");
  if (landing) {
    const puckPage = await PublishedInformationPage({ siteChrome: true, documentId: landing.id, discoveryAudience: "HOST" });
    if (puckPage) return puckPage;
    const categories = await informationPublicService.listPublishedCategories("en", "HOST", false);
    return <HostingResourceLandingPage document={landing} categories={categories} />;
  }
  const legacy = await cmsPublicService.getPublishedContent<StaticPagePayload>(CmsContentTypeEnum.STATIC_PAGE, "hosting-resources", "en");
  if (!legacy) notFound();
  return <StaticPageClient slug={legacy.slug || "hosting-resources"} title={legacy.title} payload={legacy.payload} publishedAt={legacy.publishedAt?.toISOString()} isPreview={false} />;
}
