import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { GuestRewardsClient } from "@/components/rewards/guest-rewards-client";

export const metadata = {
  title: "Homyz Rewards | Your Membership & Points",
};

export default async function GuestRewardsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?callbackUrl=/rewards");

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafb] text-zinc-950">
      <AppHeader showBottomBorder />
      <main className="flex-1">
        <GuestRewardsClient />
      </main>
      <Footer />
    </div>
  );
}

