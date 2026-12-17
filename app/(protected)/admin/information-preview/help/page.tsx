import { notFound } from "next/navigation";
import { InformationLandingPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewHelpPage() {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/help");
  const landing = await informationReviewService.getDocument("help", "en");
  if (!landing) notFound();
  const categories = await informationReviewService.listCategories();
  return <InformationLandingPage document={landing} categories={categories} articleBasePath="/admin/information-preview/help" searchPath="/admin/information-preview/help/search" reviewMode />;
}
