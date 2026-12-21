import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";
import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  if (!category) return {};
  return { title: category.seoTitle || category.title, description: category.seoDescription || category.description || undefined };
}

export default async function HelpCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  if (!category) notFound();
  return <InformationCategoryPage category={category} />;
}
