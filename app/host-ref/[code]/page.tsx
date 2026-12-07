import { redirect } from "next/navigation";

/** Host referrals have a distinct URL and never enter the guest-referral flow. */
export default async function HostReferralLandingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const destination = `/become-a-host?hostRef=${encodeURIComponent(code)}`;
  // Registration owns the unauthenticated handoff. It keeps the referral code
  // through account creation, then returns the new account to host onboarding.
  redirect(`/register?hostRef=${encodeURIComponent(code)}&callbackUrl=${encodeURIComponent(destination)}`);
}
