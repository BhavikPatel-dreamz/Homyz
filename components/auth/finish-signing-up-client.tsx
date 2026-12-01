"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { AppHeader } from "@/components/dashboard/app-header";
import { AuthHeading } from "@/components/auth/auth-heading";
import { AuthHeroImage } from "@/components/auth/auth-hero-image";
import { Footer } from "@/components/dashboard/footer";
import { Alert, Button } from "@/components/ui";
import { authFieldErrorClass, authInputClass, authLabelClass } from "@/components/auth/auth-form.styles";
import { COUNTRY_CODES, getCountryByCallingCode } from "@/lib/auth/country-codes";
import { isValidE164Phone, normalizePhone } from "@/lib/auth/normalization";
import { getSafeCallbackUrl } from "@/lib/auth/redirect";

export interface FinishSigningUpProps {
  mode: "FINISH_SIGNUP" | "INCOMPLETE_PROFILE" | "LINK_ACCOUNT";
  token?: string;
  authMethod?: "phone" | "email" | "oauth";
  providerName?: string;
  callbackUrl?: string;
  missingFields?: string[];
  prefill?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    birthDate: string;
    emailVerified: boolean;
    phoneVerified: boolean;
  };
  linkInfo?: {
    existingEmail: string;
    provider: string;
    hasPassword: boolean;
  };
}

function splitPhoneForInputs(e164: string): { code: string; local: string } {
  if (!e164) return { code: "+39", local: "" };
  const clean = normalizePhone(e164);
  const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  const matched = sorted.find((c) => clean.startsWith(c.code));
  if (matched) {
    return { code: matched.code, local: clean.slice(matched.code.length) };
  }
  return { code: "+39", local: clean.replace(/^\+/, "") };
}

