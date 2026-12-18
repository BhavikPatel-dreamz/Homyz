import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";
import { getReferralPresentation } from "@/services/company-program-page.service";

export default async function Preview({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/referrals");
  const locale = normalizeSupportedLocale((await searchParams).locale);
  const document = await informationReviewService.getDocument("referrals", locale);
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="referrals" referralRule={await getReferralPresentation()} reviewMode previewLocale={locale} />;
}
