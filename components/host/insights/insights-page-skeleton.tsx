"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";

function Bar({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`rounded-full bg-[#F3F4F5] ${className}`} />;
}

function InsightsHeaderSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-5 border-b border-[#E5E5E5] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl space-y-2.5">
          <Bar className="h-3.5 w-28" />
          <Bar className="h-9 w-32 bg-[#E5E5E5]" />
          <Bar className="h-3.5 w-72 max-w-full" />
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Bar className="h-11 w-full sm:h-12 sm:w-48" />
          <Bar className="h-11 w-full sm:h-12 sm:w-52" />
        </div>
      </div>
      <div className="flex gap-6 overflow-hidden border-b border-[#E5E5E5] pt-2 sm:gap-8">
        <Bar className="mb-4 h-4 w-16 bg-[#E5E5E5]" />
        <Bar className="mb-4 h-4 w-10" />
        <Bar className="mb-4 h-4 w-24" />
        <Bar className="mb-4 h-4 w-16" />
      </div>
    </>
  );
}

function ReviewSummarySkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
        <Bar className="h-4 w-28" />
        <div className="mt-4 flex items-end gap-3">
          <Bar className="h-14 w-24 bg-[#E5E5E5]" />
          <Bar className="mb-2 h-4 w-24" />
        </div>
        <div className="mt-8 space-y-3 border-t border-[#EDEDED] pt-6">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Bar className="h-3 w-12" />
              <Bar className={`h-2 flex-1 ${index === 0 ? "bg-[#E5E5E5]" : ""}`} />
              <Bar className="h-3 w-6" />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
        <div className="border-b border-[#EDEDED] pb-4">
          <Bar className="h-4 w-28" />
          <Bar className="mt-2 h-6 w-52 bg-[#E5E5E5]" />
        </div>
        <div className="mt-4 divide-y divide-[#EDEDED]">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center justify-between py-3">
              <Bar className="h-3.5 w-24" />
              <div className="flex items-center gap-2.5">
                <Bar className="h-2 w-24 sm:w-32" />
                <Bar className="h-3.5 w-7" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ReviewListSkeleton() {
  return (
    <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
      <Bar className="h-6 w-44 bg-[#E5E5E5]" />
      <Bar className="mt-3 h-3.5 w-72 max-w-full" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => <Bar key={index} className="h-10 w-full" />)}
      </div>
      <div className="mt-6 divide-y divide-[#EDEDED]">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="space-y-4 py-6 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Bar className="size-10 rounded-full bg-[#E5E5E5]" />
                <div className="space-y-2">
                  <Bar className="h-3.5 w-28" />
                  <Bar className="h-3 w-40" />
                </div>
              </div>
              <Bar className="h-6 w-20" />
            </div>
            <Bar className="h-3 w-full" />
            <Bar className="h-3 w-4/5" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Mirrors the default Reviews view so loading does not shift layout on hydration. */
export function InsightsReviewsSkeleton({ includeHeader = false }: { includeHeader?: boolean }) {
  const { t } = useLanguage();
  const label = t("host_insights_loading_host_aria", "Loading host insights");
  return (
    <div aria-busy="true" aria-label={label} className="space-y-8 animate-pulse motion-reduce:animate-none" role="status">
      <span className="sr-only">{label}</span>
      {includeHeader && <InsightsHeaderSkeleton />}
      <ReviewSummarySkeleton />
      <ReviewListSkeleton />
    </div>
  );
}

function SectionHeading({ detail = true }: { detail?: boolean }) {
  return (
    <div className="border-b border-[#E5E5E5] pb-4">
      <Bar className="h-3.5 w-28" />
      <Bar className="mt-2 h-6 w-52 bg-[#E5E5E5]" />
      {detail && <Bar className="mt-2 h-3.5 w-80 max-w-full" />}
    </div>
  );
}

function MetricCardSkeleton({ chart = false }: { chart?: boolean }) {
  return (
    <div className="rounded-2xl border border-white bg-[#F3F4F5] p-5 shadow-[0_2px_4px_0px_#00000040]">
      <div className="flex items-start justify-between">
        <Bar className="h-4 w-24 bg-white" />
        <Bar className="size-7 rounded-full bg-white" />
      </div>
      {chart ? (
        <div className="mt-7 flex h-24 items-end gap-2">
          {Array.from({ length: 7 }, (_, index) => (
            <Bar key={index} className={`w-full bg-white ${index % 3 === 0 ? "h-16" : index % 2 === 0 ? "h-10" : "h-20"}`} />
          ))}
        </div>
      ) : (
        <>
          <Bar className="mt-7 h-8 w-24 bg-white" />
          <Bar className="mt-3 h-3.5 w-4/5 bg-white/70" />
        </>
      )}
    </div>
  );
}

export function InsightsStatsSkeleton() {
  const { t } = useLanguage();
  const label = t("host_insights_loading_stats_aria", "Loading insight statistics");
  return (
    <div aria-busy="true" aria-label={label} className="space-y-8 animate-pulse motion-reduce:animate-none" role="status">
      <span className="sr-only">{label}</span>
      <section>
        <SectionHeading detail={false} />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => <MetricCardSkeleton key={index} />)}
        </div>
      </section>
      <section>
        <SectionHeading />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <MetricCardSkeleton key={index} chart />)}
        </div>
      </section>
      <section className="rounded-3xl border border-white bg-[#F3F4F5] p-5 shadow-[0_2px_4px_0px_#00000040] sm:p-8">
        <Bar className="h-5 w-36 bg-white" />
        <Bar className="mt-4 h-7 w-64 max-w-full bg-white" />
        <Bar className="mt-3 h-3.5 w-3/4 bg-white/70" />
        <Bar className="mt-6 h-10 w-48 bg-white" />
      </section>
      <section>
        <SectionHeading detail={false} />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => <MetricCardSkeleton key={index} />)}
        </div>
      </section>
    </div>
  );
}

