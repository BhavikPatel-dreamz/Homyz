import { InformationCategoryPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewPoliciesPage({ searchParams }: { searchParams?: Promise<{ locale?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { locale } = (await searchParams) ?? {};
  const resolvedLocale = normalizeSupportedLocale(locale);
  const policies = await informationReviewService.listPolicies(resolvedLocale);
  return <InformationCategoryPage category={{ slug: "policies", title: resolvedLocale === "ar" ? "مركز السياسات" : "Policy Center", description: resolvedLocale === "ar" ? "مسودات السياسات المستوردة بانتظار الاعتماد." : "Imported policy drafts awaiting approval.", audience: "PUBLIC", children: [], articles: policies, faqs: [] }} basePath="/admin/information-preview/policies" articleBasePath="/admin/information-preview/policies" reviewMode previewLocale={resolvedLocale} />;
}
