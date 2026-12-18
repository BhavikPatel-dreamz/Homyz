import { notFound } from "next/navigation";
import { SupportLandingPage } from "@/components/information/support-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function CancellationAndRefundsPreviewPage({ searchParams }: { searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const document = await informationReviewService.getDocument("cancellation-and-refunds", resolvedLocale);
  if (!document) notFound();
  return <SupportLandingPage document={document} articleBasePath="/admin/information-preview/help" reviewMode previewLocale={resolvedLocale} />;
}