export function InsightsOpportunitiesSkeleton() {
  const { t } = useLanguage();
  const label = t("host_insights_loading_opp_aria", "Loading opportunities");
  return (
    <div aria-busy="true" aria-label={label} className="space-y-8 animate-pulse motion-reduce:animate-none" role="status">
      <span className="sr-only">{label}</span>
      <section>
        <SectionHeading />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <MetricCardSkeleton key={index} />)}
        </div>
      </section>
      <section>
        <SectionHeading />
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 2 }, (_, index) => <MetricCardSkeleton key={index} />)}
        </div>
      </section>
      <section>
        <SectionHeading />
        <div className="mt-5 rounded-3xl border border-white bg-[#F3F4F5] p-3.5 shadow-[0_2px_4px_0px_#00000040] sm:p-5">
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 5 }, (_, index) => <Bar key={index} className="h-9 w-28 shrink-0 bg-white" />)}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {Array.from({ length: 3 }, (_, index) => <Bar key={index} className="h-10 w-full sm:w-36 bg-white" />)}
          </div>
        </div>
        <div className="mt-5 overflow-hidden rounded-3xl border border-[#E5E5E5] bg-white shadow-2xs">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col gap-3 border-b border-[#EDEDED] p-5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1 space-y-3">
                <div className="flex gap-2"><Bar className="h-5 w-16" /><Bar className="h-5 w-24" /></div>
                <Bar className="h-4 w-2/5" />
                <Bar className="h-3 w-3/5" />
              </div>
              <Bar className="h-9 w-28" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function InsightsSuperhostSkeleton() {
  const { t } = useLanguage();
  const label = t("host_insights_loading_superhost_aria", "Loading Superhost details");
  return (
    <div aria-busy="true" aria-label={label} className="space-y-8 animate-pulse motion-reduce:animate-none" role="status">
      <span className="sr-only">{label}</span>
      <section className="rounded-3xl border border-white bg-[#F3F4F5] p-5 shadow-[0_2px_4px_0px_#00000040] sm:p-8">
        <Bar className="h-6 w-40 bg-white" />
        <Bar className="mt-4 h-9 w-72 max-w-full bg-white" />
        <Bar className="mt-3 h-3.5 w-80 max-w-full bg-white/70" />
        <div className="mt-6 rounded-2xl bg-white p-5"><Bar className="h-4 w-48" /><Bar className="mt-3 h-3 w-full" /><Bar className="mt-2 h-3 w-3/4" /></div>
      </section>
      <section>
        <SectionHeading />
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded-3xl border border-[#E5E5E5] bg-white p-5 shadow-2xs sm:p-6">
              <div className="flex justify-between gap-3"><Bar className="h-4 w-28" /><Bar className="h-5 w-16" /></div>
              <Bar className="mt-3 h-3 w-4/5" />
              <div className="mt-6 rounded-2xl bg-[#FAFAFB] p-4"><Bar className="h-3 w-full" /><Bar className="mt-3 h-2 w-full" /></div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-3xl border border-white bg-[#F3F4F5] p-5 shadow-[0_2px_4px_0px_#00000040] sm:p-8">
        <SectionHeading />
        <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <MetricCardSkeleton key={index} />)}
        </div>
      </section>
    </div>
  );
}
