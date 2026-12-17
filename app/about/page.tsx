import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { StaticPageClient } from "@/app/[slug]/static-page-client";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import type { StaticPagePayload } from "@/lib/cms/content-types";
import { cmsPublicService } from "@/services/cms-public.service";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const document = await informationPublicService.getPublishedLanding("about");
  if (document) return <CompanyProgramPage document={document} variant="about" />;
  // Preserve the established /about route until the new editorial page has
  // passed the existing Information Management approval workflow.
  const legacy = await cmsPublicService.getPublishedContent<StaticPagePayload>(CmsContentTypeEnum.STATIC_PAGE, "about", "en");
  if (!legacy) notFound();
  return <StaticPageClient slug="about" title={legacy.title} payload={legacy.payload} publishedAt={legacy.publishedAt?.toISOString()} />;
}
