import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportLandingPage } from "@/components/information/support-pages";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";
import { EditorialLandingPage } from "@/components/information/editorial-landing-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("trust-and-safety");
  if (document) {
    const puck = await resolvePublishedPuckPage(document.id);
    if (puck) return puckPageMetadata(puck, "/safety");
  }
  return seoService.resolveInformationPageMetadata({
    canonicalPath: "/safety",
    title: document?.title ?? "Safety and Security",
    description: document?.description,
  });
}

export default async function SafetyPage() {
  const document = await informationPublicService.getPublishedLanding("trust-and-safety");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <EditorialLandingPage document={document} />;
}
