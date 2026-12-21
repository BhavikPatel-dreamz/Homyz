import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export default async function PolicyCenterPage({ searchParams }: { searchParams?: Promise<{ group?: string }> }) {
  const requestedGroup = (await searchParams)?.group;
  const group = requestedGroup === "community" || requestedGroup === "legal" ? requestedGroup : undefined;
  const policies = await informationPublicService.listPublishedPolicies("en", group);
  if (!policies.length) notFound();
  return <InformationCategoryPage category={{ slug: "policies", title: group === "legal" ? "Legal Terms" : group === "community" ? "Community Policies" : "Policy Center", description: null, audience: "PUBLIC", children: [], articles: policies, faqs: [] }} basePath="/policies" articleBasePath="/policies" />;
}
