import { notFound } from "next/navigation";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewPolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { slug } = await params;
  const document = await informationReviewService.getDocument(slug, "en", InformationDocumentKind.POLICY);
  if (!document) notFound();
  return <InformationDocumentPage document={document} rootPath="/admin/information-preview/policies" reviewMode />;
}
