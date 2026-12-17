import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function Preview({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/how-it-works");
  const locale = (await searchParams).locale === "ar" ? "ar" : "en";
  const document = await informationReviewService.getDocument("how-it-works", locale);
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="works" reviewMode previewLocale={locale} />;
}