function formatProviderDisplayName(provider?: string): string {
  if (!provider) return "Social";
  const lower = provider.toLowerCase();
  if (lower === "google") return "Google";
  if (lower === "apple") return "Apple";
  if (lower === "facebook") return "Facebook";
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

export function FinishSigningUpClient({
  mode,
  token,
  authMethod,
  providerName,
  callbackUrl = "/",
  missingFields = [],
  prefill,
  linkInfo,
}: FinishSigningUpProps) {
  const router = useRouter();
  const { update } = useSession();
  const safeCallback = getSafeCallbackUrl(callbackUrl, "/");

  const initialPhone = splitPhoneForInputs(prefill?.phone ?? "");

  const [firstName, setFirstName] = useState(prefill?.firstName ?? "");
  const [lastName, setLastName] = useState(prefill?.lastName ?? "");
  const [birthDate, setBirthDate] = useState(prefill?.birthDate ?? "");
  const [email, setEmail] = useState(prefill?.email ?? "");
  const [countryCode, setCountryCode] = useState(initialPhone.code);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone.local);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  // Account linking state
  const [linkMethod, setLinkMethod] = useState<"PASSWORD" | "EMAIL_OTP">(
    linkInfo?.hasPassword ? "PASSWORD" : "EMAIL_OTP",
  );
  const [linkPassword, setLinkPassword] = useState("");
  const [linkOtpSent, setLinkOtpSent] = useState(false);
  const [linkOtpCode, setLinkOtpCode] = useState("");
  const [linkOtpNotice, setLinkOtpNotice] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const isEmailLocked = Boolean(prefill?.emailVerified && prefill?.email);
  const isPhoneLocked = Boolean(prefill?.phoneVerified && prefill?.phone);
  const selectedCountry = getCountryByCallingCode(countryCode);
  const cleanPhoneDigits = phoneNumber.replace(/\D/g, "");

  async function finalizeAuthenticatedRedirect(signInToken?: string, overrideDest?: string) {
    if (signInToken) {
      const signInRes = await signIn("credentials", {
        verifiedAuthToken: signInToken,
        redirect: false,
      });
      if (!signInRes || signInRes.error) {
        throw new Error(signInRes?.error || "Could not finalize your session. Please log in.");
      }
    }
    const refreshed = await update();
    const role = (refreshed as { user?: { role?: string; adminRoleSlug?: string | null } } | null)?.user?.role;
    const adminSlug = (refreshed as { user?: { adminRoleSlug?: string | null } } | null)?.user?.adminRoleSlug;

    let dest = overrideDest || safeCallback;
    if (role === "ADMIN" || adminSlug) {
      dest = "/admin";
    } else if (role === "HOST" && (dest === "/" || dest === "/dashboard")) {
      dest = "/host/today";
    } else if (dest === "/dashboard") {
      dest = "/";
    }
    router.push(dest);
    router.refresh();
  }

  function handleSignupSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const nextErrors: Record<string, string> = {};

    if (!firstName.trim()) nextErrors.firstName = "First name is required.";
    if (!lastName.trim()) nextErrors.lastName = "Last name is required.";
    if (!birthDate) {
      nextErrors.birthDate = "Date of birth is required.";
    }
    if (!isEmailLocked) {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        nextErrors.email = "Enter a valid email address.";
      }
    }
    if (!isPhoneLocked) {
      const minLen = selectedCountry?.minLength ?? 7;
      const maxLen = selectedCountry?.maxLength ?? 15;
      if (!cleanPhoneDigits) {
        nextErrors.phone = "Mobile number is required.";
      } else if (cleanPhoneDigits.length < minLen || cleanPhoneDigits.length > maxLen) {
        nextErrors.phone = `Enter a valid ${selectedCountry?.name || "mobile"} number (${minLen}–${maxLen} digits).`;
      } else if (!isValidE164Phone(normalizePhone(`${countryCode}${cleanPhoneDigits}`))) {
        nextErrors.phone = "Enter a valid international phone number.";
      }
    }
    if (password && password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters long.";
    }
    if (!acceptedTerms) {
      nextErrors.acceptedTerms = "You must agree to the Terms of Service and Privacy Policy.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(Object.values(nextErrors)[0]);
      return;
    }

    setFieldErrors({});
    startTransition(async () => {
      try {
        const finalPhone = isPhoneLocked
          ? prefill?.phone
          : normalizePhone(`${countryCode}${cleanPhoneDigits}`);
        const finalEmail = isEmailLocked ? prefill?.email : email.trim().toLowerCase();

        const res = await fetch("/api/v1/auth/finish-signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(token ? { token } : {}),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            birthDate,
            ...(finalEmail ? { email: finalEmail } : {}),
            ...(finalPhone ? { phone: finalPhone } : {}),
            ...(password ? { password } : {}),
            acceptedTerms: true,
            marketingOptIn,
          }),
        });

        const payload = await res.json();
        if (!res.ok || !payload.success) {
          const msg = payload.error?.message || "Could not complete registration. Please check your details.";
          setError(msg);
          if (payload.error?.details && Array.isArray(payload.error.details)) {
            const mapped: Record<string, string> = {};
            for (const issue of payload.error.details as Array<{ path?: string; message?: string }>) {
              if (issue.path && issue.message) mapped[issue.path] = issue.message;
            }
            setFieldErrors(mapped);
          }
          return;
        }

        await finalizeAuthenticatedRedirect(payload.data?.signInToken, payload.data?.callbackUrl);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unable to finish signing up. Please try again.";
        setError(message);
      }
    });
  }

  function handleSendLinkOtp() {
    if (!linkInfo?.existingEmail) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/v1/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: linkInfo.existingEmail,
            channel: "EMAIL",
            purpose: "LOGIN",
            unified: true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error?.message || "Could not send verification code.");
          return;
        }
        setLinkOtpSent(true);
        const devCode = data.data?.devCode;
        setLinkOtpNotice(
          devCode
            ? `Verification code sent to ${linkInfo.existingEmail}. Code: ${devCode}`
            : `Verification code sent to ${linkInfo.existingEmail}.`,
        );
      } catch {
        setError("Unable to send verification code. Please try again.");
      }
    });
  }

  function handleVerifyAccountLink(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/v1/auth/link-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            method: linkMethod,
            ...(linkMethod === "PASSWORD" ? { password: linkPassword } : { code: linkOtpCode.trim() }),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error?.message || "Identity verification failed. Please check and try again.");
          return;
        }
        await finalizeAuthenticatedRedirect(data.data?.signInToken, data.data?.callbackUrl);
      } catch {
        setError("Account linking failed. Please try again.");
      }
    });
  }

  const subtitleText =
    mode === "INCOMPLETE_PROFILE"
      ? "Just a few required details remaining before you continue."
      : providerName
        ? `Your ${formatProviderDisplayName(providerName)} account is verified. Complete your details to join Homyz.`
        : authMethod === "email"
          ? "Your email is verified. Complete your details to create your Homyz account."
          : "Your phone number is verified. Complete your details to create your Homyz account.";

  return (
    <div className="account-page flex min-h-screen w-full flex-col overflow-x-hidden bg-white font-sans text-[#1F1F1F]">
      <AppHeader />

      <main className="flex w-full flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-16">
        <div className="mx-auto flex w-full max-w-[1318px] flex-col items-start justify-between gap-8 lg:flex-row lg:gap-8 xl:gap-[56px]">
          {/* Left Column */}
          <div className="left-column mx-auto flex w-full max-w-[538px] flex-col lg:mx-0 lg:w-1/2 lg:max-w-none lg:pt-2.5 xl:w-[643px]">
            <AuthHeading
              title={mode === "LINK_ACCOUNT" ? "Verify & link account" : "Finish signing up"}
              onBack={() => router.push("/login")}
            />

            <p className="mb-4 pl-0 font-['Poppins'] text-sm font-normal leading-relaxed text-[#727272] sm:mb-6 sm:pl-13.5 sm:text-base">
              {mode === "LINK_ACCOUNT" && linkInfo
                ? `An existing Homyz account matches ${linkInfo.existingEmail}. Verify ownership before linking ${formatProviderDisplayName(linkInfo.provider)}.`
                : subtitleText}
            </p>

            {error && (
              <div className="mb-4 pl-0 lg:pl-13.5">
                <Alert tone="error">{error}</Alert>
              </div>
            )}

            <div className="flex w-full max-w-[538px] flex-col gap-5 pl-0 lg:pl-13.5">
              {mode === "LINK_ACCOUNT" && linkInfo ? (
                <form onSubmit={handleVerifyAccountLink} className="flex flex-col gap-4" noValidate>
                  {linkOtpNotice && (
                    <div className="rounded-xl border border-amber-300 bg-[#FEF9EC] p-3.5 text-xs font-medium text-amber-950">
                      {linkOtpNotice}
                    </div>
                  )}

                  {linkMethod === "PASSWORD" ? (
                    <div className="flex flex-col gap-2">
                      <label className={authLabelClass}>Account password *</label>
                      <input
                        type="password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="Enter your Homyz password"
                        required
                        className={authInputClass}
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {!linkOtpSent ? (
                        <Button
                          type="button"
                          onClick={handleSendLinkOtp}
                          disabled={pending}
                          fullWidth
                          isLoading={pending}
                          className="auth-action-button"
                        >
                          Send verification code to {linkInfo.existingEmail}
                        </Button>
                      ) : (
                        <div className="flex flex-col gap-2">
                          <label className={authLabelClass}>Verification code *</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={linkOtpCode}
                            onChange={(e) => setLinkOtpCode(e.target.value.replace(/\D/g, ""))}
                            placeholder="123456"
                            required
                            className="h-[56px] w-full rounded-[8px] border border-[#727272] bg-white px-4 text-center font-mono text-lg tracking-widest text-[#1F1F1F] outline-none focus:border-[#1F1F1F]"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {(linkMethod === "EMAIL_OTP" ? linkOtpSent : true) && (
                    <Button
                      type="submit"
                      disabled={pending || (linkMethod === "PASSWORD" ? !linkPassword : linkOtpCode.length < 6)}
                      fullWidth
                      isLoading={pending}
                      className="auth-action-button"
                    >
                      Verify and link account
                    </Button>
                  )}

                  {linkInfo.hasPassword && (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setLinkMethod(linkMethod === "PASSWORD" ? "EMAIL_OTP" : "PASSWORD");
                      }}
                      className="text-left text-sm font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
                    >
                      {linkMethod === "PASSWORD"
                        ? "Verify using email code instead"
                        : "Verify using account password instead"}
                    </button>
                  )}
                </form>
              ) : (
                <form onSubmit={handleSignupSubmit} className="flex flex-col gap-4" noValidate>
                  {/* Legal name: First & Last */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="finish-first-name" className={authLabelClass}>
                        First name *
                      </label>
                      <input
                        id="finish-first-name"
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name on ID"
                        required
                        className={authInputClass}
                      />
                      {fieldErrors.firstName && <p className={authFieldErrorClass}>{fieldErrors.firstName}</p>}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="finish-last-name" className={authLabelClass}>
                        Last name *
                      </label>
                      <input
                        id="finish-last-name"
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name on ID"
                        required
                        className={authInputClass}
                      />
                      {fieldErrors.lastName && <p className={authFieldErrorClass}>{fieldErrors.lastName}</p>}
                    </div>
                  </div>
                  <p className="-mt-2 text-xs font-normal text-[#727272]">
                    Make sure this matches the name on your government ID.
                  </p>

                  {/* Date of birth */}
                  {(missingFields.length === 0 || missingFields.includes("birthDate")) && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="finish-birth-date" className={authLabelClass}>
                        Date of birth *
                      </label>
                      <input
                        id="finish-birth-date"
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        required
                        className={authInputClass}
                      />
                      <p className="text-xs font-normal text-[#727272]">
                        To sign up, you need to be at least 18. Your birthday won’t be shared with other Homyz users.
                      </p>
                      {fieldErrors.birthDate && <p className={authFieldErrorClass}>{fieldErrors.birthDate}</p>}
                    </div>
                  )}

                  {/* Email */}
                  {(missingFields.length === 0 || missingFields.includes("email") || isEmailLocked) && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="finish-email" className={authLabelClass}>
                          Email *
                        </label>
                        {isEmailLocked && (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                            Verified
                          </span>
                        )}
                      </div>
                      <input
                        id="finish-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        readOnly={isEmailLocked}
                        placeholder="name@example.com"
                        required={!isEmailLocked}
                        className={`${authInputClass} ${isEmailLocked ? "bg-zinc-50 text-[#727272] cursor-not-allowed" : ""}`}
                      />
                      {fieldErrors.email && <p className={authFieldErrorClass}>{fieldErrors.email}</p>}
                    </div>
                  )}

                  {/* Mobile Phone */}
                  {(missingFields.length === 0 || missingFields.includes("phone") || isPhoneLocked) && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="finish-phone" className={authLabelClass}>
                          Phone number *
                        </label>
                        {isPhoneLocked && (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                            Verified
                          </span>
                        )}
                      </div>
                      {isPhoneLocked ? (
                        <input
                          id="finish-phone"
                          type="tel"
                          value={prefill?.phone ?? ""}
                          readOnly
                          className={`${authInputClass} bg-zinc-50 text-[#727272] cursor-not-allowed`}
                        />
                      ) : (
                        <div className="flex flex-col gap-3 sm:flex-row">
                          <div className="relative h-[56px] w-full shrink-0 sm:w-[171px]">
                            <select
                              value={countryCode}
                              onChange={(e) => setCountryCode(e.target.value)}
                              aria-label="Country code"
                              className="h-full w-full cursor-pointer appearance-none rounded-[8px] border border-[#727272] bg-white px-4 pr-10 font-['Poppins'] text-base text-[#1F1F1F] outline-none transition-colors focus:border-[#1F1F1F]"
                            >
                              {COUNTRY_CODES.map((c, idx) => (
                                <option key={`${c.iso2}-${c.code}-${idx}`} value={c.code}>
                                  {c.flag} {c.name} ({c.code})
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            id="finish-phone"
                            type="tel"
                            inputMode="numeric"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ""))}
                            placeholder={selectedCountry?.placeholder ?? "5XX XXX XXX"}
                            required
                            className={`${authInputClass} flex-1`}
                          />
                        </div>
                      )}
                      {fieldErrors.phone && <p className={authFieldErrorClass}>{fieldErrors.phone}</p>}
                    </div>
                  )}

                  {/* Optional Password for Email Signup */}
                  {mode === "FINISH_SIGNUP" && authMethod === "email" && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="finish-password" className={authLabelClass}>
                        Password (optional)
                      </label>
                      <div className="relative h-[56px]">
                        <input
                          id="finish-password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="At least 8 characters"
                          className={`${authInputClass} pr-16`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#727272] hover:text-[#1F1F1F] cursor-pointer"
                        >
                          {showPassword ? "Hide" : "Show"}
                        </button>
                      </div>
                      {fieldErrors.password && <p className={authFieldErrorClass}>{fieldErrors.password}</p>}
                    </div>
                  )}

                  {/* Consent */}
                  <div className="space-y-3 pt-1">
                    <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#727272]">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 size-4 shrink-0 rounded border-zinc-400 accent-[#1F1F1F]"
                      />
                      <span>
                        I agree to Homyz’s{" "}
                        <span className="font-medium text-[#1F1F1F] underline">Terms of Service</span>,{" "}
                        <span className="font-medium text-[#1F1F1F] underline">Payments Terms</span>, and acknowledge the{" "}
                        <span className="font-medium text-[#1F1F1F] underline">Privacy Policy</span>.
                      </span>
                    </label>
                    {fieldErrors.acceptedTerms && (
                      <p className={authFieldErrorClass}>{fieldErrors.acceptedTerms}</p>
                    )}

                    <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#727272]">
                      <input
                        type="checkbox"
                        checked={marketingOptIn}
                        onChange={(e) => setMarketingOptIn(e.target.checked)}
                        className="mt-0.5 size-4 shrink-0 rounded border-zinc-400 accent-[#1F1F1F]"
                      />
                      <span>
                        I want to receive promotions, stay inspiration, and product updates from Homyz (optional).
                      </span>
                    </label>
                  </div>

                  <Button
                    type="submit"
                    disabled={pending}
                    fullWidth
                    isLoading={pending}
                    loadingText="Creating your account..."
                    className="auth-action-button mt-2"
                  >
                    Agree and continue
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Right Column */}
          <AuthHeroImage />
        </div>
      </main>

      <Footer />
    </div>
  );
}
