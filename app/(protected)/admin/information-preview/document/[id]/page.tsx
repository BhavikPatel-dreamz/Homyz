import { notFound } from "next/navigation";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { SupportLandingPage, ContactSupportPage } from "@/components/information/support-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function WorkingPreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { id } = await params;
  const locale = normalizeSupportedLocale((await searchParams)?.locale);
  const document = await informationReviewService.getDocumentById(id, locale);
  if (!document) notFound();
  if (document.kind === "LANDING" && document.slug.startsWith("contact-support")) return <ContactSupportPage document={document} reviewMode previewLocale={locale} />;
  if (document.kind === "LANDING") return <SupportLandingPage document={document} reviewMode previewLocale={locale} />;
  return <InformationDocumentPage document={document} rootPath="/admin/information-preview/help" reviewMode previewLocale={locale} />;
}
