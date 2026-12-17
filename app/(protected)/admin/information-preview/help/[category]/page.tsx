import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category: slug } = await params;
  const category = await informationReviewService.getCategory(slug);
  if (!category) notFound();
  return <InformationCategoryPage category={category} basePath="/admin/information-preview/help" articleBasePath={`/admin/information-preview/help/${slug}`} reviewMode />;
}
