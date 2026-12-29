import type { Metadata } from "next";
export const metadata: Metadata = { title: "Search Hosting Resources", robots: { index: false, follow: true } };
import { HostingResourceSearchEmptyPage, HostingResourceSearchPage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourcesSearchPage({ searchParams }: { searchParams: Promise<{ q?: string; locale?: string }> }) {
  const { q = "", locale } = await searchParams;
  const query = q.trim().slice(0, 100);
  const [results, landing] = await Promise.all([
    query.length >= 2 ? informationPublicService.searchPublished(query, locale?.slice(0, 12) || "en", "HOST") : [],
    informationPublicService.getPublishedLanding("hosting-resources", locale?.slice(0, 12) || "en"),
  ]);
  if (!landing) return <HostingResourceSearchEmptyPage query={query} />;
  return <HostingResourceSearchPage query={query} results={results} landing={landing} previewLocale={locale} />;
}
