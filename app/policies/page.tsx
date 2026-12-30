import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return seoService.resolveStaticPublicRouteMetadata("/policies");
}

export default async function PolicyCenterPage() {
  const policies = await informationPublicService.listPublishedPolicies();
  if (!policies.length) notFound();
  return <InformationCategoryPage category={{ slug: "policies", title: group === "legal" ? "Legal Terms" : group === "community" ? "Community Policies" : "Policy Center", description: null, audience: "PUBLIC", children: [], articles: policies, faqs: [] }} basePath="/policies" articleBasePath="/policies" />;
}
