import { notFound } from "next/navigation";
import { HostingResourceSearchPage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourcesSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 100);
  const [results, landing] = await Promise.all([
    query.length >= 2 ? informationPublicService.searchPublished(query, "en", "HOST") : [],
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!landing) notFound();
  return <HostingResourceSearchPage query={query} results={results} landing={landing} />;
}
