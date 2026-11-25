import React from "react";

export const MEDIA_PAGE_CONTAINER_CLASS = "w-full min-w-0 space-y-6";

export const MEDIA_HEADER_SHELL_CLASS =
  "md:sticky md:top-16 md:z-20 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 px-5 py-4 backdrop-blur-md shadow-xs";

export const MEDIA_CONTROLS_CARD_CLASS =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs";

export const MEDIA_CANVAS_CARD_CLASS =
  "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 shadow-xs space-y-5";

export const MEDIA_GRID_CLASS =
  "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4";

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-zinc-200/85 dark:bg-zinc-700/70 ${className}`}
      aria-hidden="true"
    />
  );
}

export function MediaGridCardsSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className={MEDIA_GRID_CLASS} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-[15px] bg-[var(--surface-secondary)]">
            <SkeletonBlock className="h-full w-full rounded-none" />
            <div className="absolute top-2.5 left-2.5">
              <SkeletonBlock className="size-6 rounded-md" />
            </div>
            <div className="absolute top-2.5 right-2.5">
              <SkeletonBlock className="h-5 w-14 rounded-full" />
            </div>
          </div>
          <div className="flex items-start justify-between gap-2 border-t border-[var(--border-subtle)] p-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonBlock className="h-4 w-4/5" />
              <SkeletonBlock className="h-3 w-3/5" />
            </div>
            <SkeletonBlock className="size-7 rounded-lg shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Pixel-perfect loading skeleton for /admin/cms/media.
 * Shares exact layout wrappers, spacing, grid columns, and card geometry
 * with MediaLibraryClient across desktop, tablet, mobile, and light/dark themes.
 */
export function MediaLibrarySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading CMS media library"
      className={MEDIA_PAGE_CONTAINER_CLASS}
    >
      {/* Sticky Header Skeleton */}
      <header className={MEDIA_HEADER_SHELL_CLASS} aria-hidden="true">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <SkeletonBlock className="h-7 w-52 rounded-lg" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
            </div>
            <SkeletonBlock className="h-4 w-full max-w-lg" />
          </div>
          <div className="shrink-0">
            <SkeletonBlock className="h-10 w-44 rounded-xl" />
          </div>
        </div>
      </header>

      {/* Search & Format Filter Card Skeleton */}
      <div className={MEDIA_CONTROLS_CARD_CLASS} aria-hidden="true">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SkeletonBlock className="h-10 w-full lg:max-w-xl rounded-xl" />
          <div className="flex flex-wrap items-center gap-1.5">
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
            <SkeletonBlock className="h-9 w-16 rounded-xl" />
            <SkeletonBlock className="h-9 w-16 rounded-xl" />
            <SkeletonBlock className="h-9 w-18 rounded-xl" />
            <SkeletonBlock className="h-9 w-16 rounded-xl" />
          </div>
        </div>
      </div>

      {/* Media Canvas Skeleton */}
      <div className={MEDIA_CANVAS_CARD_CLASS} aria-hidden="true">
        {/* Bulk Selection & Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div className="flex items-center gap-2.5">
            <SkeletonBlock className="size-4 rounded" />
            <SkeletonBlock className="h-4 w-36" />
          </div>
          <SkeletonBlock className="h-4 w-48" />
        </div>

        {/* Grid Cards */}
        <MediaGridCardsSkeleton count={12} />

        {/* Pagination Footer Skeleton */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <SkeletonBlock className="h-4 w-40" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-8 w-24 rounded-xl" />
            <SkeletonBlock className="h-8 w-8 rounded-xl" />
            <SkeletonBlock className="h-8 w-8 rounded-xl" />
            <SkeletonBlock className="h-8 w-20 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
