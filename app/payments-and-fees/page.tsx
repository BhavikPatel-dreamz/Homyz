import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorialLandingPage } from "@/components/information/editorial-landing-page";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("payments-and-fees");
  return { title: document?.title ?? "Information | Homyz", description: document?.description ?? undefined };
}

export default async function PaymentsAndFeesPage() {
  const document = await informationPublicService.getPublishedLanding("payments-and-fees");
  if (!document) notFound();
  return <EditorialLandingPage document={document} />;
}
