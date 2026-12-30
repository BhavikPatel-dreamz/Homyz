import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("how-it-works");
  if (!document) {
    return seoService.resolveInformationPageMetadata({ canonicalPath: "/how-it-works", title: "How it works" });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, "/how-it-works")
    : seoService.resolveInformationPageMetadata({
        canonicalPath: "/how-it-works",
        title: document.title,
        description: document.description,
      });
}

export default async function HowItWorksPage() {
  const document = await informationPublicService.getPublishedLanding("how-it-works");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <CompanyProgramPage document={document} variant="works" />;
}
