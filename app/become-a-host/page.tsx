import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HostLandingPage } from "@/components/information/host-landing-page";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Become a Homyz host", description: "Learn how to prepare a home listing and start the Homyz host application." };

export default async function BecomeAHostInformationPage({ searchParams }: { searchParams: Promise<{ hostRef?: string }> }) {
  const { hostRef } = await searchParams;
  if (hostRef) redirect(`/host/start?hostRef=${encodeURIComponent(hostRef)}`);
  const document = await informationPublicService.getPublishedLanding("become-a-host");
  if (!document) notFound();
  return <HostLandingPage document={document} />;
}
