import { notFound } from "next/navigation";
import { HostingResourceCategoryPage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";
import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  if (!category || !["HOST", "PUBLIC"].includes(category.audience)) return {};
  return { title: category.seoTitle || category.title, description: category.seoDescription || category.description || undefined };
}

export default async function HostingResourceCategoryRoute({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const [category, landing] = await Promise.all([
    informationPublicService.getPublishedCategory(slug),
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!category || !landing || !["HOST", "PUBLIC"].includes(category.audience)) notFound();
  return <HostingResourceCategoryPage category={category} landing={landing} />;
}
