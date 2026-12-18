import { notFound } from "next/navigation";
import { HostingResourceCategoryPage } from "@/components/information/hosting-resource-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function HostingResourceCategoryPreviewPage({ params, searchParams }: { params: Promise<{ category: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category: slug } = await params;
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const [category, landing] = await Promise.all([
    informationReviewService.getCategory(slug, resolvedLocale),
    informationReviewService.getDocument("hosting-resources", resolvedLocale),
  ]);
  if (!category || !landing || !["HOST", "PUBLIC"].includes(category.audience)) notFound();
  return <HostingResourceCategoryPage category={category} landing={landing} rootPath="/admin/information-preview/hosting-resources" reviewMode previewLocale={resolvedLocale} />;
}
