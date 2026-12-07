import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/permissions/page-guards";
import { Role } from "@/generated/prisma/enums";
import { hostReferralService } from "@/services/host-referral.service";

export default async function BecomeAHostPage({
  searchParams,
}: {
  searchParams: Promise<{ hostRef?: string }>;
}) {
  const user = await requirePageUser("/become-a-host");
  const { hostRef } = await searchParams;

  if (hostRef) {
    await hostReferralService.attributeAndStartOnboarding(user.id, hostRef);
  }

  if (user.role === Role.HOST || user.role === Role.ADMIN) {
    redirect("/host/listings/new?type=HOME");
  }

  redirect("/host/onboarding");
}
