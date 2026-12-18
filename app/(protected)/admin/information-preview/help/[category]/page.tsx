import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewCategoryPage({ params, searchParams }: { params: Promise<{ category: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category: slug } = await params;
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const category = await informationReviewService.getCategory(slug, resolvedLocale);
  if (!category) notFound();
  return <InformationCategoryPage category={category} basePath="/admin/information-preview/help" articleBasePath={`/admin/information-preview/help/${slug}`} reviewMode previewLocale={resolvedLocale} />;
}
