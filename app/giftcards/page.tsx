import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorialLandingPage } from "@/components/information/editorial-landing-page";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("giftcards");
  return { title: document?.title ?? "Gift Cards | Homyz", description: document?.description ?? undefined };
}

export default async function GiftCardsPage() {
  const document = await informationPublicService.getPublishedLanding("giftcards");
  if (!document) notFound();
  return <EditorialLandingPage document={document} />;
}
