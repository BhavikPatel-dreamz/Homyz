import { InformationSearchPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { q = "" } = await searchParams;
  const query = q.trim().slice(0, 100);
  const results = query.length >= 2 ? await informationReviewService.search(query) : [];
  return <InformationSearchPage query={query} results={results} rootPath="/admin/information-preview/help" reviewMode />;
}
