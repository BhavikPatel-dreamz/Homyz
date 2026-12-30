import { notFound } from "next/navigation";
import { InformationDocumentPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

import { seoService } from "@/services/seo.service";

export async function generateMetadata({ params }: { params: Promise<{ category: string; article: string }> }): Promise<Metadata> {
  const { category, article } = await params;
  const document = await informationPublicService.getPublishedDocument(article, "en", InformationDocumentKind.ARTICLE);
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) {
    return seoService.resolveInformationPageMetadata({
      canonicalPath: `/help/${category}/${article}`,
      title: "Help Center",
      forceNoIndex: true,
    });
  }
  const puck = await resolvePublishedPuckPage(document.id);
  return puck
    ? puckPageMetadata(puck, `/help/${category}/${article}`)
    : seoService.resolveInformationPageMetadata({
        canonicalPath: `/help/${category}/${article}`,
        title: document.title,
        description: document.description,
        ogType: "article",
      });
}

export default async function HelpArticlePage({ params }: { params: Promise<{ category: string; article: string }> }) {
  const { category, article } = await params;
  const document = await informationPublicService.getPublishedDocument(article, "en", InformationDocumentKind.ARTICLE);
  if (!document || !document.categories.some((item) => item.slug === category.toLowerCase())) notFound();
  const puckPage = await PublishedInformationPage({ siteChrome: true, documentId: document.id });
  if (puckPage) return puckPage;
  return <InformationDocumentPage document={document} rootPath="/help" />;
}
