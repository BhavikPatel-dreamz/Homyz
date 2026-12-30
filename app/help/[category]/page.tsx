import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { informationDocumentHref, informationPublicService } from "@/services/information-public.service";

export default async function HelpCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  if (!category) {
    // Older published Puck cards used a flat article URL. Resolve that URL to
    // the existing canonical route while keeping real category routes first.
    const document = await informationPublicService.getPublishedDocument(slug);
    const href = document ? informationDocumentHref({ ...document, kind: document.kind!, categories: document.categories.map(category => ({ category: { slug: category.slug } })) }) : null;
    if (href && href !== `/help/${slug}`) permanentRedirect(href);
  }
  if (!category) notFound();
  return <InformationCategoryPage category={category} />;
}

import { seoService } from "@/services/seo.service";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  return seoService.resolveInformationPageMetadata({
    canonicalPath: `/help/${slug}`,
    title: category?.title ?? "Help Center",
    description: category?.description,
  });
}
