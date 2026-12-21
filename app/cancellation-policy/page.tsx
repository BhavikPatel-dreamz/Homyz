import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportLandingPage } from "@/components/information/support-pages";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("cancellation-and-refunds");
  return { title: document?.title ?? "Information | Homyz", description: document?.description ?? undefined };
}

export default async function CancellationPolicyPage() {
  const document = await informationPublicService.getPublishedLanding("cancellation-and-refunds");
  if (!document) notFound();
  return <SupportLandingPage document={document} />;
}
