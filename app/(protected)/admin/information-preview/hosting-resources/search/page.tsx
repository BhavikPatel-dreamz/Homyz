import { notFound } from "next/navigation";
import { HostingResourceSearchPage } from "@/components/information/hosting-resource-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function HostingResourceSearchPreviewPage({ searchParams }: { searchParams: Promise<{ q?: string; locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { q = "", locale } = await searchParams;
  const resolvedLocale = locale === "ar" ? "ar" : "en";
  const query = q.trim().slice(0, 100);
  const [results, landing] = await Promise.all([
    query.length >= 2 ? informationReviewService.search(query, resolvedLocale, "HOST") : [],
    informationReviewService.getDocument("hosting-resources", resolvedLocale),
  ]);
  if (!landing) notFound();
  return <HostingResourceSearchPage query={query} results={results} landing={landing} rootPath="/admin/information-preview/hosting-resources" reviewMode previewLocale={resolvedLocale} />;
}
