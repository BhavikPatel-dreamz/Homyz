import { notFound } from "next/navigation";
import { HostingResourceArticlePage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export async function generateMetadata({ params }: { params: Promise<{ category: string; article: string }> }): Promise<Metadata> {
  const { category, article } = await params;
  const document = await informationPublicService.getPublishedDocument(article, "en");
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) {
    return seoService.resolveInformationPageMetadata({
      canonicalPath: `/hosting-resources/${category}/${article}`,
      title: "Hosting Resources",
      forceNoIndex: true,
    });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, `/hosting-resources/${category}/${article}`)
    : seoService.resolveInformationPageMetadata({
        canonicalPath: `/hosting-resources/${category}/${article}`,
        title: document.title,
        description: document.description,
        ogType: "article",
      });
}

export default async function HostingResourceArticleRoute({ params }: { params: Promise<{ category: string; article: string }> }) {
  const { category, article } = await params;
  const [document, landing] = await Promise.all([
    informationPublicService.getPublishedDocument(article, "en"),
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!document || !landing || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  const puckPage = await PublishedInformationPage({ siteChrome: true, documentId: document.id });
  if (puckPage) return puckPage;
  return <HostingResourceArticlePage document={document} landing={landing} />;
}
