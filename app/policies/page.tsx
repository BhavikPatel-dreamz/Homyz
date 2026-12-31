import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PolicyCenterPage } from "@/components/information/policy-center-page";
import { informationPublicService } from "@/services/information-public.service";
import { seoService } from "@/services/seo.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return seoService.resolveStaticPublicRouteMetadata("/policies");
}

export default async function PolicyCenterRoute({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const directory = await informationPublicService.listPublishedPoliciesDirectory("en");
  if (!directory.policies.length) notFound();

  const rawGroup = params.group?.toLowerCase();
  const initialGroup =
    rawGroup === "legal" ? "legal" : rawGroup === "community" ? "community" : "all";
  const initialCategory = params.category?.trim() ?? "";
  const initialQuery = params.q?.trim() ?? "";

  return (
    <PolicyCenterPage
      directory={directory}
      initialGroup={initialGroup}
      initialCategory={initialCategory}
      initialQuery={initialQuery}
    />
  );
}
