import { notFound } from "next/navigation";
import { InformationLandingPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewHostingResourcesPage() {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const landing = await informationReviewService.getDocument("hosting-resources", "en");
  if (!landing) notFound();
  const categories = await informationReviewService.listCategories("en", "HOST");
  return <InformationLandingPage document={landing} categories={categories} articleBasePath="/admin/information-preview/help" searchPath="/admin/information-preview/help/search" reviewMode />;
}
