import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";
import { getStayElitePresentation } from "@/services/company-program-page.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("stayelite");
  if (!document) {
    return seoService.resolveInformationPageMetadata({ canonicalPath: "/stayelite", title: "StayElite" });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, "/stayelite")
    : seoService.resolveInformationPageMetadata({
        canonicalPath: "/stayelite",
        title: document.title,
        description: document.description,
      });
}

export default async function StayElitePage() {
  const document = await informationPublicService.getPublishedLanding("stayelite");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <CompanyProgramPage document={document} variant="stayelite" tiers={await getStayElitePresentation()} />;
}
