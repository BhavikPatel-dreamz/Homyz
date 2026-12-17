import { notFound } from "next/navigation";
import { HostingResourceCategoryPage } from "@/components/information/hosting-resource-pages";
import { informationPublicService } from "@/services/information-public.service";

export default async function HostingResourceCategoryRoute({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const [category, landing] = await Promise.all([
    informationPublicService.getPublishedCategory(slug),
    informationPublicService.getPublishedLanding("hosting-resources"),
  ]);
  if (!category || !landing || !["HOST", "PUBLIC"].includes(category.audience)) notFound();
  return <HostingResourceCategoryPage category={category} landing={landing} />;
}
