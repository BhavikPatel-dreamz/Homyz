import { notFound } from "next/navigation";
import { InformationCategoryPage } from "@/components/information/information-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourceCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = await informationPublicService.getPublishedCategory(slug);
  if (!category || !["HOST", "PUBLIC"].includes(category.audience)) notFound();
  return <InformationCategoryPage category={category} basePath="/hosting-resources" />;
}
