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
  const document = await informationPublicService.getPublishedLanding("cancellation-and-refunds");
  if (document) {
    const puck = await resolvePublishedPuckPage(document.id);
    if (puck) return puckPageMetadata(puck, "/cancellation-policy");
  }
  return seoService.resolveInformationPageMetadata({
    canonicalPath: "/cancellation-policy",
    title: document?.title ?? "Cancellation and Refunds",
    description: document?.description,
  });
}

export default async function CancellationPolicyPage() {
  const document = await informationPublicService.getPublishedLanding("cancellation-and-refunds");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <EditorialLandingPage document={document} />;
}
