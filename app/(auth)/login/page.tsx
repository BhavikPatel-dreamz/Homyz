import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { LoginFormClient } from "./login-form-client";
import { getSafeCallbackUrl } from "@/lib/auth/redirect";
import { listingCoHostService } from "@/services/listing-cohost.service";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; returnUrl?: string; error?: string; method?: string }>;
}) {
  const [user, resolvedParams] = await Promise.all([
    getSessionUser(),
    searchParams,
  ]);

  const rawCallbackUrl = resolvedParams?.callbackUrl || resolvedParams?.returnUrl;
  const { error, method } = resolvedParams || {};

  const safeCallbackUrl = getSafeCallbackUrl(rawCallbackUrl, "/");

  if (user && user.status !== "SUSPENDED") {
    if (user.role === "ADMIN" || user.adminRoleSlug) {
      redirect("/admin");
    }
    if (user.profileComplete === false) {
      const qs = new URLSearchParams();
      if (safeCallbackUrl && safeCallbackUrl !== "/") qs.set("callbackUrl", safeCallbackUrl);
      redirect(`/finish-signing-up${qs.toString() ? `?${qs.toString()}` : ""}`);
    }
    if (user.role === "HOST" && (safeCallbackUrl === "/" || safeCallbackUrl === "/dashboard")) {
      redirect("/host/today");
    }
    if (safeCallbackUrl === "/dashboard") {
      redirect("/");
    }
    redirect(safeCallbackUrl);
  }

  const errorMessage =
    error === "account_suspended" || user?.status === "SUSPENDED"
      ? "This account has been suspended by an administrator. Access has been disabled."
      : error === "session_revoked"
        ? "Your session was revoked by an administrator. Please sign in again to continue."
        : error === "session_expired"
          ? "Your verification session expired. Please verify your identity again."
          : error === "AccessDenied"
            ? "Sign-in could not be completed. Please try again."
            : undefined;

  const demoSocialEnabled = process.env.ALLOW_DEMO_SOCIAL === "true";
  const providers = {
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) || demoSocialEnabled,
    facebook: Boolean(process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET) || demoSocialEnabled,
    apple: Boolean(process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET) || demoSocialEnabled,
    demoSocialEnabled,
  };

  const lockedInvitationContact =
    await listingCoHostService.resolveCoHostInvitationFromCallbackUrl(safeCallbackUrl);
  const initialInputMethod = lockedInvitationContact
    ? lockedInvitationContact.channel
    : method === "email"
      ? "email"
      : method === "phone"
        ? "phone"
        : undefined;

  return (
    <LoginFormClient
      initialMode="login"
      initialInputMethod={initialInputMethod}
      callbackUrl={safeCallbackUrl}
      providers={providers}
      initialError={errorMessage}
      lockedInvitationContact={lockedInvitationContact}
    />
  );
}
