import { notFound } from "next/navigation";
import { HostingResourceLandingPage } from "@/components/information/hosting-resource-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewHostingResourcesPage({ searchParams }: { searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const landing = await informationReviewService.getDocument("hosting-resources", resolvedLocale);
  if (!landing) notFound();
  const categories = await informationReviewService.listCategories(resolvedLocale, "HOST", false);
  return <HostingResourceLandingPage document={landing} categories={categories} rootPath="/admin/information-preview/hosting-resources" searchPath="/admin/information-preview/hosting-resources/search" reviewMode previewLocale={resolvedLocale} />;
}
