import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { StaticPageClient } from "@/app/[slug]/static-page-client";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import type { StaticPagePayload } from "@/lib/cms/content-types";
import { cmsPublicService } from "@/services/cms-public.service";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("about");
  if (!document) {
    return seoService.resolveInformationPageMetadata({ canonicalPath: "/about", title: "About Homyz" });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, "/about")
    : seoService.resolveInformationPageMetadata({
        canonicalPath: "/about",
        title: document.title,
        description: document.description,
      });
}

export default async function AboutPage() {
  const document = await informationPublicService.getPublishedLanding("about");
  if (document) {
    const puckPage = await PublishedInformationPage({ documentId: document.id });
    if (puckPage) return puckPage;
    return <CompanyProgramPage document={document} variant="about" />;
  }
  // Preserve the established /about route until the new editorial page has
  // passed the existing Information Management approval workflow.
  const legacy = await cmsPublicService.getPublishedContent<StaticPagePayload>(CmsContentTypeEnum.STATIC_PAGE, "about", "en");
  if (!legacy) notFound();
  return <StaticPageClient slug="about" title={legacy.title} payload={legacy.payload} publishedAt={legacy.publishedAt?.toISOString()} />;
}
