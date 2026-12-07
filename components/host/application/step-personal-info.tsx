"use client";

import React from "react";
import { COUNTRY_CODES } from "@/lib/auth/country-codes";
import {
  combinePhoneNumber,
  normalizePhoneComparable,
  type HostApplicationAccountContext,
  type OnboardingFormState,
} from "./types";

interface StepPersonalInfoProps {
  formData: OnboardingFormState;
  accountContext?: HostApplicationAccountContext;
  fieldErrors: Record<string, string>;
  stepLabel?: string;
  onChange: (patch: Partial<OnboardingFormState>) => void;
  onSyncAccountDefaults: () => void;
}

function VerificationBadge({
  verified,
  labelVerified = "Verified",
  labelUnverified = "Not verified",
}: {
  verified: boolean;
  labelVerified?: string;
  labelUnverified?: string;
}) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
      <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
      </svg>
      <span>{labelVerified}</span>
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
      {labelUnverified}
    </span>
  );
}

export function StepPersonalInfo({
  formData,
  accountContext,
  fieldErrors,
  stepLabel = "Step 1 of 2 · Personal information",
  onChange,
  onSyncAccountDefaults,
}: StepPersonalInfoProps) {
  const emailMatchesVerifiedAccount = Boolean(
    accountContext?.emailVerified &&
      accountContext.email &&
      formData.applicantEmail.trim().toLowerCase() === accountContext.email.trim().toLowerCase(),
  );

  const combinedPhone = combinePhoneNumber(formData.phoneCountryCode, formData.phoneLocalNumber);
  const phoneMatchesVerifiedAccount = Boolean(
    accountContext?.phoneVerified &&
      accountContext.phone &&
      normalizePhoneComparable(combinedPhone) === normalizePhoneComparable(accountContext.phone),
  );

  const hasAccountPrefillAvailable = Boolean(
    accountContext &&
      ((accountContext.legalName && formData.applicantName.trim() !== accountContext.legalName) ||
        (accountContext.email && formData.applicantEmail.trim() !== accountContext.email) ||
        (accountContext.phone &&
          normalizePhoneComparable(combinedPhone) !== normalizePhoneComparable(accountContext.phone))),
  );

  return (
    <section className="mx-auto w-full max-w-[680px] space-y-8" aria-labelledby="step-1-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">{stepLabel}</p>
        <h1
          id="step-1-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          Let&apos;s get to know you
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          Confirm your legal name and contact details from your Homyz account. Next, you&apos;ll select where your place is located.
        </p>
      </div>

      {hasAccountPrefillAvailable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-[#fbfbfa] px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#1F1F1F]">
              Use your saved Homyz account details
            </p>
            <p className="mt-0.5 text-xs font-normal text-[#727272]">
              Restore your account name, email, and phone number in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncAccountDefaults}
            className="shrink-0 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] cursor-pointer"
          >
            Fill from account
          </button>
        </div>
      )}

      <div className="space-y-6">
        {/* Full legal name */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="applicantName" className="text-sm font-medium text-[#1F1F1F]">
              Full legal name <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            {accountContext?.identityStatus === "VERIFIED" && (
              <VerificationBadge verified labelVerified="Identity verified" />
            )}
          </div>
          <p className="mt-0.5 text-xs font-normal text-[#727272]">
            Use the exact name shown on your government-issued ID for verification matching.
          </p>
          <input
            id="applicantName"
            name="applicantName"
            type="text"
            autoComplete="name"
            required
            value={formData.applicantName}
            onChange={(e) => onChange({ applicantName: e.target.value })}
            aria-invalid={Boolean(fieldErrors.applicantName)}
            aria-describedby={fieldErrors.applicantName ? "err-applicantName" : undefined}
            placeholder="e.g. Adam Smith"
            className={`mt-2 h-13 w-full rounded-xl border bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 transition focus:outline-none ${
              fieldErrors.applicantName
                ? "border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/15"
                : "border-zinc-300 focus:border-[#1F1F1F] focus:ring-2 focus:ring-[#1F1F1F]/10"
            }`}
          />
          {fieldErrors.applicantName && (
            <p id="err-applicantName" role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {fieldErrors.applicantName}
            </p>
          )}
        </div>

        {/* Email address */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="applicantEmail" className="text-sm font-medium text-[#1F1F1F]">
              Email address <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <VerificationBadge
              verified={emailMatchesVerifiedAccount}
              labelVerified="Verified email"
              labelUnverified="Not verified"
            />
          </div>
          <p className="mt-0.5 text-xs font-normal text-[#727272]">
            Application status updates and compliance notices are sent to this address.
          </p>
          <input
            id="applicantEmail"
            name="applicantEmail"
            type="email"
            autoComplete="email"
            required
            value={formData.applicantEmail}
            onChange={(e) => onChange({ applicantEmail: e.target.value })}
            aria-invalid={Boolean(fieldErrors.applicantEmail)}
            aria-describedby={fieldErrors.applicantEmail ? "err-applicantEmail" : undefined}
            placeholder="you@example.com"
            className={`mt-2 h-13 w-full rounded-xl border bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 transition focus:outline-none ${
              fieldErrors.applicantEmail
                ? "border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/15"
                : "border-zinc-300 focus:border-[#1F1F1F] focus:ring-2 focus:ring-[#1F1F1F]/10"
            }`}
          />
          {fieldErrors.applicantEmail && (
            <p id="err-applicantEmail" role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {fieldErrors.applicantEmail}
            </p>
          )}
        </div>

        {/* Country code + Phone number */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="phoneLocalNumber" className="text-sm font-medium text-[#1F1F1F]">
              Phone number <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <VerificationBadge
              verified={phoneMatchesVerifiedAccount}
              labelVerified="Verified phone"
              labelUnverified="Not verified"
            />
          </div>
          <p className="mt-0.5 text-xs font-normal text-[#727272]">
            Used if our verification team needs to confirm application or payout setup details.
          </p>

          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
            <div>
              <label htmlFor="phoneCountryCode" className="sr-only">
                Country code
              </label>
              <select
                id="phoneCountryCode"
                name="phoneCountryCode"
                value={formData.phoneCountryCode}
                onChange={(e) => onChange({ phoneCountryCode: e.target.value })}
                className="h-13 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm font-normal text-[#1F1F1F] transition focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={`${c.iso2}-${c.code}`} value={c.code}>
                    {c.flag} {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <input
                id="phoneLocalNumber"
                name="applicantPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                required
                value={formData.phoneLocalNumber}
                onChange={(e) => onChange({ phoneLocalNumber: e.target.value })}
                aria-invalid={Boolean(fieldErrors.applicantPhone)}
                aria-describedby={fieldErrors.applicantPhone ? "err-applicantPhone" : undefined}
                placeholder="5XX XXX XXXX"
                className={`h-13 w-full rounded-xl border bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 transition focus:outline-none ${
                  fieldErrors.applicantPhone
                    ? "border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/15"
                    : "border-zinc-300 focus:border-[#1F1F1F] focus:ring-2 focus:ring-[#1F1F1F]/10"
                }`}
              />
            </div>
          </div>

          {fieldErrors.applicantPhone && (
            <p id="err-applicantPhone" role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {fieldErrors.applicantPhone}
            </p>
          )}
        </div>
      </div>

      {/* Privacy notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-zinc-200/80 bg-[#fbfbfa] p-4">
        <svg className="mt-0.5 size-4 shrink-0 text-[#727272]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <rect x="4" y="11" width="16" height="9" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 11V7a4 4 0 1 1 8 0v4" />
        </svg>
        <p className="text-xs font-normal leading-5 text-[#727272]">
          Your legal details and contact verification status are kept confidential for host onboarding and regulatory compliance review and are never shown on public listing pages.
        </p>
      </div>
    </section>
  );
}

