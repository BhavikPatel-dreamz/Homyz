import { notFound } from "next/navigation";
import { OnboardingVisualHarness } from "@/components/host/application/onboarding-visual-harness";

export const dynamic = "force-dynamic";

export default function HostOnboardingVisualAuditPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <OnboardingVisualHarness />;
}

