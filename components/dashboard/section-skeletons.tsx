"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";

export function SectionHeaderSkeleton() {
  return (
    <div className="mb-6 space-y-2 animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-zinc-200" />
      <div className="h-4 w-72 rounded bg-zinc-100" />
    </div>
  );
}

export function SavedListingsSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_saved_aria", "Loading saved listings")} role="status" className="flex w-full min-w-0 flex-col animate-pulse">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between xl:mb-8">
        <div className="h-[30px] w-32 rounded-lg bg-zinc-200 sm:h-[36px] lg:h-[40px] xl:h-[44px]" />
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-3">
            <div className="aspect-[288/256] w-full rounded-2xl bg-zinc-200" />
            <div className="h-4 w-3/4 rounded bg-zinc-200" />
            <div className="h-3 w-1/2 rounded bg-zinc-100" />
            <div className="h-4 w-1/3 rounded bg-zinc-200" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotificationsSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_notifications_aria", "Loading notifications")} role="status" className="max-w-4xl space-y-6 animate-pulse">
      {/* Notifications Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-zinc-100">
        <div className="space-y-2">
          <div className="h-8 w-44 rounded-lg bg-zinc-200 skeleton-shimmer" />
          <div className="h-4 w-72 rounded bg-zinc-100 skeleton-shimmer" />
        </div>
        <div className="h-9 w-32 rounded-xl bg-zinc-100 skeleton-shimmer" />
      </div>

      {/* Filter Tabs Skeleton */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <div className="h-9 w-16 rounded-xl bg-zinc-200 skeleton-shimmer" />
        <div className="h-9 w-20 rounded-xl bg-zinc-100 skeleton-shimmer" />
        <div className="h-9 w-24 rounded-xl bg-zinc-100 skeleton-shimmer" />
        <div className="h-9 w-24 rounded-xl bg-zinc-100 skeleton-shimmer" />
        <div className="h-9 w-24 rounded-xl bg-zinc-100 skeleton-shimmer" />
      </div>

      {/* Notifications List Rows */}
      <div className="space-y-3 pt-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex items-start gap-4 rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-2xs"
          >
            {/* Notification type icon */}
            <div className="h-10 w-10 shrink-0 rounded-xl bg-zinc-200 skeleton-shimmer" />

            {/* Notification content */}
            <div className="flex-1 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="h-4 w-48 rounded bg-zinc-200 skeleton-shimmer" />
                <div className="h-3 w-16 rounded bg-zinc-100 skeleton-shimmer" />
              </div>
              <div className="h-3.5 w-3/4 rounded bg-zinc-100 skeleton-shimmer" />
              <div className="h-3 w-28 rounded bg-zinc-100 skeleton-shimmer" />
            </div>

            {/* Read/unread toggle button placeholder */}
            <div className="h-6 w-6 shrink-0 rounded-full bg-zinc-100 skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoyaltyWalletSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_loyalty_aria", "Loading loyalty points")} role="status" className="flex flex-col animate-pulse">
      <div className="mb-6 space-y-2 lg:mb-8">
        <div className="h-[30px] w-64 rounded-lg bg-zinc-200 sm:h-[36px] lg:h-[40px] xl:h-[44px]" />
        <div className="h-5 w-full max-w-2xl rounded bg-zinc-100" />
      </div>
      <div className="mb-8 h-[238px] rounded-3xl border border-zinc-200 bg-zinc-100 sm:h-[248px]" />
      <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-[102px] rounded-2xl border border-zinc-200 bg-white" />
        ))}
      </div>
      <div className="mb-4 h-7 w-44 rounded bg-zinc-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-[178px] rounded-2xl border border-zinc-200 bg-white" />
        ))}
      </div>
    </div>
  );
}

export function InviteEarnSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_invite_aria", "Loading invite and earn")} role="status" className="flex w-full max-w-[1080px] flex-col animate-pulse">
      <div className="mb-7 space-y-2 lg:mb-9">
        <div className="h-[30px] w-52 rounded-lg bg-zinc-200 sm:h-[36px] lg:h-[40px] xl:h-[44px]" />
        <div className="h-5 w-full max-w-xl rounded bg-zinc-100" />
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="h-5 w-36 rounded bg-zinc-200" />
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <div className="h-12 flex-1 rounded-xl bg-zinc-100" />
          <div className="h-12 w-28 rounded-full bg-zinc-200" />
        </div>
        <div className="mt-4 h-10 w-40 rounded-full bg-zinc-100" />
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-[122px] rounded-2xl border border-zinc-200 bg-white p-5" />)}
      </div>
      <div className="mt-6 h-[260px] rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6" />
      <div className="mt-6 h-[122px] rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6" />
    </div>
  );
}

