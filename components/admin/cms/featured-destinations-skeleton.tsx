import React from "react";

export const FD_PAGE_CONTAINER_CLASS = "w-full min-w-0 space-y-6";

export const FD_HEADER_SHELL_CLASS =
  "md:sticky md:top-16 md:z-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 px-5 py-4 backdrop-blur-md shadow-xs";

export const FD_MAIN_GRID_CLASS =
  "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(320px,35fr)] xl:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] items-start";

export const FD_CARD_CLASS =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-xs";

export const FD_DIRECTORY_ASIDE_CLASS =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs lg:sticky lg:top-[11.25rem] lg:flex lg:max-h-[calc(100vh-12.5rem)] lg:flex-col";

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-zinc-200/85 dark:bg-zinc-700/70 ${className}`}
      aria-hidden="true"
    />
  );
}

export function FeaturedDestinationsDirectoryListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
        >
          <SkeletonBlock className="size-12 sm:w-14 sm:h-12 rounded-xl shrink-0" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-4 w-28 sm:w-32" />
              {index % 3 === 1 && <SkeletonBlock className="h-4 w-16 rounded-full" />}
            </div>
            <SkeletonBlock className="h-3 w-40 max-w-full" />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <SkeletonBlock className="h-8 w-16 rounded-lg" />
            <SkeletonBlock className="h-8 w-16 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Pixel-perfect loading skeleton for /admin/cms/featured-destinations.
 * Reuses the exact container, sticky header, 65%/35% two-column grid,
 * card padding, and breakpoint geometry of FeaturedDestinationsClient.
 */
export function FeaturedDestinationsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading featured destinations"
      className={FD_PAGE_CONTAINER_CLASS}
    >
      {/* Sticky Page Header Skeleton */}
      <header className={FD_HEADER_SHELL_CLASS} aria-hidden="true">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <SkeletonBlock className="h-7 w-56 rounded-lg" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
              <SkeletonBlock className="h-6 w-28 rounded-full" />
            </div>
            <SkeletonBlock className="h-4 w-full max-w-xl" />
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <SkeletonBlock className="h-9 w-32 rounded-xl" />
            <SkeletonBlock className="h-9 w-28 rounded-xl" />
            <SkeletonBlock className="h-9 w-34 rounded-xl" />
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      </header>

      {/* 65% / 35% Two-Column Content Grid */}
      <div className={FD_MAIN_GRID_CLASS}>
        {/* Left Column (65%) */}
        <div className="min-w-0 space-y-6">
          {/* 1. Section Configuration Card */}
          <section className={FD_CARD_CLASS} aria-hidden="true">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="space-y-1.5">
                <SkeletonBlock className="h-5 w-44" />
                <SkeletonBlock className="h-3.5 w-72 max-w-full" />
              </div>
              <div className="flex items-center gap-3">
                <SkeletonBlock className="h-4 w-24" />
                <SkeletonBlock className="h-6 w-11 rounded-full" />
              </div>
            </div>

            <div className="mt-5 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <SkeletonBlock className="h-3.5 w-28" />
                  <SkeletonBlock className="h-3 w-12" />
                </div>
                <SkeletonBlock className="h-11 w-full rounded-xl" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/70 p-3 space-y-1.5"
                  >
                    <SkeletonBlock className="h-3 w-24" />
                    <SkeletonBlock className="h-4 w-28" />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Selection Method Card */}
          <section className={FD_CARD_CLASS} aria-hidden="true">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-5 w-40" />
              <SkeletonBlock className="h-3.5 w-80 max-w-full" />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex h-full flex-col justify-between rounded-xl border border-[var(--border)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <SkeletonBlock className="size-9 rounded-xl" />
                    <SkeletonBlock className="size-4 rounded-full" />
                  </div>
                  <div className="space-y-2">
                    <SkeletonBlock className="h-4 w-24" />
                    <SkeletonBlock className="h-3 w-full" />
                    <SkeletonBlock className="h-3 w-4/5" />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2">
              <div className="space-y-2">
                <SkeletonBlock className="h-3.5 w-40" />
                <SkeletonBlock className="h-11 w-full rounded-xl" />
                <SkeletonBlock className="h-3 w-48" />
              </div>
              <div className="space-y-2">
                <SkeletonBlock className="h-3.5 w-44" />
                <SkeletonBlock className="h-11 w-full rounded-xl" />
                <SkeletonBlock className="h-3 w-52" />
              </div>
            </div>
          </section>

          {/* 3. Manual Priority Card */}
          <section className={FD_CARD_CLASS} aria-hidden="true">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <div className="space-y-1.5">
                <SkeletonBlock className="h-5 w-36" />
                <SkeletonBlock className="h-3.5 w-80 max-w-full" />
              </div>
              <SkeletonBlock className="h-7 w-28 rounded-full" />
            </div>

            <div className="mt-4 space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border border-[var(--border)] p-3.5"
                >
                  <SkeletonBlock className="size-6 rounded shrink-0" />
                  <SkeletonBlock className="size-7 rounded-full shrink-0" />
                  <SkeletonBlock className="h-12 w-16 sm:h-14 sm:w-20 rounded-xl shrink-0" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <SkeletonBlock className="h-4 w-36" />
                      <SkeletonBlock className="h-5 w-24 rounded-full" />
                    </div>
                    <SkeletonBlock className="h-3 w-44 max-w-full" />
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <SkeletonBlock className="h-8 w-24 rounded-lg" />
                    <SkeletonBlock className="size-8 rounded-lg" />
                    <SkeletonBlock className="size-8 rounded-lg" />
                    <SkeletonBlock className="h-8 w-16 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column (35%): Sticky Location Directory Skeleton */}
        <aside className={FD_DIRECTORY_ASIDE_CLASS} aria-hidden="true">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-5 w-36" />
              <SkeletonBlock className="h-3.5 w-48" />
            </div>
            <SkeletonBlock className="h-8 w-24 rounded-xl shrink-0" />
          </div>

          <div className="mt-4 space-y-3">
            <SkeletonBlock className="h-10 w-full rounded-xl" />
            <div className="flex flex-wrap gap-1.5">
              <SkeletonBlock className="h-7 w-14 rounded-full" />
              <SkeletonBlock className="h-7 w-22 rounded-full" />
              <SkeletonBlock className="h-7 w-20 rounded-full" />
            </div>
          </div>

          <div className="mt-4 flex-1 min-h-0">
            <FeaturedDestinationsDirectoryListSkeleton count={6} />
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
            <SkeletonBlock className="h-7 w-18 rounded-lg" />
            <SkeletonBlock className="h-4 w-24" />
            <SkeletonBlock className="h-7 w-14 rounded-lg" />
          </div>
        </aside>
      </div>
    </div>
  );
}

