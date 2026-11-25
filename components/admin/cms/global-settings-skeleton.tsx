import React from "react";

export const SETTINGS_CONTAINER_CLASS = "space-y-6 max-w-5xl";

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-zinc-200/85 dark:bg-zinc-700/70 ${className}`}
      aria-hidden="true"
    />
  );
}

function FieldSkeleton({
  fullWidth = false,
  inputHeight = "h-10",
}: {
  fullWidth?: boolean;
  inputHeight?: string;
}) {
  return (
    <div className={fullWidth ? "sm:col-span-2" : undefined}>
      <SkeletonBlock className="mb-1.5 h-3.5 w-36" />
      <SkeletonBlock className={`${inputHeight} w-full rounded-xl`} />
    </div>
  );
}

function BrandingControlSkeleton() {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3 w-56 max-w-full" />
        </div>
        <SkeletonBlock className="h-3.5 w-14 shrink-0" />
      </div>

      <div className="mt-3 flex items-center gap-3 rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
        <SkeletonBlock className="h-14 w-20 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonBlock className="h-3.5 w-32" />
          <SkeletonBlock className="h-3 w-40 max-w-full" />
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-dashed border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
        <div className="flex flex-col items-center justify-center gap-1.5 py-1">
          <SkeletonBlock className="h-3.5 w-44" />
          <SkeletonBlock className="h-3 w-28" />
        </div>
      </div>
    </div>
  );
}

/**
 * Pixel-perfect loading skeleton for /admin/cms/settings.
 * Matches the exact max-w-5xl container, header, and all 5 configuration
 * sections (including the 8 Branding & Homepage Media cards) of GlobalSettingsClient.
 */
export function GlobalSettingsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading global website settings"
      className={SETTINGS_CONTAINER_CLASS}
    >
      {/* Header */}
      <div
        className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-center dark:border-zinc-800"
        aria-hidden="true"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonBlock className="mt-1 h-7 w-60 rounded-lg sm:h-8" />
          <SkeletonBlock className="h-4 w-full max-w-xl" />
        </div>
        <SkeletonBlock className="h-9 w-28 shrink-0 rounded-xl" />
      </div>

      <div className="space-y-8" aria-hidden="true">
        {/* Section 1: Platform Identity & Branding */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <SkeletonBlock className="h-4 w-56" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
        </section>

        {/* Section 2: Branding & Homepage Media */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-1.5 border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <SkeletonBlock className="h-4 w-56" />
            <SkeletonBlock className="h-3.5 w-full max-w-lg" />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {Array.from({ length: 8 }).map((_, idx) => (
              <BrandingControlSkeleton key={idx} />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
        </section>

        {/* Section 3: Company Legal Information */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <SkeletonBlock className="h-4 w-56" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
            <FieldSkeleton fullWidth />
          </div>
        </section>

        {/* Section 4: Customer Support & Contact */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <SkeletonBlock className="h-4 w-60" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldSkeleton />
            <FieldSkeleton />
          </div>
        </section>

        {/* Section 5: Default SEO */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <SkeletonBlock className="h-4 w-72" />
          </div>
          <div className="space-y-4">
            <FieldSkeleton />
            <FieldSkeleton inputHeight="h-16" />
            <FieldSkeleton />
          </div>
        </section>

        {/* Bottom Save Bar */}
        <div className="flex justify-end pt-4">
          <SkeletonBlock className="h-10 w-40 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

