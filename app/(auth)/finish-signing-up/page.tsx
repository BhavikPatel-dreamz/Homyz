import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FinishSigningUpClient, type FinishSigningUpProps } from "@/components/auth/finish-signing-up-client";
import { PENDING_AUTH_COOKIE_NAME, verifyPendingAuthToken } from "@/lib/auth/pending-auth";
import { getSafeCallbackUrl } from "@/lib/auth/redirect";
import { getSessionUser } from "@/lib/auth/session";
import { authService } from "@/services/auth.service";

export const metadata = {
  title: "Finish signing up | Homyz",
  robots: { index: false, follow: false },
};

export default async function FinishSigningUpPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; mode?: string; callbackUrl?: string; returnUrl?: string }>;
}) {
  const [user, params, cookieJar] = await Promise.all([
    getSessionUser(),
    searchParams,
    cookies(),
  ]);

  const rawCallbackUrl =
    params?.callbackUrl ||
    params?.returnUrl ||
    cookieJar.get("next-auth.callback-url")?.value ||
    cookieJar.get("__Secure-next-auth.callback-url")?.value;
  const safeCallbackUrl = getSafeCallbackUrl(rawCallbackUrl, "/");

  // 1. Authenticated session exists
  if (user) {
    if (user.status === "SUSPENDED") {
      redirect("/login?error=account_suspended");
    }

    const state = await authService.getIncompleteProfileState(user.id);
    if (!state) {
      redirect("/login");
    }

    // Completed accounts must never access unnecessary registration steps
    if (state.isAdmin) {
      redirect("/admin");
    }
    if (state.profileComplete) {
      if (state.role === "HOST" && (safeCallbackUrl === "/" || safeCallbackUrl === "/dashboard")) {
        redirect("/host/today");
      }
      redirect(safeCallbackUrl === "/dashboard" ? "/" : safeCallbackUrl);
    }

    const props: FinishSigningUpProps = {
      mode: "INCOMPLETE_PROFILE",
      callbackUrl: safeCallbackUrl,
      missingFields: state.missingFields,
      prefill: state.prefill,
    };
    return <FinishSigningUpClient {...props} />;
  }

  // 2. Unauthenticated flow must present a valid server-signed pending auth token
  const rawToken = params?.token || cookieJar.get(PENDING_AUTH_COOKIE_NAME)?.value || "";
  if (!rawToken) {
    redirect(`/login${safeCallbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(safeCallbackUrl)}` : ""}`);
  }

  const pending = await verifyPendingAuthToken(rawToken);
  if (!pending) {
    redirect("/login?error=session_expired");
  }

  if (pending.kind === "PENDING_ACCOUNT_LINK") {
    const resolvedCallback =
      pending.callbackUrl && pending.callbackUrl !== "/"
        ? getSafeCallbackUrl(pending.callbackUrl, "/")
        : safeCallbackUrl;
    return (
      <FinishSigningUpClient
        mode="LINK_ACCOUNT"
        token={rawToken}
        callbackUrl={resolvedCallback}
        linkInfo={{
          existingEmail: pending.existingEmail,
          provider: pending.oauthAccount.provider,
          hasPassword: pending.hasPassword,
        }}
      />
    );
  }

  if (pending.kind === "PENDING_SIGNUP") {
    const resolvedCallback =
      pending.callbackUrl && pending.callbackUrl !== "/"
        ? getSafeCallbackUrl(pending.callbackUrl, "/")
        : safeCallbackUrl;

    return (
      <FinishSigningUpClient
        mode="FINISH_SIGNUP"
        token={rawToken}
        authMethod={pending.method}
        providerName={pending.oauthAccount?.provider}
        callbackUrl={resolvedCallback}
        missingFields={["name", "birthDate", ...(pending.verifiedEmail ? [] : ["email"]), ...(pending.verifiedPhone ? [] : ["phone"])]}
        prefill={{
          firstName: pending.prefill?.firstName ?? "",
          lastName: pending.prefill?.lastName ?? "",
          email: pending.verifiedEmail ?? pending.prefill?.email ?? "",
          phone: pending.verifiedPhone ?? pending.prefill?.phone ?? "",
          birthDate: "",
          emailVerified: Boolean(pending.verifiedEmail),
          phoneVerified: Boolean(pending.verifiedPhone),
        }}
      />
    );
  }

  redirect("/login");
}

