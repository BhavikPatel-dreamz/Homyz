"use client";

import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/branding/brand-logo";
import { useBranding } from "@/components/branding/branding-provider";
import { LoadingIcon } from "@/components/ui/loading-icon";
import { ONBOARDING_DRAFT_STEPS, type DraftStepNumber } from "./types";

export interface ApplicationHeaderProps {
  homeHref: string;
  showSaveAndExit?: boolean;
  saveStatus?: "idle" | "saving" | "saved" | "error";
  isExiting?: boolean;
  onSaveAndExit?: () => void;
  applicationId?: string;
}

export function OnboardingApplicationHeader({
  homeHref,
  showSaveAndExit = false,
  saveStatus = "idle",
  isExiting = false,
  onSaveAndExit,
  applicationId,
}: ApplicationHeaderProps) {
  const branding = useBranding();

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={homeHref}
            aria-label="Homyz Home"
            className="flex shrink-0 items-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1F1F]"
          >
            <BrandLogo
              src={branding.hostHeaderLogoUrl}
              fallbackSrc="/images/brand/homyz-logo-dark-v1.svg"
              alt="Homyz"
              width={120}
              height={42}
              priority
              className="h-7 w-auto sm:h-8"
            />
          </Link>
          {applicationId && (
            <span className="hidden rounded-full border border-zinc-200 bg-[#f7f7f6] px-2.5 py-1 text-xs font-normal text-[#727272] sm:inline-flex">
              {applicationId}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {saveStatus === "saving" && (
            <span className="hidden items-center gap-1.5 text-xs font-normal text-[#727272] sm:inline-flex">
              <LoadingIcon className="size-3.5 animate-spin" />
              Saving
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="hidden items-center gap-1 text-xs font-normal text-emerald-700 sm:inline-flex">
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
              </svg>
              Saved
            </span>
          )}
          {saveStatus === "error" && (
            <span className="hidden items-center gap-1 text-xs font-medium text-rose-700 sm:inline-flex">
              Save failed
            </span>
          )}

          <Link
            href="/help"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50 sm:px-3.5 sm:text-[13px]"
          >
            <svg className="size-3.5 text-[#727272]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 2.1M12 17h.01" />
            </svg>
            <span className="hidden min-[380px]:inline">Help</span>
          </Link>

          {showSaveAndExit && onSaveAndExit && (
            <button
              type="button"
              onClick={onSaveAndExit}
              disabled={isExiting}
              className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-zinc-300 bg-white px-3.5 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 sm:h-10 sm:px-4 sm:text-[13px] cursor-pointer"
            >
              {isExiting ? (
                <>
                  <LoadingIcon className="mr-1.5 size-3.5 animate-spin" />
                  <span>Saving…</span>
                </>
              ) : (
                <span>Save &amp; exit</span>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

export interface OnboardingStickyFooterProps {
  currentStep: DraftStepNumber;
  completionMap: Record<DraftStepNumber, boolean>;
  onSelectStep: (step: DraftStepNumber) => void;
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
  isSubmitting?: boolean;
  isBusy?: boolean;
  disableBack?: boolean;
  backLabel?: string;
}

export function OnboardingApplicationFooter({
  currentStep,
  completionMap,
  onSelectStep,
  onBack,
  onNext,
  nextLabel,
  isSubmitting = false,
  isBusy = false,
  disableBack = false,
  backLabel = "Back",
}: OnboardingStickyFooterProps) {
  const currentMeta = ONBOARDING_DRAFT_STEPS.find((s) => s.num === currentStep) ?? ONBOARDING_DRAFT_STEPS[0];

  return (
    <footer
      aria-label="Application step progress and navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
    >
      {/* Segmented progress bar */}
      <div className="mx-auto grid max-w-6xl grid-cols-6 gap-1 px-4 pt-2 sm:gap-1.5 sm:px-6 lg:px-8">
        {ONBOARDING_DRAFT_STEPS.map((step) => {
          const isCurrent = step.num === currentStep;
          const isCompleted = completionMap[step.num];
          const isBeforeCurrent = step.num < currentStep;

          return (
            <button
              key={step.num}
              type="button"
              onClick={() => onSelectStep(step.num)}
              title={`Step ${step.num}: ${step.shortTitle}`}
              aria-label={`Step ${step.num} of 6: ${step.shortTitle}${isCompleted ? " (Completed)" : ""}`}
              aria-current={isCurrent ? "step" : undefined}
              className="group py-1 text-left focus-visible:outline-none cursor-pointer"
            >
              <div
                className={`h-1.5 w-full rounded-full transition-colors duration-200 ${
                  isCurrent
                    ? "bg-[#1F1F1F]"
                    : isCompleted
                      ? "bg-[#1F1F1F]/70"
                      : isBeforeCurrent
                        ? "bg-amber-400"
                        : "bg-zinc-200 group-hover:bg-zinc-300"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Controls row */}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={disableBack || isBusy || isSubmitting}
            className="inline-flex h-10 items-center justify-center rounded-full px-3 text-sm font-medium text-[#1F1F1F] underline underline-offset-4 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:text-zinc-400 disabled:no-underline cursor-pointer"
          >
            {backLabel}
          </button>

          <p className="hidden truncate text-xs font-normal text-[#727272] md:block">
            Step {currentStep} of 6 · <span className="text-[#1F1F1F] font-medium">{currentMeta.shortTitle}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onNext}
            disabled={isBusy || isSubmitting}
            className="inline-flex h-11 min-w-[120px] items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:h-12 sm:px-7 cursor-pointer"
          >
            {(isSubmitting || isBusy) && <LoadingIcon className="mr-2 size-4 animate-spin" />}
            <span>{nextLabel}</span>
          </button>
        </div>
      </div>
    </footer>
  );
}

