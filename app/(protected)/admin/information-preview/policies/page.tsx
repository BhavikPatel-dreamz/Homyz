import { InformationCategoryPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewPoliciesPage() {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const policies = await informationReviewService.listPolicies();
  return <InformationCategoryPage category={{ slug: "policies", title: "Policy Center", description: "Imported policy drafts awaiting approval.", audience: "PUBLIC", children: [], articles: policies, faqs: [] }} basePath="/admin/information-preview/policies" articleBasePath="/admin/information-preview/policies" reviewMode />;
}
