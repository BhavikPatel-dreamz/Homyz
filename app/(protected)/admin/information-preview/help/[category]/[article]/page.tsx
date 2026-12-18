import { notFound } from "next/navigation";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewArticlePage({ params, searchParams }: { params: Promise<{ category: string; article: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category, article } = await params;
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const document = await informationReviewService.getDocument(article, resolvedLocale, InformationDocumentKind.ARTICLE);
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  return <InformationDocumentPage document={document} rootPath="/admin/information-preview/help" reviewMode previewLocale={resolvedLocale} />;
}
