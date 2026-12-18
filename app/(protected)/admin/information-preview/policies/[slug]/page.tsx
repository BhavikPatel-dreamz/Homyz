import { notFound } from "next/navigation";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewPolicyPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { slug } = await params;
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const document = await informationReviewService.getDocument(slug, resolvedLocale, InformationDocumentKind.POLICY);
  if (!document) notFound();
  return <InformationDocumentPage document={document} rootPath="/admin/information-preview/policies" reviewMode previewLocale={resolvedLocale} />;
}
