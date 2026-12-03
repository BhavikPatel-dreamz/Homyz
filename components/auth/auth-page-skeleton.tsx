"use client";

import { useLanguage } from "@/lib/i18n/language-context";

/** Matches the two-column Homyz login/sign-up page layout (`HomyzAuthForm`) across all viewports. */
export function AuthPageSkeleton() {
  const { t } = useLanguage();

  return (
    <div
      aria-busy="true"
      aria-label={t("auth_loading_page_aria", "Loading login or sign-up page")}
      className="account-page flex min-h-screen w-full flex-col overflow-x-hidden bg-white font-sans text-[#1F1F1F]"
    >
      {/* Top header placeholder matching UnifiedGuestHeader footprint */}
      <div
        aria-hidden="true"
        className="w-full bg-white shadow-[0_1px_8px_rgba(0,0,0,0.08)]"
      >
        <div className="mx-auto flex min-h-[80px] w-full max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:min-h-[96px] lg:px-8">
          <div className="h-8 w-28 rounded-lg skeleton-shimmer" />
          <div className="hidden h-11 w-64 rounded-full skeleton-shimmer lg:block" />
          <div className="flex items-center gap-3">
            <div className="hidden h-9 w-28 rounded-full skeleton-shimmer sm:block" />
            <div className="size-10 rounded-full skeleton-shimmer" />
          </div>
        </div>
      </div>

      {/* Main 2-column container matching HomyzAuthForm */}
      <main className="flex w-full flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-22.5">
        <div className="mx-auto flex w-full max-w-[1318px] flex-col items-start justify-between gap-8 lg:flex-row lg:gap-8 xl:gap-[56px]">
          {/* Left Column: Form area */}
          <div className="left-column mx-auto flex w-full max-w-[538px] flex-col lg:mx-0 lg:w-1/2 lg:max-w-none lg:pt-2.5 xl:w-[643px]">
            {/* Back navigation button + Log in or sign up heading */}
            <div className="mb-2 flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="h-8 w-8 shrink-0 self-start rounded-full border border-zinc-200 skeleton-shimmer sm:self-auto" />
              <div className="h-8 w-52 rounded-lg skeleton-shimmer sm:h-9 sm:w-64" />
            </div>

            {/* Sign-up description & link */}
            <div className="mb-2 pl-0 sm:mb-4 sm:pl-13.5 lg:mb-6">
              <div className="h-5 w-60 rounded-md skeleton-shimmer sm:h-6 sm:w-72" />
            </div>

            {/* Mobile/tablet promotional image skeleton (hidden on lg+) */}
            <div className="my-4 aspect-[4/4.5] max-h-[460px] w-full overflow-hidden skeleton-shimmer lg:hidden" />

            {/* Form stack */}
            <div className="flex w-full max-w-[538px] flex-col gap-5 pl-0 lg:gap-6 lg:pl-13.5">
              <div className="flex flex-col gap-4 lg:gap-5">
                {/* Country code + Phone number row */}
                <div className="flex w-full flex-col gap-3.5 sm:flex-row sm:gap-3">
                  {/* Country code dropdown */}
                  <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-[171px] sm:gap-2">
                    <div className="h-[24px] w-32 rounded-md skeleton-shimmer" />
                    <div className="h-[56px] w-full rounded-[8px] border border-zinc-200 skeleton-shimmer" />
                  </div>

                  {/* Phone number field */}
                  <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5 sm:gap-2">
                    <div className="h-[23px] w-36 rounded-md skeleton-shimmer" />
                    <div className="h-[56px] w-full rounded-[8px] border border-zinc-200 skeleton-shimmer" />
                  </div>
                </div>

                {/* Phone verification information text */}
                <div className="space-y-2 py-0.5">
                  <div className="h-4 w-full rounded skeleton-shimmer" />
                  <div className="h-4 w-3/5 rounded skeleton-shimmer" />
                </div>

                {/* Continue button */}
                <div className="h-12 w-full rounded-[30px] bg-[#FCDF9C]/45 skeleton-shimmer sm:h-[56px]" />
              </div>

              {/* Horizontal divider with "or" */}
              <div className="my-1 flex w-full items-center gap-3 sm:gap-4" aria-hidden="true">
                <div className="h-px flex-1 bg-zinc-200" />
                <div className="h-4 w-6 rounded skeleton-shimmer" />
                <div className="h-px flex-1 bg-zinc-200" />
              </div>

              {/* Google, Apple, and Facebook social buttons */}
              <div className="grid w-full grid-cols-3 gap-2.5 sm:gap-4">
                <div className="h-[52px] rounded-[30px] border border-zinc-200 bg-[#E9EBFF]/60 skeleton-shimmer sm:h-[56px]" />
                <div className="h-[52px] rounded-[30px] border border-zinc-200 bg-[#E9EBFF]/60 skeleton-shimmer sm:h-[56px]" />
                <div className="h-[52px] rounded-[30px] border border-zinc-200 bg-[#E9EBFF]/60 skeleton-shimmer sm:h-[56px]" />
              </div>

              {/* Continue with email button */}
              <div className="h-12 w-full rounded-[30px] border border-zinc-200 skeleton-shimmer sm:h-[56px]" />
            </div>
          </div>

          {/* Right Column: Promotional hero image skeleton (hidden on mobile/tablet) */}
          <div
            aria-hidden="true"
            className="hidden h-[520px] max-w-[619px] shrink-0 overflow-hidden skeleton-shimmer lg:block lg:h-[580px] lg:w-1/2 xl:h-[714px] xl:w-[619px]"
          />
        </div>
      </main>
    </div>
  );
}
