import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { HostingResourceCategoryPage } from "@/components/information/hosting-resource-pages";
import { informationDocumentHref, informationPublicService } from "@/services/information-public.service";

export default async function HostingResourceCategoryRoute({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const [category, landing] = await Promise.all([
    informationPublicService.getPublishedCategory(slug),
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!category) {
    // Older published Puck cards used a flat article URL. Resolve that URL to
    // the existing canonical route while keeping real category routes first.
    const document = await informationPublicService.getPublishedDocument(slug);
    const href = document ? informationDocumentHref({ ...document, kind: document.kind!, categories: document.categories.map(category => ({ category: { slug: category.slug } })) }) : null;
    if (href && href !== `/hosting-resources/${slug}`) permanentRedirect(href);
  }
  if (!category || !landing || !["HOST", "PUBLIC"].includes(category.audience)) notFound();
  return <HostingResourceCategoryPage category={category} landing={landing} />;
}

import { seoService } from "@/services/seo.service";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  return seoService.resolveInformationPageMetadata({
    canonicalPath: `/hosting-resources/${slug}`,
    title: category?.title ?? "Hosting Resources",
    description: category?.description,
  });
}
