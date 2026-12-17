import { notFound } from "next/navigation";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function InformationPreviewArticlePage({ params }: { params: Promise<{ category: string; article: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const { category, article } = await params;
  const document = await informationReviewService.getDocument(article, "en", InformationDocumentKind.ARTICLE);
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  return <InformationDocumentPage document={document} rootPath="/admin/information-preview/help" reviewMode />;
}
