"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn, getSession } from "next-auth/react";
import { useState, useEffect, useTransition, type FormEvent } from "react";
import { Alert, Button } from "../ui";
import { AppHeader } from "@/components/dashboard/app-header";
import { AuthDivider } from "@/components/auth/auth-divider";
import { AuthHeading } from "@/components/auth/auth-heading";
import { AuthHeroImage } from "@/components/auth/auth-hero-image";
import { AuthMethodToggle } from "@/components/auth/auth-method-toggle";
import { SocialLoginButtons } from "@/components/auth/social-login-buttons";
import { Footer } from "@/components/dashboard/footer";

import type {
  AuthMethod,
  AuthProviders,
  CoHostInvitationContact,
  SocialProvider,
} from "@/components/auth/auth-form.types";

import { authFieldErrorClass, authInputClass, authLabelClass } from "@/components/auth/auth-form.styles";
import { getSafeCallbackUrl } from "@/lib/auth/redirect";
import {
  COUNTRY_CODES,
  getCountryByCallingCode,
  splitPhoneForInputs,
} from "@/lib/auth/country-codes";
import { isValidE164Phone, normalizePhone } from "@/lib/auth/normalization";
import { useLanguage } from "@/lib/i18n/language-context";

export interface HomyzAuthFormProps {
  initialMode?: "login" | "signup";
  initialInputMethod?: "phone" | "email";
  callbackUrl?: string;
  initialError?: string;
  providers?: AuthProviders;
  lockedInvitationContact?: CoHostInvitationContact | null;
}

