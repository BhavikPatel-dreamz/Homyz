import { notFound } from "next/navigation";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationDocumentKind } from "@/generated/prisma/enums";

export default async function PolicyDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const document = await informationPublicService.getPublishedDocument(slug, "en", InformationDocumentKind.POLICY);
  if (!document) notFound();
  return <InformationDocumentPage document={document} rootPath="/policies" />;
}
