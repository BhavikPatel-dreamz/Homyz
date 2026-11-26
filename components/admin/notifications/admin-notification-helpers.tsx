import React from "react";
import type { AdminNotificationCategory } from "@/lib/notifications/admin-destination";

export function formatRelativeNotificationTime(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

export const ADMIN_CATEGORY_FILTERS: Array<{
  id: AdminNotificationCategory | "ALL";
  label: string;
}> = [
  { id: "ALL", label: "All Categories" },
  { id: "BOOKINGS", label: "Bookings" },
  { id: "HOSTS", label: "Hosts" },
  { id: "LISTINGS", label: "Listings & Licenses" },
  { id: "FINANCE", label: "Payments, Refunds & Payouts" },
  { id: "SUPPORT_DISPUTES", label: "Support & Disputes" },
  { id: "MODERATION", label: "Moderation & Reviews" },
  { id: "CAMPAIGNS", label: "Promotions & Campaigns" },
  { id: "LOYALTY", label: "Loyalty & Rewards" },
  { id: "SYSTEM_SECURITY", label: "System & Security" },
];

export function getAdminCategoryVisual(category: AdminNotificationCategory) {
  switch (category) {
    case "BOOKINGS":
      return {
        iconBg: "bg-indigo-50 text-indigo-700 border-indigo-200/70 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60",
        pillBg: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        ),
      };
    case "HOSTS":
      return {
        iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
        pillBg: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
            <circle cx="8.5" cy="7" r="4" />
            <path d="M20 8v6M23 11h-6" />
          </svg>
        ),
      };
    case "LISTINGS":
      return {
        iconBg: "bg-amber-50 text-amber-800 border-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
        pillBg: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1v-9.5z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 21V12h6v9" />
          </svg>
        ),
      };
    case "FINANCE":
      return {
        iconBg: "bg-sky-50 text-sky-700 border-sky-200/70 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60",
        pillBg: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
        ),
      };
    case "SUPPORT_DISPUTES":
      return {
        iconBg: "bg-rose-50 text-rose-700 border-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60",
        pillBg: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        ),
      };
    case "MODERATION":
      return {
        iconBg: "bg-orange-50 text-orange-700 border-orange-200/70 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60",
        pillBg: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        ),
      };
    case "CAMPAIGNS":
      return {
        iconBg: "bg-violet-50 text-violet-700 border-violet-200/70 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60",
        pillBg: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
            <circle cx="7" cy="7" r="1.5" />
          </svg>
        ),
      };
    case "LOYALTY":
      return {
        iconBg: "bg-yellow-50 text-yellow-800 border-yellow-200/70 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800/60",
        pillBg: "bg-yellow-50 text-yellow-800 dark:bg-yellow-950/50 dark:text-yellow-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
          </svg>
        ),
      };
    default:
      return {
        iconBg: "bg-zinc-100 text-zinc-700 border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
        pillBg: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
        icon: (
          <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
          </svg>
        ),
      };
  }
}

export function AdminNotificationDropdownSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="divide-y divide-[var(--border-subtle)]" aria-busy="true" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex items-start gap-3 px-4 py-3.5 animate-pulse">
          <div className="size-9 rounded-xl bg-zinc-200/80 dark:bg-zinc-700/70 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="h-3.5 w-36 rounded bg-zinc-200/80 dark:bg-zinc-700/70" />
              <div className="h-3 w-12 rounded bg-zinc-200/60 dark:bg-zinc-700/50" />
            </div>
            <div className="h-3 w-full rounded bg-zinc-200/60 dark:bg-zinc-700/50" />
            <div className="h-3 w-3/4 rounded bg-zinc-200/60 dark:bg-zinc-700/50" />
            <div className="h-4 w-20 rounded-full bg-zinc-200/70 dark:bg-zinc-700/60" />
          </div>
        </div>
      ))}
    </div>
  );
}