export function HomyzAuthForm({
  initialInputMethod,
  callbackUrl = "/",
  initialError,
  providers = {},
  lockedInvitationContact = null,
}: HomyzAuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();

  const isLockedEmail = lockedInvitationContact?.channel === "email";
  const isLockedPhone = lockedInvitationContact?.channel === "phone";
  const isContactLocked = isLockedEmail || isLockedPhone;
  const lockedPhoneParts = splitPhoneForInputs(isLockedPhone ? lockedInvitationContact.phone : "");

  const searchParamMethod = searchParams?.get("method");
  const referralCode = searchParams?.get("ref")?.trim().toUpperCase() || undefined;
  const hostReferralCode = searchParams?.get("hostRef")?.trim().toUpperCase() || undefined;
  const effectiveInitialMethod: AuthMethod = isLockedEmail
    ? "email"
    : isLockedPhone
      ? "phone"
      : initialInputMethod || (searchParamMethod === "email" ? "email" : "phone");

  const [methodOverride, setMethodOverride] = useState<AuthMethod | null>(null);
  const inputMethod: AuthMethod = isLockedEmail
    ? "email"
    : isLockedPhone
      ? "phone"
      : methodOverride ?? effectiveInitialMethod;

  // Phone OTP states
  const [countryCode, setCountryCode] = useState(
    isLockedPhone ? lockedPhoneParts.code : "+39",
  );
  const [phoneNumber, setPhoneNumber] = useState(
    isLockedPhone ? lockedPhoneParts.local : "",
  );
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);

  // Email unified states (OTP-first + optional Password mode)
  const [email, setEmail] = useState(
    isLockedEmail ? lockedInvitationContact.email : "",
  );
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [usePasswordLogin, setUsePasswordLogin] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");

  // Shared OTP code & resend cooldown
  const [otpCode, setOtpCode] = useState("");
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  const [error, setError] = useState<string | null>(initialError || null);
  const [pending, startTransition] = useTransition();
  const [socialPendingProvider, setSocialPendingProvider] = useState<SocialProvider | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const isBusy = pending || socialPendingProvider !== null;

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const cleanPhoneDigits = phoneNumber.replace(/\D/g, "");
  const selectedPhoneCountry = getCountryByCallingCode(countryCode);
  const minPhoneLen = selectedPhoneCountry?.minLength || 7;
  const maxPhoneLen = selectedPhoneCountry?.maxLength || 15;
  const normalizedPhoneInput = isLockedPhone
    ? lockedInvitationContact.phone
    : cleanPhoneDigits
      ? normalizePhone(`${countryCode}${cleanPhoneDigits}`)
      : "";
  const isPhoneValid = isLockedPhone
    ? isValidE164Phone(lockedInvitationContact.phone)
    : cleanPhoneDigits.length >= minPhoneLen &&
      cleanPhoneDigits.length <= maxPhoneLen &&
      isValidE164Phone(normalizedPhoneInput);

  const effectiveEmail = isLockedEmail
    ? lockedInvitationContact.email
    : email.trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail);
  const targetCallbackUrl = getSafeCallbackUrl(callbackUrl, "/");

  const getPostAuthDestination = (session: Awaited<ReturnType<typeof getSession>>) => {
    if (session?.user?.role === "ADMIN" || session?.user?.adminRoleSlug) {
      return "/admin";
    }
    if (session?.user?.profileComplete === false) {
      const qs = new URLSearchParams();
      if (targetCallbackUrl && targetCallbackUrl !== "/") qs.set("callbackUrl", targetCallbackUrl);
      return `/finish-signing-up${qs.toString() ? `?${qs.toString()}` : ""}`;
    }
    if (session?.user?.role === "HOST" && (targetCallbackUrl === "/" || targetCallbackUrl === "/dashboard")) {
      return "/host/today";
    }
    return targetCallbackUrl === "/dashboard" ? "/" : targetCallbackUrl;
  };

  async function finalizeSessionAndRedirect(signInToken: string, redirectTo?: string) {
    const res = await signIn("credentials", {
      verifiedAuthToken: signInToken,
      redirect: false,
    });
    if (!res || res.error) {
      setError(res?.error || t("auth_err_establish_session", "Could not establish session. Please try again."));
      return;
    }
    const session = await getSession();
    const dest = redirectTo && redirectTo.startsWith("/finish-signing-up")
      ? redirectTo
      : getPostAuthDestination(session);
    window.location.assign(dest);
  }

  async function requestUnifiedOtp(identifier: string, channel: "SMS" | "EMAIL") {
    const res = await fetch("/api/v1/auth/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier,
        channel,
        purpose: "LOGIN",
        unified: true,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      setError(data.error?.message || t("auth_err_send_otp", "Failed to send verification code. Please try again."));
      return false;
    }

    const cooldown = typeof data.data?.cooldownSeconds === "number" ? data.data.cooldownSeconds : 60;
    setResendSeconds(cooldown);

    const devCode = data.data?.devCode;
    setOtpMessage(
      devCode
        ? t(
            "auth_otp_sent_dev",
            { identifier, code: devCode },
            "Verification code sent to {identifier}. Verification code: {code}",
          )
        : t(
            "auth_otp_sent_prompt",
            { identifier },
            "Enter the 6-digit verification code sent to {identifier}.",
          ),
    );
    return true;
  }

  async function handleSocialLogin(providerName: SocialProvider) {
    if (isBusy) return;
    setError(null);

    const providerLabel =
      providerName === "google"
        ? t("auth_provider_google", "Google")
        : providerName === "apple"
          ? t("auth_provider_apple", "Apple")
          : t("auth_provider_facebook", "Facebook");

    if (providers[providerName] === false && !providers.demoSocialEnabled) {
      setError(
        t(
          "auth_err_provider_not_configured",
          { provider: providerLabel },
          "{provider} sign-in is not configured in this environment. Please continue with phone or email.",
        ),
      );
      return;
    }

    setSocialPendingProvider(providerName);
    try {
      if (providers.demoSocialEnabled && providers[providerName] === false) {
        const demoRes = await signIn("credentials", {
          provider: providerName,
          redirect: false,
        });
        if (demoRes?.ok) {
          window.location.assign(getPostAuthDestination(await getSession()));
          return;
        }
        setError(
          t(
            "auth_err_provider_auth_failed",
            { provider: providerLabel },
            "Failed to authenticate with {provider}.",
          ),
        );
        return;
      }

      await signIn(providerName, { callbackUrl: targetCallbackUrl });
    } catch {
      setError(
        t(
          "auth_err_provider_start_failed",
          { provider: providerLabel },
          "Unable to start {provider} sign-in. Please try again.",
        ),
      );
    } finally {
      // Navigation normally replaces this page. Resetting here also recovers
      // from a blocked popup, network error, or cancelled provider launch.
      setSocialPendingProvider(null);
    }
  }

  async function handlePhoneSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    setError(null);

    if (!cleanPhoneDigits) {
      setError(t("auth_err_phone_required_digits", "Phone number is required. Only digits are allowed."));
      return;
    }

    if (!isPhoneValid) {
      setError(
        t(
          "auth_err_phone_invalid_country",
          {
            country: selectedPhoneCountry?.name || t("auth_selected_country_fallback", "the selected country"),
            min: minPhoneLen,
            max: maxPhoneLen,
            example: selectedPhoneCountry?.placeholder || "5XX XXX XXX",
          },
          "Please enter a valid phone number for {country} ({min}–{max} digits, e.g. {example}).",
        ),
      );
      return;
    }

    if (!phoneOtpSent) {
      startTransition(async () => {
        try {
          const ok = await requestUnifiedOtp(normalizedPhoneInput, "SMS");
          if (ok) setPhoneOtpSent(true);
        } catch {
          setError(t("auth_err_unable_connect", "Unable to connect. Please check your internet connection and try again."));
        }
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await fetch("/api/v1/auth/unified/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: normalizedPhoneInput,
            code: otpCode.trim(),
            channel: "SMS",
            callbackUrl: targetCallbackUrl,
            ...(referralCode ? { referralCode } : {}),
            ...(hostReferralCode ? { hostReferralCode } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error?.message || t("auth_err_invalid_otp", "Invalid verification code. Please try again."));
          return;
        }

        const outcome = data.data?.outcome;
        if (outcome === "FINISH_SIGNUP") {
          router.push(data.data.redirectTo || "/finish-signing-up");
          return;
        }
        await finalizeSessionAndRedirect(data.data.signInToken, data.data.redirectTo);
      } catch {
        setError(t("auth_err_verification_failed", "Verification failed. Please try again."));
      }
    });
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    setError(null);
    setFieldErrors({});

    const trimmedEmail = isLockedEmail
      ? lockedInvitationContact.email
      : email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = t("auth_err_email_invalid", "Please enter a valid email address (e.g. name@example.com).");
      setFieldErrors({ email: msg });
      setError(msg);
      return;
    }

    if (usePasswordLogin) {
      if (!password) {
        const pwdReq = t("auth_err_password_required", "Password is required.");
        setFieldErrors({ password: pwdReq });
        setError(pwdReq);
        return;
      }

      if (twoFactorRequired) {
        if (useRecoveryCode && !recoveryCode.trim()) {
          setError(t("auth_err_recovery_required", "Enter one of your single-use recovery codes."));
          return;
        }
        if (!useRecoveryCode && twoFactorCode.replace(/\s+/g, "").length !== 6) {
          setError(t("auth_err_2fa_code_invalid", "Enter the 6-digit code from your authenticator app."));
          return;
        }
      }

      startTransition(async () => {
        const res = await signIn("credentials", {
          email: trimmedEmail,
          password,
          ...(twoFactorRequired && !useRecoveryCode ? { totpCode: twoFactorCode.trim() } : {}),
          ...(twoFactorRequired && useRecoveryCode ? { recoveryCode: recoveryCode.trim() } : {}),
          redirect: false,
        });

        if (!res || res.error) {
          if (res?.error === "TWO_FACTOR_REQUIRED") {
            setTwoFactorRequired(true);
            setError(null);
            return;
          }
          const msg =
            res?.error && res.error !== "CredentialsSignin" && res.error !== "Error"
              ? res.error
              : t(
                  "auth_err_invalid_credentials",
                  "Incorrect email or password. Please check your credentials and try again.",
                );
          setError(msg);
          if (!twoFactorRequired) {
            setFieldErrors({
              password: t("auth_err_invalid_credentials_short", "Incorrect email or password"),
            });
          }
          return;
        }

        const session = await getSession();
        window.location.assign(getPostAuthDestination(session));
      });
      return;
    }

    if (!emailOtpSent) {
      startTransition(async () => {
        try {
          const ok = await requestUnifiedOtp(trimmedEmail, "EMAIL");
          if (ok) setEmailOtpSent(true);
        } catch {
          setError(t("auth_finish_err_send_otp_retry", "Unable to send verification code. Please try again."));
        }
      });
      return;
    }

    startTransition(async () => {
      try {
        const res = await fetch("/api/v1/auth/unified/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: trimmedEmail,
            code: otpCode.trim(),
            channel: "EMAIL",
            callbackUrl: targetCallbackUrl,
            ...(referralCode ? { referralCode } : {}),
            ...(hostReferralCode ? { hostReferralCode } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setError(data.error?.message || t("auth_err_invalid_otp", "Invalid verification code. Please try again."));
          return;
        }

        const outcome = data.data?.outcome;
        if (outcome === "FINISH_SIGNUP") {
          router.push(data.data.redirectTo || "/finish-signing-up");
          return;
        }
        await finalizeSessionAndRedirect(data.data.signInToken, data.data.redirectTo);
      } catch {
        setError(t("auth_err_verification_failed", "Verification failed. Please try again."));
      }
    });
  }

  return (
    <div className="account-page min-h-screen flex flex-col bg-white text-[#1F1F1F] font-sans selection:bg-amber-100 overflow-x-hidden w-full">
      <AppHeader />

      <main className="flex-1 w-full flex items-center justify-center py-6 sm:py-8 lg:py-22.5 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-[1318px] flex flex-col lg:flex-row items-start justify-between gap-8 lg:gap-8 xl:gap-[56px] mx-auto">
          {/* Left Column: Unified Log in or Sign up */}
          <div className="left-column lg:pt-2.5 w-full max-w-[538px] lg:max-w-none lg:w-1/2 xl:w-[643px] flex flex-col mx-auto lg:mx-0">
            <AuthHeading
              title={
                phoneOtpSent
                  ? t("auth_confirm_number_title", "Confirm your number")
                  : emailOtpSent && !usePasswordLogin
                    ? t("auth_confirm_email_title", "Confirm your email")
                    : t("auth_login_or_signup", "Log in or sign up")
              }
              onBack={() => {
                setError(null);
                if (phoneOtpSent) {
                  setPhoneOtpSent(false);
                  setOtpCode("");
                } else if (emailOtpSent) {
                  setEmailOtpSent(false);
                  setUsePasswordLogin(false);
                  setOtpCode("");
                } else if (inputMethod === "email" && !isContactLocked) {
                  setMethodOverride("phone");
                } else {
                  router.back();
                }
              }}
            />

            <div className="pl-0 sm:pl-13.5 mb-2 sm:mb-4 lg:mb-6 font-['Poppins'] font-normal text-sm sm:text-[17px] lg:text-lg leading-relaxed text-[#727272]">
              {phoneOtpSent || (emailOtpSent && !usePasswordLogin)
                ? t("auth_otp_subtitle", "Enter the 6-digit code to continue. We’ll sign you in or set up your account.")
                : t("auth_welcome_subtitle", "Welcome to Homyz — enter your details to sign in or create an account.")}
            </div>

            <AuthHeroImage
              mobile
              src={inputMethod === "email" ? "/images/auth-traveler-street.jpg" : undefined}
              alt={inputMethod === "email" ? t("auth_hero_email_alt", "Traveler carrying a backpack on a city street") : undefined}
            />

            {error && (
              <div className="mb-4 pl-0 sm:pl-13.5 flex flex-col gap-2.5">
                <Alert tone="error">{error}</Alert>
              </div>
            )}

            <div className="w-full max-w-[538px] pl-0 lg:pl-13.5 flex flex-col gap-5 lg:gap-6">
              {inputMethod === "phone" ? (
                /* ==================== UNIFIED PHONE FORM ==================== */
                <form onSubmit={handlePhoneSubmit} className="flex flex-col gap-4 lg:gap-5" suppressHydrationWarning>
                  {!phoneOtpSent ? (
                    <>
                      <div className="flex flex-col sm:flex-row gap-3.5 sm:gap-3 w-full">
                        <div className="flex flex-col gap-1.5 sm:gap-2 w-full sm:w-[171px] shrink-0">
                          <label className="font-['Poppins'] font-medium text-base sm:text-lg leading-[24px] text-[#1F1F1F]">
                            {t("auth_country_code")} *
                          </label>
                          <div className="relative h-[56px]">
                            <select
                              value={countryCode}
                              disabled={isLockedPhone}
                              onChange={(e) => {
                                if (isLockedPhone) return;
                                setCountryCode(e.target.value);
                              }}
                              className={`w-full h-full appearance-none rounded-[8px] border border-[#727272] px-4 pr-10 font-['Poppins'] font-normal text-base sm:text-[16px] outline-none transition-colors ${
                                isLockedPhone
                                  ? "bg-zinc-50 text-[#727272] cursor-not-allowed"
                                  : "bg-white text-[#1F1F1F] focus:border-[#1F1F1F] cursor-pointer"
                              }`}
                            >
                              {isLockedPhone && !COUNTRY_CODES.some((c) => c.code === countryCode) && (
                                <option value={countryCode}>{countryCode}</option>
                              )}
                              {COUNTRY_CODES.map((c, idx) => (
                                <option key={`${c.iso2}-${c.code}-${idx}`} value={c.code}>
                                  {c.flag} {c.name} ({c.code})
                                </option>
                              ))}
                            </select>
                            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#1F1F1F]">
                              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="6 9 12 15 18 9" />
                              </svg>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5 sm:gap-2 flex-1 w-full min-w-0" suppressHydrationWarning>
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-['Poppins'] font-medium text-sm sm:text-lg leading-[23px] text-[#1F1F1F]">
                              {t("auth_phone_number")} *
                            </label>
                            {isLockedPhone && (
                              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-[#727272]">
                                {t("auth_locked_invite_badge", "Co-host invite")}
                              </span>
                            )}
                          </div>
                          <input
                            type="tel"
                            inputMode="numeric"
                            value={phoneNumber}
                            readOnly={isLockedPhone}
                            aria-readonly={isLockedPhone}
                            onChange={(e) => {
                              if (isLockedPhone) return;
                              setPhoneNumber(e.target.value.replace(/\D/g, ""));
                            }}
                            placeholder={selectedPhoneCountry?.placeholder || "5XX XXX XXX"}
                            required
                            suppressHydrationWarning
                            className={`w-full h-[56px] rounded-[8px] border border-[#727272] px-4 font-['Poppins'] font-normal text-base sm:text-[16px] placeholder:text-[#727272] outline-none transition-colors ${
                              isLockedPhone
                                ? "bg-zinc-50 text-[#727272] cursor-not-allowed"
                                : "bg-white text-[#1F1F1F] focus:border-[#1F1F1F]"
                            }`}
                          />
                        </div>
                      </div>

                      <p className="font-['Poppins'] font-normal text-sm leading-5.25 text-[#727272]">
                        {t("auth_sms_disclaimer")}{" "}
                        <Link href="/privacy" className="underline text-[#1F1F1F] hover:text-[#727272]">
                          {t("auth_privacy_policy")}
                        </Link>
                      </p>

                      <Button
                        type="submit"
                        disabled={isBusy || !isPhoneValid}
                        fullWidth
                        isLoading={pending}
                        loadingText={t("auth_sending_code", "Sending code...")}
                        className="auth-action-button"
                      >
                        {t("auth_continue", "Continue")}
                      </Button>
                    </>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {otpMessage && (
                        <div className="rounded-xl bg-[#FEF9EC] border border-amber-300 p-3.5 text-xs text-amber-950 font-medium">
                          {otpMessage}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-sm text-[#727272]">
                        <span>{t("auth_code_sent_to", "Code sent to")} <span className="font-medium text-[#1F1F1F]">{normalizedPhoneInput}</span></span>
                        {!isLockedPhone && (
                          <button
                            type="button"
                            onClick={() => {
                              setPhoneOtpSent(false);
                              setOtpCode("");
                              setError(null);
                            }}
                            className="font-medium text-[#1F1F1F] underline cursor-pointer"
                          >
                            {t("auth_change", "Change")}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="font-['Poppins'] font-medium text-sm sm:text-lg text-[#1F1F1F]">
                          {t("auth_enter_otp")} *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                          placeholder="123456"
                          required
                          className="w-full h-[56px] text-center tracking-widest text-lg font-mono rounded-[8px] border border-[#727272] bg-white p-4 text-[#1F1F1F] outline-none focus:border-[#1F1F1F]"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={isBusy || otpCode.length < 6}
                        fullWidth
                        isLoading={pending}
                        loadingText={t("auth_verifying", "Verifying...")}
                        className="auth-action-button"
                      >
                        {t("auth_continue", "Continue")}
                      </Button>
                      <div className="text-center text-sm text-[#727272]">
                        {resendSeconds > 0 ? (
                          <span>{t("auth_resend_code_in", { seconds: resendSeconds }, "Resend code in {seconds}s")}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startTransition(() => { void requestUnifiedOtp(normalizedPhoneInput, "SMS"); })}
                            className="font-medium text-[#1F1F1F] underline cursor-pointer disabled:opacity-50"
                          >
                            {t("auth_resend_code", "Resend code")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                /* ==================== UNIFIED EMAIL FORM ==================== */
                <form onSubmit={handleEmailSubmit} className="flex flex-col gap-4" noValidate suppressHydrationWarning>
                  <div className="flex flex-col gap-2" suppressHydrationWarning>
                    <div className="flex items-center justify-between">
                      <label className={authLabelClass}>
                        {t("auth_email_address")} *
                      </label>
                      {isLockedEmail ? (
                        <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-[#727272]">
                          {t("auth_locked_invite_badge", "Co-host invite")}
                        </span>
                      ) : (
                        (emailOtpSent || usePasswordLogin) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEmailOtpSent(false);
                              setUsePasswordLogin(false);
                              setTwoFactorRequired(false);
                              setTwoFactorCode("");
                              setRecoveryCode("");
                              setUseRecoveryCode(false);
                              setOtpCode("");
                              setPassword("");
                              setError(null);
                            }}
                            className="text-xs font-medium text-[#1F1F1F] underline cursor-pointer"
                          >
                            {t("auth_change", "Change")}
                          </button>
                        )
                      )}
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        if (isLockedEmail) return;
                        setEmail(e.target.value);
                        if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                        if (error) setError(null);
                      }}
                      readOnly={isLockedEmail || (emailOtpSent && !usePasswordLogin)}
                      aria-readonly={isLockedEmail}
                      placeholder={t("auth_email_placeholder", "emailexample@gmail.com")}
                      required
                      autoComplete="email"
                      suppressHydrationWarning
                      className={`${authInputClass} placeholder:text-[#1F1F1F]/50 ${
                        isLockedEmail
                          ? "bg-zinc-50 text-[#727272] cursor-not-allowed"
                          : emailOtpSent && !usePasswordLogin
                            ? "bg-zinc-50 text-[#727272]"
                            : ""
                      }`}
                    />
                    {fieldErrors.email && <p className={authFieldErrorClass}>{fieldErrors.email}</p>}
                  </div>

                  {emailOtpSent && !usePasswordLogin && (
                    <div className="flex flex-col gap-3">
                      {otpMessage && (
                        <div className="rounded-xl bg-[#FEF9EC] border border-amber-300 p-3.5 text-xs text-amber-950 font-medium">
                          {otpMessage}
                        </div>
                      )}
                      <div className="flex flex-col gap-2">
                        <label className={authLabelClass}>
                          {t("auth_verification_code", "Verification code")} *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                          placeholder="123456"
                          required
                          className="w-full h-[56px] text-center tracking-widest text-lg font-mono rounded-[8px] border border-[#727272] bg-white p-4 text-[#1F1F1F] outline-none focus:border-[#1F1F1F]"
                        />
                      </div>
                      <div className="flex items-center justify-between text-sm text-[#727272]">
                        {resendSeconds > 0 ? (
                          <span>{t("auth_resend_code_in", { seconds: resendSeconds }, "Resend code in {seconds}s")}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startTransition(() => { void requestUnifiedOtp(effectiveEmail, "EMAIL"); })}
                            className="font-medium text-[#1F1F1F] underline cursor-pointer"
                          >
                            {t("auth_resend_code", "Resend code")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setUsePasswordLogin(true);
                            setError(null);
                          }}
                          className="font-medium text-[#1F1F1F] underline cursor-pointer"
                        >
                          {t("auth_login_with_password", "Log in with password instead")}
                        </button>
                      </div>
                    </div>
                  )}

                  {usePasswordLogin && twoFactorRequired && (
                    <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                      <div>
                        <p className="text-sm font-medium text-zinc-900">
                          {t("auth_2fa_title", "Two-factor verification")}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-600">
                          {useRecoveryCode
                            ? t("auth_2fa_recovery_hint", "Enter one of your single-use recovery codes (e.g. XXXX-XXXX).")
                            : t("auth_2fa_totp_hint", "Enter the 6-digit code from your authenticator app.")}
                        </p>
                      </div>

                      {useRecoveryCode ? (
                        <input
                          type="text"
                          value={recoveryCode}
                          onChange={(e) => {
                            setRecoveryCode(e.target.value.toUpperCase());
                            if (error) setError(null);
                          }}
                          placeholder="XXXX-XXXX"
                          autoComplete="one-time-code"
                          autoFocus
                          className="h-12 w-full rounded-[8px] border border-[#727272] bg-white px-4 text-center font-mono text-base tracking-widest text-[#1F1F1F] outline-none focus:border-[#1F1F1F]"
                        />
                      ) : (
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={twoFactorCode}
                          onChange={(e) => {
                            setTwoFactorCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                            if (error) setError(null);
                          }}
                          placeholder="000000"
                          autoComplete="one-time-code"
                          autoFocus
                          className="h-12 w-full rounded-[8px] border border-[#727272] bg-white px-4 text-center font-mono text-xl tracking-[0.4em] text-[#1F1F1F] outline-none focus:border-[#1F1F1F]"
                        />
                      )}

                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setUseRecoveryCode((prev) => !prev);
                            setTwoFactorCode("");
                            setRecoveryCode("");
                            setError(null);
                          }}
                          className="font-medium text-[#1F1F1F] underline cursor-pointer"
                        >
                          {useRecoveryCode
                            ? t("auth_2fa_use_app_code", "Use authenticator code instead")
                            : t("auth_2fa_use_recovery_code", "Use a recovery code")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTwoFactorRequired(false);
                            setTwoFactorCode("");
                            setRecoveryCode("");
                            setUseRecoveryCode(false);
                            setError(null);
                          }}
                          className="text-zinc-600 hover:text-zinc-900 underline cursor-pointer"
                        >
                          {t("auth_2fa_back", "Back")}
                        </button>
                      </div>
                    </div>
                  )}

                  {usePasswordLogin && !twoFactorRequired && (
                    <div className="flex flex-col gap-2" suppressHydrationWarning>
                      <label className={authLabelClass}>
                        {t("auth_password")} *
                      </label>
                      <div className="relative h-[56px]" suppressHydrationWarning>
                        <input
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                            if (error) setError(null);
                          }}
                          placeholder="••••••••••••"
                          required
                          autoComplete="current-password"
                          suppressHydrationWarning
                          className="w-full h-full rounded-[8px] border border-[#727272] bg-white px-4 pr-12 font-['Poppins'] font-normal text-sm sm:text-[16px] text-[#1F1F1F] placeholder:text-[#1F1F1F]/50 outline-none focus:border-[#1F1F1F]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((isVisible) => !isVisible)}
                          className="absolute right-2 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-[#727272] transition-colors hover:text-[#1F1F1F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1F1F] cursor-pointer"
                          aria-label={
                            showPassword
                              ? t("auth_hide_password", "Hide password")
                              : t("auth_show_password", "Show password")
                          }
                          aria-pressed={showPassword}
                        >
                          {showPassword ? (
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              className="size-5"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 4.2A10.9 10.9 0 0112 4c5.1 0 9.3 3.3 10.8 8a11.6 11.6 0 01-4.2 5.8M6.2 6.2A11.5 11.5 0 001.2 12C2.7 16.7 6.9 20 12 20c1 0 2-.1 2.9-.4"
                              />
                            </svg>
                          ) : (
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              className="size-5"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"
                              />
                              <circle cx="12" cy="12" r="2.5" />
                            </svg>
                          )}
                        </button>
                      </div>
                      {fieldErrors.password && <p className={authFieldErrorClass}>{fieldErrors.password}</p>}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setUsePasswordLogin(false);
                            setError(null);
                          }}
                          className="text-xs sm:text-sm font-medium text-[#1F1F1F] underline cursor-pointer"
                        >
                          {t("auth_use_otp_instead", "Use verification code instead")}
                        </button>
                        <Link
                          href="/forgot-password"
                          className="font-['Poppins'] text-xs sm:text-sm text-[#1F1F1F] hover:underline font-normal cursor-pointer"
                        >
                          {t("auth_forgot_password")}
                        </Link>
                      </div>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={
                      isBusy ||
                      !isValidEmail ||
                      (usePasswordLogin && !password) ||
                      (!usePasswordLogin && emailOtpSent && otpCode.length < 6)
                    }
                    fullWidth
                    isLoading={pending}
                    className="auth-action-button mt-1"
                  >
                    {t("auth_continue", "Continue")}
                  </Button>
                </form>
              )}

              {!isContactLocked && (
                <>
                  <AuthDivider />

                  <SocialLoginButtons
                    onLogin={handleSocialLogin}
                    loadingProvider={socialPendingProvider}
                  />

                  <AuthMethodToggle
                    inputMethod={inputMethod}
                    onToggle={() => {
                      setMethodOverride(inputMethod === "phone" ? "email" : "phone");
                      setPhoneOtpSent(false);
                      setEmailOtpSent(false);
                      setUsePasswordLogin(false);
                      setOtpCode("");
                      setError(null);
                    }}
                  />
                </>
              )}
            </div>
          </div>

          <AuthHeroImage
            src={inputMethod === "email" ? "/images/auth-traveler-street.jpg" : undefined}
            alt={inputMethod === "email" ? t("auth_hero_email_alt", "Traveler carrying a backpack on a city street") : undefined}
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
