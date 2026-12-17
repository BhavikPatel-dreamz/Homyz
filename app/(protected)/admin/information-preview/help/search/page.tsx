import { InformationSearchPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewSearchPage({ searchParams }: { searchParams: Promise<{ q?: string; locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { q = "", locale } = await searchParams;
  const resolvedLocale = locale === "ar" ? "ar" : "en";
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationReviewService.search(query, resolvedLocale) : [];
  return <InformationSearchPage query={query} results={results} rootPath="/admin/information-preview/help" reviewMode previewLocale={resolvedLocale} />;
}
