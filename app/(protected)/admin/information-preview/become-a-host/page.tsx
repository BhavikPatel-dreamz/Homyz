import { notFound } from "next/navigation";
import { HostLandingPage } from "@/components/information/host-landing-page";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function BecomeAHostPreviewPage({ searchParams }: { searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/become-a-host");
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const document = await informationReviewService.getDocument("become-a-host", resolvedLocale);
  if (!document) notFound();
  return <HostLandingPage document={document} articleBasePath="/admin/information-preview/help" reviewMode previewLocale={resolvedLocale} />;
}
