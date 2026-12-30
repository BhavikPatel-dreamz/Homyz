import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HostLandingPage } from "@/components/information/host-landing-page";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("become-a-host");
  if (!document) {
    return seoService.resolveInformationPageMetadata({
      canonicalPath: "/become-a-host",
      title: "Become a Homyz host",
      description: "Learn how to prepare a home listing and start the Homyz host application.",
    });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, "/become-a-host")
    : seoService.resolveInformationPageMetadata({
        canonicalPath: "/become-a-host",
        title: document.title,
        description: document.description,
      });
}

export default async function BecomeAHostInformationPage({ searchParams }: { searchParams: Promise<{ hostRef?: string }> }) {
  const { hostRef } = await searchParams;
  if (hostRef) redirect(`/host/start?hostRef=${encodeURIComponent(hostRef)}`);
  const document = await informationPublicService.getPublishedLanding("become-a-host");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <HostLandingPage document={document} />;
}
