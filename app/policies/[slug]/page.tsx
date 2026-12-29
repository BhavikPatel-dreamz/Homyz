import { notFound } from "next/navigation";
import { InformationCategoryPage, InformationDocumentPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import { InformationDocumentKind } from "@/generated/prisma/enums";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const document = await informationPublicService.getPublishedDocument(slug, "en", InformationDocumentKind.POLICY);
  if (document) {
    const puck = await resolvePublishedPuckPage(document.id);
    return puck ? puckPageMetadata(puck, `/policies/${slug}`) : { title: document.title, description: document.description ?? undefined };
  }
  const category = await informationPublicService.getPublishedCategory(slug, "en");
  if (category) {
    return { title: `${category.title} | Homyz Policies`, description: category.description ?? undefined };
  }
  return { title: "Policies | Homyz" };
}

export default async function PolicyDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const document = await informationPublicService.getPublishedDocument(slug, "en", InformationDocumentKind.POLICY);
  if (document) {
    const puckPage = await PublishedInformationPage({ documentId: document.id });
    if (puckPage) return puckPage;
    return <InformationDocumentPage document={document} rootPath="/policies" />;
  }
  const category = await informationPublicService.getPublishedCategory(slug, "en");
  if (category) {
    return <InformationCategoryPage category={category} basePath="/policies" articleBasePath="/policies" />;
  }
  notFound();
}
