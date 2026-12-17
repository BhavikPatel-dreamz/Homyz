import type { Metadata } from "next";
import { seoService } from "@/services/seo.service";
import { HelpClient } from "./help-client";
import { InformationLandingPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return seoService.resolveStaticPublicRouteMetadata("/help");
}

export default async function HelpCentrePage() {
  const landing = await informationPublicService.getPublishedLanding("help");
  if (landing) {
    const categories = await informationPublicService.listPublishedCategories();
    return <InformationLandingPage document={landing} categories={categories} />;
  }

  // The legacy Help landing remains until an approved information landing is
  // published. This avoids exposing an empty, unfinished replacement.
  return <HelpClient />;
}
