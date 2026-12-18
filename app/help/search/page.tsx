import { InformationSearchPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";

export default async function HelpSearchPage({ searchParams }: { searchParams: Promise<{ q?: string; audience?: string }> }) {
  const { q = "", audience: audienceParam } = await searchParams;
  const audience = audienceParam?.toLowerCase() === "host" ? InformationAudience.HOST : audienceParam?.toLowerCase() === "guest" ? InformationAudience.GUEST : undefined;
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationPublicService.searchPublished(query, "en", audience) : [];
  return <InformationSearchPage query={query} results={results} rootPath="/help" audience={audience} />;
}