/** Mirrors the Profile "About me" view during both route and tab transitions. */
export function ProfileAboutSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_profile_aria", "Loading profile")} role="status" className="flex w-full flex-col animate-pulse">
      <div className="mb-3 flex items-center gap-5 lg:mb-8 xl:mb-10">
        <div className="h-7 w-32 rounded-lg bg-zinc-200 sm:w-36 lg:h-8" />
        <div className="hidden h-11 w-20 rounded-full bg-zinc-100 lg:block" />
      </div>

      <div className="mb-0 flex items-start gap-6 lg:mb-[30px]">
        <div className="h-[124px] w-[124px] shrink-0 rounded-xl bg-zinc-100 sm:h-[151px] sm:w-[233px] sm:rounded-2xl" />
        <div className="flex min-h-[124px] min-w-0 flex-1 flex-col justify-center gap-3 sm:min-h-[151px] sm:w-[195px] sm:flex-none sm:gap-4">
          <div className="space-y-2">
            <div className="h-5 w-28 rounded bg-zinc-200" />
            <div className="h-4 w-40 max-w-full rounded bg-zinc-100" />
          </div>
          <div className="flex items-start justify-between gap-2 border-t border-zinc-200 pt-2 sm:gap-6 sm:pt-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex flex-col items-center gap-1.5">
                <div className="h-6 w-6 rounded-full bg-zinc-200 sm:h-9 sm:w-9" />
                <div className="h-3 w-9 rounded bg-zinc-100" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 hidden items-center gap-4 border-b border-zinc-200 pb-6 lg:flex">
        <div className="h-8 w-8 rounded-full bg-zinc-100" />
        <div className="h-4 w-52 rounded bg-zinc-100" />
      </div>

      <section className="mt-6 space-y-4 border-b border-zinc-200/80 pb-6">
        <div className="h-7 w-28 rounded bg-zinc-200" />
        <div className="space-y-2">
          <div className="h-4 w-full max-w-3xl rounded bg-zinc-100" />
          <div className="h-4 w-4/5 rounded bg-zinc-100" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="flex items-center gap-2">
              <div className="h-4 w-36 shrink-0 rounded bg-zinc-200" />
              <div className="h-4 flex-1 rounded bg-zinc-100" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <div className="h-4 w-16 rounded bg-zinc-200" />
          <div className="flex flex-wrap gap-2">
            {["w-24", "w-16", "w-20"].map((width, index) => (
              <div key={index} className={`h-6 ${width} rounded-full bg-zinc-100`} />
            ))}
          </div>
        </div>
      </section>

      <section className="mt-8 border-t border-zinc-200/80 pt-6">
        <div className="mb-5 h-6 w-28 rounded bg-zinc-200" />
        <div className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="space-y-3">
              <div className="h-15 w-15 rounded-full bg-zinc-200" />
              <div className="h-4 w-24 rounded bg-zinc-200" />
              <div className="h-12 w-full rounded bg-zinc-100" />
              <div className="h-4 w-2/3 rounded bg-zinc-200" />
              <div className="h-3 w-1/3 rounded bg-zinc-100" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ProfileManagementSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_profile_mgmt_aria", "Loading profile management")} role="status" className="space-y-8 animate-pulse">
      <div className="flex flex-col items-start gap-7 xl:flex-row xl:items-center xl:gap-6">
        <div className="h-[264px] w-full max-w-[360px] rounded-3xl bg-zinc-200" />
        <div className="flex flex-1 items-center gap-5">
          <div className="h-24 w-24 shrink-0 rounded-full bg-zinc-200" />
          <div className="space-y-3">
            <div className="h-5 w-80 max-w-full rounded bg-zinc-200" />
            <div className="h-4 w-48 rounded bg-zinc-100" />
          </div>
        </div>
      </div>

      <div className="flex gap-3 border-b border-zinc-200 pb-3">
        <div className="h-10 w-44 rounded-full bg-zinc-200" />
        <div className="h-10 w-28 rounded-full bg-zinc-100" />
        <div className="h-10 w-36 rounded-full bg-zinc-100" />
      </div>

      <div className="grid grid-cols-1 gap-x-12 md:grid-cols-2">
        {Array.from({ length: 10 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3.5 border-b border-zinc-200/80 py-5">
            <div className="h-10 w-10 shrink-0 rounded-full bg-zinc-200" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded bg-zinc-200" />
              <div className="h-4 w-24 rounded bg-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SupportChatSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_support_aria", "Loading Help & Support workspace")} role="status" className="flex flex-col animate-pulse space-y-6">
      {/* Page Header Skeleton */}
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-48 rounded-lg bg-zinc-200 skeleton-shimmer sm:h-9 sm:w-60" />
          <div className="h-4 w-72 rounded bg-zinc-100 skeleton-shimmer sm:w-96" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-9 w-32 rounded-full border border-zinc-200 bg-white skeleton-shimmer" />
          <div className="h-9 w-44 rounded-full bg-zinc-900/10 skeleton-shimmer" />
        </div>
      </div>

      {/* 4 Summary Cards Skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3.5 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <div className="size-11 shrink-0 rounded-full bg-zinc-100 skeleton-shimmer" />
            <div className="space-y-1.5 flex-1">
              <div className="h-6 w-12 rounded bg-zinc-200 skeleton-shimmer" />
              <div className="h-3 w-20 rounded bg-zinc-100 skeleton-shimmer" />
            </div>
          </div>
        ))}
      </div>

      {/* Filter Tabs Skeleton */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="h-8 w-28 rounded-full bg-zinc-900/10 skeleton-shimmer" />
        <div className="h-8 w-32 rounded-full bg-zinc-100 skeleton-shimmer" />
        <div className="h-8 w-32 rounded-full bg-zinc-100 skeleton-shimmer" />
        <div className="h-8 w-28 rounded-full bg-zinc-100 skeleton-shimmer" />
      </div>

      {/* Search & Dropdown Filters Skeleton */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-10 rounded-xl border border-zinc-200 bg-white skeleton-shimmer sm:col-span-1" />
        <div className="h-10 rounded-xl border border-zinc-200 bg-white skeleton-shimmer" />
        <div className="h-10 rounded-xl border border-zinc-200 bg-white skeleton-shimmer" />
      </div>

      {/* Two-Pane Workspace Skeleton */}
      <div className="grid gap-6 xl:grid-cols-[minmax(280px,40%)_minmax(0,1fr)]">
        {/* Left: Case List Skeleton */}
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3.5 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
              <div className="size-16 shrink-0 rounded-xl bg-zinc-100 skeleton-shimmer sm:size-20" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-3 w-24 rounded bg-zinc-200 skeleton-shimmer" />
                  <div className="h-5 w-20 rounded-full bg-zinc-100 skeleton-shimmer" />
                </div>
                <div className="h-4 w-3/4 rounded bg-zinc-200 skeleton-shimmer" />
                <div className="h-3 w-1/2 rounded bg-zinc-100 skeleton-shimmer" />
                <div className="h-2.5 w-40 rounded bg-zinc-100 skeleton-shimmer pt-1" />
              </div>
            </div>
          ))}
        </div>

        {/* Right: Selected Case Detail Skeleton */}
        <div className="space-y-5 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
            <div className="h-3.5 w-28 rounded bg-zinc-100 skeleton-shimmer" />
            <div className="h-6 w-24 rounded-full bg-zinc-100 skeleton-shimmer" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-28 rounded bg-zinc-200 skeleton-shimmer" />
            <div className="h-6 w-3/4 rounded bg-zinc-200 skeleton-shimmer" />
            <div className="h-4 w-full rounded bg-zinc-100 skeleton-shimmer" />
          </div>
          {/* Metadata Grid Skeleton */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((j) => (
              <div key={j} className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3 space-y-1.5">
                <div className="h-2.5 w-14 rounded bg-zinc-200 skeleton-shimmer" />
                <div className="h-3.5 w-20 rounded bg-zinc-100 skeleton-shimmer" />
              </div>
            ))}
          </div>
          {/* Tabs Skeleton */}
          <div className="flex gap-4 border-b border-zinc-200 pt-2">
            <div className="h-7 w-28 rounded-t bg-zinc-200 skeleton-shimmer" />
            <div className="h-7 w-24 rounded-t bg-zinc-100 skeleton-shimmer" />
            <div className="h-7 w-20 rounded-t bg-zinc-100 skeleton-shimmer" />
          </div>
          {/* Messages Feed Skeleton */}
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3">
              <div className="size-8 rounded-full bg-zinc-200 skeleton-shimmer" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3 w-28 rounded bg-zinc-200 skeleton-shimmer" />
                <div className="h-16 w-4/5 rounded-2xl bg-zinc-100 skeleton-shimmer" />
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="size-8 rounded-full bg-zinc-200 skeleton-shimmer" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3 w-32 rounded bg-zinc-200 skeleton-shimmer" />
                <div className="h-12 w-3/4 rounded-2xl bg-zinc-100 skeleton-shimmer" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PersonalInfoSkeleton() {
  const { t } = useLanguage();
  return (
    <div aria-label={t("skeleton_loading_personal_info_aria", "Loading personal information")} role="status" className="w-full max-w-2xl space-y-6 animate-pulse">
      <div className="h-8 w-56 rounded-lg bg-zinc-200 skeleton-shimmer" />
      <div className="divide-y divide-zinc-200">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-5">
            <div className="space-y-2">
              <div className="h-4 w-36 rounded bg-zinc-200 skeleton-shimmer" />
              <div className="h-3 w-48 rounded bg-zinc-100 skeleton-shimmer" />
            </div>
            <div className="h-4 w-12 rounded bg-zinc-200 skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}
