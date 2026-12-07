import { requirePageUser } from "@/lib/permissions/page-guards";
import { hostApplicationService } from "@/services/host-application.service";
import { hostReferralService } from "@/services/host-referral.service";
import { HostApplicationWorkspace } from "@/components/host/host-application-workspace";

export const metadata = {
  title: "Become a Host | Homyz",
  description: "Set up your Homyz host profile and property location to start creating your listing.",
};

export default async function HostOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ hostRef?: string }>;
}) {
  const [user, resolvedSearchParams] = await Promise.all([
    requirePageUser("/host/onboarding"),
    searchParams,
  ]);

  if (resolvedSearchParams?.hostRef) {
    try {
      await hostReferralService.attributeAndStartOnboarding(
        user.id,
        resolvedSearchParams.hostRef,
      );
    } catch {
      // Preserve existing attribution or ignore invalid/ineligible referral code without blocking onboarding
    }
  }

  // Fetch initial host application & onboarding data server-side
  const data = await hostApplicationService.getApplicationForUser(user);

  return (
    <div className="min-h-dvh w-full bg-white text-[#1F1F1F]">
      <HostApplicationWorkspace initialData={JSON.parse(JSON.stringify(data))} />
    </div>
  );
}
