import { notFound } from "next/navigation";
import { InformationLandingPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";

export default async function InformationPreviewHelpPage({ searchParams }: { searchParams?: Promise<{ locale?: string; audience?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/help");
  const { locale, audience: audienceParam } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const audience = audienceParam?.toLowerCase() === "host" ? InformationAudience.HOST : audienceParam?.toLowerCase() === "guest" ? InformationAudience.GUEST : undefined;
  const landing = await informationReviewService.getDocument("help", resolvedLocale);
  if (!landing) notFound();
  const [categories, featuredArticles] = await Promise.all([
    informationReviewService.listCategories(resolvedLocale, audience),
    informationReviewService.listArticles(resolvedLocale, audience),
  ]);
  return <InformationLandingPage document={landing} categories={categories} featuredArticles={featuredArticles} audience={audience} articleBasePath="/admin/information-preview/help" searchPath="/admin/information-preview/help/search" reviewMode previewLocale={resolvedLocale} />;
}
