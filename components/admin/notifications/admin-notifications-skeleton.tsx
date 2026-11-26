import React from "react";

export const ADMIN_NOTIFICATIONS_CONTAINER_CLASS = "w-full min-w-0 space-y-6";

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-zinc-200/85 dark:bg-zinc-700/70 ${className}`}
      aria-hidden="true"
    />
  );
}

export function AdminNotificationRowsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="divide-y divide-[var(--border-subtle)]" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex flex-col sm:flex-row sm:items-start gap-4 p-4 sm:p-5">
          <SkeletonBlock className="size-10 rounded-xl shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="size-2 rounded-full" />
                <SkeletonBlock className="h-4 w-56 max-w-full" />
                <SkeletonBlock className="h-5 w-24 rounded-full" />
              </div>
              <SkeletonBlock className="h-3.5 w-20" />
            </div>
            <SkeletonBlock className="h-3.5 w-full max-w-2xl" />
            <SkeletonBlock className="h-3.5 w-2/3 max-w-lg" />
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:self-center">
            <SkeletonBlock className="h-8 w-24 rounded-xl" />
            <SkeletonBlock className="h-8 w-18 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Pixel-perfect loading skeleton for /admin/notifications.
 * Shares container, header, filter bar, notification rows, and pagination geometry
 * with AdminNotificationsClient.
 */
export function AdminNotificationsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading admin notifications"
      className={ADMIN_NOTIFICATIONS_CONTAINER_CLASS}
    >
      {/* Header */}
      <div
        className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between"
        aria-hidden="true"
      >
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <SkeletonBlock className="h-7 w-44" />
            <SkeletonBlock className="h-6 w-24 rounded-full" />
          </div>
          <SkeletonBlock className="h-4 w-full max-w-xl" />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
          <SkeletonBlock className="h-9 w-36 rounded-xl" />
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between"
        aria-hidden="true"
      >
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonBlock className="h-9 w-16 rounded-xl" />
          <SkeletonBlock className="h-9 w-20 rounded-xl" />
          <SkeletonBlock className="h-9 w-16 rounded-xl" />
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-2xl lg:justify-end">
          <SkeletonBlock className="h-10 w-full sm:w-56 rounded-xl" />
          <SkeletonBlock className="h-10 w-full sm:w-72 rounded-xl" />
        </div>
      </div>

      {/* Notification List Card */}
      <div
        className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs"
        aria-hidden="true"
      >
        <AdminNotificationRowsSkeleton count={6} />
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-4">
          <SkeletonBlock className="h-4 w-44" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-8 w-20 rounded-xl" />
            <SkeletonBlock className="h-8 w-16 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

