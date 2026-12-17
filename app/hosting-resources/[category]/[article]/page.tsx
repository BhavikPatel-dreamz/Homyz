import { notFound } from "next/navigation";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourceArticlePage({ params }: { params: Promise<{ category: string; article: string }> }) {
  const { category, article } = await params;
  const document = await informationPublicService.getPublishedDocument(article, "en", InformationDocumentKind.ARTICLE);
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  return <InformationDocumentPage document={document} rootPath="/hosting-resources" />;
}
