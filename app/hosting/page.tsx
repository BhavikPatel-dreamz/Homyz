import { notFound } from "next/navigation";
import { HostLandingPage } from "@/components/information/host-landing-page";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

// This route is intentionally additive while the legacy /become-a-host route
// remains the authenticated onboarding entry point until content is approved.
export default async function HostingLandingPage() {
  const document = await informationPublicService.getPublishedLanding("become-a-host");
  if (!document) notFound();
  return <HostLandingPage document={document} />;
}
