import { notFound } from "next/navigation";
import { HostingResourceArticlePage } from "@/components/information/hosting-resource-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function HostingResourceArticlePreviewPage({ params, searchParams }: { params: Promise<{ category: string; article: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category, article } = await params;
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const [document, landing] = await Promise.all([
    informationReviewService.getDocument(article, resolvedLocale),
    informationReviewService.getDocument("hosting-resources", resolvedLocale),
  ]);
  if (!document || !landing || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  return <HostingResourceArticlePage document={document} landing={landing} rootPath="/admin/information-preview/hosting-resources" reviewMode previewLocale={resolvedLocale} />;
}
