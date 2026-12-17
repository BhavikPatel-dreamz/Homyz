import { notFound } from "next/navigation";
import { SupportLandingPage } from "@/components/information/support-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function CancellationAndRefundsPreviewPage() {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const document = await informationReviewService.getDocument("cancellation-and-refunds");
  if (!document) notFound();
  return <SupportLandingPage document={document} articleBasePath="/admin/information-preview/help" reviewMode />;
}
