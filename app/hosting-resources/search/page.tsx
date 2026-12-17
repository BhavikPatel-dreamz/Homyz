import { InformationSearchPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourcesSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationPublicService.searchPublished(query, "en", "HOST") : [];
  return <InformationSearchPage query={query} results={results} rootPath="/hosting-resources" />;
}
