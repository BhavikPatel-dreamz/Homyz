import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function Preview({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/how-it-works");
  const locale = normalizeSupportedLocale((await searchParams).locale);
  const document = await informationReviewService.getDocument("how-it-works", locale);
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="works" reviewMode previewLocale={locale} />;
}
