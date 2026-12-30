import type { Metadata } from "next";
import { seoService } from "@/services/seo.service";
import { HelpClient } from "./help-client";
import { InformationLandingPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const landing = await informationPublicService.getPublishedLanding("help");
  if (landing) {
    const puck = await resolvePublishedPuckPage(landing.id);
    if (puck) return puckPageMetadata(puck, "/help");
    return seoService.resolveInformationPageMetadata({
      canonicalPath: "/help",
      title: landing.title,
      description: landing.description,
    });
  }
  return seoService.resolveStaticPublicRouteMetadata("/help");
}

export default async function HelpCentrePage({ searchParams }: { searchParams?: Promise<{ audience?: string }> }) {
  const audienceParam = (await searchParams)?.audience?.toLowerCase();
  const audience = audienceParam === "host" ? InformationAudience.HOST : audienceParam === "guest" ? InformationAudience.GUEST : undefined;
  const landing = await informationPublicService.getPublishedLanding("help");
  if (landing) {
    const puckPage = await PublishedInformationPage({ siteChrome: true, documentId: landing.id, discoveryAudience: audience ?? "PUBLIC" });
    if (puckPage) return puckPage;
    const [categories, featuredArticles] = await Promise.all([
      informationPublicService.listPublishedCategories("en", audience),
      informationPublicService.listPublishedArticles("en", audience),
    ]);
    return <InformationLandingPage document={landing} categories={categories} featuredArticles={featuredArticles} audience={audience} />;
  }

  // The legacy Help landing remains until an approved information landing is
  // published. This avoids exposing an empty, unfinished replacement.
  return <HelpClient />;
}
