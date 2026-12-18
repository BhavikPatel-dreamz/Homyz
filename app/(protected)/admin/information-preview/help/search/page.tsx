import { InformationSearchPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";

export default async function InformationPreviewSearchPage({ searchParams }: { searchParams: Promise<{ q?: string; locale?: string; audience?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { q = "", locale, audience: audienceParam } = await searchParams;
  const resolvedLocale = normalizeSupportedLocale(locale);
  const audience = audienceParam?.toLowerCase() === "host" ? InformationAudience.HOST : audienceParam?.toLowerCase() === "guest" ? InformationAudience.GUEST : undefined;
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationReviewService.search(query, resolvedLocale, audience) : [];
  return <InformationSearchPage query={query} results={results} rootPath="/admin/information-preview/help" audience={audience} reviewMode previewLocale={resolvedLocale} />;
}
