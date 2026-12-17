import { notFound } from "next/navigation";
import { HostingResourceArticlePage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourceArticleRoute({ params }: { params: Promise<{ category: string; article: string }> }) {
  const { category, article } = await params;
  const [document, landing] = await Promise.all([
    informationPublicService.getPublishedDocument(article, "en"),
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!document || !landing || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  return <HostingResourceArticlePage document={document} landing={landing} />;
}
