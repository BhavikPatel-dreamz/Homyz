import type { Metadata } from "next";
export const metadata: Metadata = { title: "Search Help Center", robots: { index: false, follow: true } };
import { InformationSearchPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";

export default async function HelpSearchPage({ searchParams }: { searchParams: Promise<{ q?: string; audience?: string; locale?: string }> }) {
  const { q = "", audience: audienceParam, locale } = await searchParams;
  const audience = audienceParam?.toLowerCase() === "host" ? InformationAudience.HOST : audienceParam?.toLowerCase() === "guest" ? InformationAudience.GUEST : undefined;
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationPublicService.searchPublished(query, locale?.slice(0, 12) || "en", audience) : [];
  return <InformationSearchPage query={query} results={results} rootPath="/help" audience={audience} previewLocale={locale} />;
}
