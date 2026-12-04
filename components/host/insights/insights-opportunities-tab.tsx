"use client";

import Link from "next/link";
import Image from "next/image";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { HostInsightsData } from "@/services/host-insights.service";
import type {
  HostOpportunitiesOverviewData,
  HostOpportunityItem,
  OpportunityCategory,
  OpportunityPriority,
  OpportunitySort,
  OpportunityStatus,
} from "@/services/host-opportunities.service";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatReportingDate } from "@/lib/dashboard/formatters";

interface InsightsOpportunitiesTabProps {
  data: HostInsightsData["opportunities"];
  selectedListingId?: string | null;
  onTotalCountChange?: (count: number) => void;
}

const categories: Array<{ id: OpportunityCategory; key: string; fallback: string }> = [
  { id: "ALL", key: "host_listings_tab_all", fallback: "All" },
  { id: "PRICING_AVAILABILITY", key: "host_insights_opp_cat_pricing", fallback: "Pricing & availability" },
  { id: "LISTING_QUALITY", key: "host_insights_opp_cat_quality", fallback: "Listing quality" },
  { id: "REVIEWS_GUEST_EXPERIENCE", key: "host_insights_opp_cat_reviews", fallback: "Reviews & guest experience" },
  { id: "SEARCH_CONVERSION", key: "host_insights_opp_cat_search", fallback: "Search & conversion" },
  { id: "COMPETITOR_UPDATES", key: "host_insights_opp_cat_competitor", fallback: "Competitor updates" },
];

const statuses: Array<{ id: OpportunityStatus; key: string; fallback: string }> = [
  { id: "ACTIVE", key: "host_active", fallback: "Active" },
  { id: "SNOOZED", key: "host_insights_opp_status_snoozed", fallback: "Snoozed" },
  { id: "RESOLVED", key: "host_res_center_status_resolved", fallback: "Resolved" },
  { id: "DISMISSED", key: "host_insights_opp_status_dismissed", fallback: "Dismissed" },
];

const priorities: Array<{ id: OpportunityPriority | "ALL"; key: string; fallback: string }> = [
  { id: "ALL", key: "host_insights_opp_prio_all", fallback: "All priorities" },
  { id: "CRITICAL", key: "host_insights_opp_prio_critical", fallback: "Critical" },
  { id: "HIGH", key: "host_insights_opp_prio_high", fallback: "High" },
  { id: "MEDIUM", key: "host_insights_opp_prio_medium", fallback: "Medium" },
  { id: "LOW", key: "host_insights_opp_prio_low", fallback: "Low" },
];

const sortOptions: Array<{ id: OpportunitySort; key: string; fallback: string }> = [
  { id: "PRIORITY", key: "host_insights_opp_sort_priority", fallback: "Recommended priority" },
  { id: "RECENT", key: "host_insights_opp_sort_recent", fallback: "Recently detected" },
  { id: "LISTING", key: "host_insights_opp_sort_listing", fallback: "Listing name" },
  { id: "CATEGORY", key: "host_category", fallback: "Category" },
];

function priorityClass(priority: OpportunityPriority) {
  if (priority === "CRITICAL") return "bg-rose-50 text-rose-800 border-rose-200";
  if (priority === "HIGH") return "bg-[#FEF9EE] text-[#B45309] border-[#FCDF9C]";
  if (priority === "MEDIUM") return "bg-sky-50 text-sky-800 border-sky-200";
  return "bg-[#F3F4F5] text-[#727272] border-[#EDEDED]";
}

function getCategoryMeta(category: OpportunityCategory) {
  return categories.find((entry) => entry.id === category);
}

function getPriorityMeta(priority: OpportunityPriority) {
  return priorities.find((entry) => entry.id === priority);
}

function oneWeekFromNow() {
  return new Date(Date.now() + 7 * 86400000).toISOString();
}

export function InsightsOpportunitiesTab({ data, selectedListingId, onTotalCountChange }: InsightsOpportunitiesTabProps) {
  const { t } = useLanguage();
  const [overview, setOverview] = useState<HostOpportunitiesOverviewData | null>(null);
  const [category, setCategory] = useState<OpportunityCategory>("ALL");
  const [priority, setPriority] = useState<OpportunityPriority | "ALL">("ALL");
  const [status, setStatus] = useState<OpportunityStatus>("ACTIVE");
  const [sort, setSort] = useState<OpportunitySort>("PRIORITY");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      category,
      status,
      sort,
      page: String(page),
      pageSize: "10",
    });
    if (selectedListingId) params.set("propertyId", selectedListingId);
    if (priority !== "ALL") params.set("priority", priority);
    try {
      const response = await fetch(`/api/v1/host/insights/opportunities?${params}`, {
        signal: controller.signal,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_insights_opp_err_load", "Unable to load opportunities."));
      setOverview(payload.data);
      onTotalCountChange?.(payload.data.summary.activeCount);
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) {
        setError(cause instanceof Error ? cause.message : t("host_insights_opp_err_load", "Unable to load opportunities."));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [category, onTotalCountChange, page, priority, selectedListingId, sort, status, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      requestRef.current?.abort();
    };
  }, [load]);

  const updateLifecycle = async (item: HostOpportunityItem, action: "dismiss" | "snooze") => {
    setIsUpdating(item.id);
    setMenuFor(null);
    try {
      const response = await fetch(`/api/v1/host/insights/opportunities/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opportunityId: item.id,
          listingId: item.listingId,
          ...(action === "snooze" ? { snoozedUntil: oneWeekFromNow() } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_insights_opp_err_update", "Unable to update this opportunity."));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_insights_opp_err_update", "Unable to update this opportunity."));
    } finally {
      setIsUpdating(null);
    }
  };

  const items = overview?.opportunities.items ?? [];
  const summary = overview?.summary ?? {
    activeCount: data.totalCount,
    highPriorityCount: 0,
    listingsNeedingAttentionCount: 0,
    resolvedCount: 0,
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* ── Section A: Title Header ── */}
      <section className="flex flex-col gap-2 border-b border-[#E5E5E5] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs sm:text-sm font-normal text-[#727272]">{t("host_insights_opp_eyebrow", "Actionable recommendations")}</p>
          <h2 className="mt-1 text-xl sm:text-2xl font-medium tracking-tight text-[#1F1F1F]">{t("host_insights_tab_opportunities", "Opportunities")}</h2>
          <p className="mt-1 text-xs sm:text-sm font-normal text-[#727272] leading-relaxed">
            {t("host_insights_opp_desc", "Discover practical ways to improve listing quality, boost search visibility, and increase hosting revenue.")}
          </p>
        </div>
        <div className="inline-flex self-start sm:self-auto items-center gap-1.5 rounded-full border border-[#EDEDED] bg-white px-3 py-1 text-xs font-medium text-[#727272] shadow-2xs">
          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>{t("host_insights_opp_realtime_badge", "Real-time listing analysis")}</span>
        </div>
      </section>

      {/* ── Section B: KPI Summary Cards (Refined to match Stats QuickStat surface) ── */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label={t("host_insights_opp_summary_aria", "Opportunity summary")}>
        <Summary
          label={t("host_insights_opp_kpi_active", "Active opportunities")}
          value={summary.activeCount}
          detail={t("host_insights_opp_kpi_active_desc", "Ready for your review")}
          accent={summary.activeCount > 0}
          icon={
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
          }
        />
        <Summary
          label={t("host_insights_opp_kpi_high_prio", "High priority")}
          value={summary.highPriorityCount}
          detail={t("host_insights_opp_kpi_high_prio_desc", "Urgent impact on booking performance")}
          accent={summary.highPriorityCount > 0}
          icon={
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2v20" />
              <path d="m17 5-5-3-5 3" />
              <path d="m17 19-5 3-5-3" />
            </svg>
          }
        />
        <Summary
          label={t("host_insights_opp_kpi_listings", "Listings needing attention")}
          value={summary.listingsNeedingAttentionCount}
          detail={t("host_insights_opp_kpi_listings_desc", "Properties with active suggestions")}
          icon={
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
          }
        />
        <Summary
          label={t("host_insights_opp_kpi_resolved", "Resolved opportunities")}
          value={summary.resolvedCount}
          detail={t("host_insights_opp_kpi_resolved_desc", "Completed hosting improvements")}
          icon={
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          }
        />
      </section>

      {/* ── Section C: Top Priority Spotlight ── */}
      {status === "ACTIVE" && overview?.topPriorities.length ? (
        <section className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E5E5] pb-3">
            <div>
              <p className="text-xs sm:text-sm font-normal text-[#727272]">{t("host_insights_opp_urgent_eyebrow", "Urgent actions")}</p>
              <h3 className="mt-0.5 text-lg sm:text-xl font-medium tracking-tight text-[#1F1F1F]">{t("host_insights_opp_top_title", "Top priority opportunities")}</h3>
            </div>
            <span className="text-xs font-normal text-[#727272]">
              {t("host_insights_opp_top_desc", "The most impactful improvements detected across your portfolio")}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
            {overview.topPriorities.map((item) => (
              <FeaturedItem key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {/* ── Section D: Full Opportunities Queue ── */}
      <section className="space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E5E5] pb-3">
          <div>
            <p className="text-xs sm:text-sm font-normal text-[#727272]">{t("host_insights_opp_queue_eyebrow", "Opportunities queue")}</p>
            <h3 className="mt-0.5 text-lg sm:text-xl font-medium tracking-tight text-[#1F1F1F]">
              {status === "ACTIVE" && overview?.topPriorities.length
                ? t("host_insights_opp_queue_all_active", "All active opportunities")
                : status === "ACTIVE"
                  ? t("host_insights_opp_queue_active", "Active opportunities")
                  : status === "SNOOZED"
                    ? t("host_insights_opp_queue_snoozed", "Snoozed opportunities")
                    : status === "RESOLVED"
                      ? t("host_insights_opp_queue_resolved", "Resolved opportunities")
                      : t("host_insights_opp_queue_dismissed", "Dismissed opportunities")}
            </h3>
          </div>
          <span className="text-xs font-normal text-[#727272]">
            {t("host_insights_opp_queue_hint", "Filter actionable items by category, priority level, or lifecycle status")}
          </span>
        </div>

        {/* Filter Toolbar: Category Pills + Styled Filter Dropdowns */}
        <div className="flex flex-col gap-4 rounded-3xl border border-zinc-200/80 bg-white p-3.5 sm:p-5">
          {/* Category Tabs */}
          <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("host_insights_opp_cat_aria", "Opportunity category")}>
            {categories.map((entry) => {
              const isSelected = category === entry.id;
              const count = entry.id === "ALL" && overview ? overview.opportunities.countsByCategory.ALL : undefined;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setCategory(entry.id);
                    setPage(1);
                  }}
                  className={`shrink-0 rounded-full px-3.5 sm:px-4 py-2 text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? "bg-[#1F1F1F] text-white shadow-2xs"
                      : "border border-[#D7D7D7] bg-white text-[#727272] hover:border-[#1F1F1F] hover:text-[#1F1F1F]"
                  }`}
                >
                  <span>{t(entry.key, entry.fallback)}</span>
                  {count !== undefined && (
                    <span
                      className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${
                        isSelected ? "bg-[#727272] text-white" : "bg-[#F3F4F5] text-[#1F1F1F]"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sub-Filters: Status, Priority, Sort (stacked full-width on mobile, inline on tablet+) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-1 w-full">
            <FilterPillSelect
              label={t("host_earnings_th_status", "Status")}
              value={status}
              options={statuses.map((opt) => ({ id: opt.id, label: t(opt.key, opt.fallback) }))}
              onChange={(next) => {
                setStatus(next);
                setPage(1);
              }}
            />
            <FilterPillSelect
              label={t("host_insights_opp_filter_priority", "Priority")}
              value={priority}
              options={priorities.map((opt) => ({ id: opt.id, label: t(opt.key, opt.fallback) }))}
              onChange={(next) => {
                setPriority(next);
                setPage(1);
              }}
            />
            <FilterPillSelect
              label={t("host_insights_opp_filter_sort", "Sort by")}
              value={sort}
              options={sortOptions.map((opt) => ({ id: opt.id, label: t(opt.key, opt.fallback) }))}
              onChange={(next) => {
                setSort(next);
                setPage(1);
              }}
            />
          </div>
        </div>

        {/* Error Alert */}
        {error ? (
          <div role="alert" className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void load()}
              className="cursor-pointer rounded-full bg-[#1F1F1F] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F]"
            >
              {t("host_dash_retry", "Retry")}
            </button>
          </div>
        ) : null}

        {/* Opportunities List Container */}
        {loading ? (
          <ListSkeleton />
        ) : items.length ? (
          <div className="overflow-hidden rounded-3xl border border-[#E5E5E5] bg-white shadow-2xs">
            <div className="divide-y divide-[#EDEDED]">
              {items.map((item) => (
                <OpportunityRow
                  key={`${item.status}:${item.id}`}
                  item={item}
                  menuOpen={menuFor === item.id}
                  isUpdating={isUpdating === item.id}
                  onMenu={() => setMenuFor(menuFor === item.id ? null : item.id)}
                  onDismiss={() => void updateLifecycle(item, "dismiss")}
                  onSnooze={() => void updateLifecycle(item, "snooze")}
                />
              ))}
            </div>
          </div>
        ) : (
          <EmptyState status={status} />
        )}

        {/* Pagination Bar */}
        {overview && overview.opportunities.totalPages > 1 ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[#EDEDED] pt-6 text-xs">
            <span className="font-mono text-[#727272] text-center sm:text-left">
              {t("host_listings_page_info", { page: overview.opportunities.page, totalPages: overview.opportunities.totalPages }, "Page {page} of {totalPages}")}
            </span>
            <div className="flex justify-center sm:justify-end gap-2">
              <button
                type="button"
                disabled={overview.opportunities.page === 1}
                onClick={() => setPage(overview.opportunities.page - 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7] bg-white px-4 py-2 font-medium text-[#1F1F1F] shadow-2xs transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <svg
                  className="size-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                <span>{t("host_res_center_btn_prev", "Previous")}</span>
              </button>
              <button
                type="button"
                disabled={overview.opportunities.page === overview.opportunities.totalPages}
                onClick={() => setPage(overview.opportunities.page + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7] bg-white px-4 py-2 font-medium text-[#1F1F1F] shadow-2xs transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <span>{t("host_res_center_btn_next", "Next")}</span>
                <svg
                  className="size-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Summary({
  label,
  value,
  detail,
  icon,
  accent = false,
}: {
  label: string;
  value: number;
  detail: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="group flex h-full flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 min-[380px]:p-4 sm:p-5 transition-all duration-300">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs sm:text-sm font-normal text-[#727272] truncate">{label}</p>
        <span
          className={`flex size-7 shrink-0 items-center justify-center rounded-full border transition-all ${
            accent
              ? "border-[#FCDF9C] bg-[#FCDF9C] text-[#1F1F1F]"
              : "border-[#EDEDED] bg-white text-[#727272]"
          }`}
        >
          {icon}
        </span>
      </div>
      <div>
        <p className="mt-2.5 sm:mt-4 text-xl min-[380px]:text-2xl sm:text-3xl font-medium tracking-tight text-[#1F1F1F]">
          {value}
        </p>
        <p className="mt-1 text-[11px] sm:text-xs font-normal leading-relaxed text-[#727272] line-clamp-1 min-[420px]:line-clamp-none">{detail}</p>
      </div>
    </div>
  );
}

function FilterPillSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (val: T) => void;
}) {
  const currentLabel = options.find((opt) => opt.id === value)?.label || value;
  return (
    <div className="relative w-full sm:w-auto text-left">
      <div className="group flex h-10 w-full sm:w-auto items-center justify-between gap-2.5 rounded-full border border-[#D7D7D7] bg-white px-3.5 text-xs font-medium text-[#1F1F1F] shadow-2xs transition-all hover:border-[#1F1F1F] focus-within:border-[#1F1F1F] cursor-pointer">
        <span className="truncate">
          <span className="text-[#727272] font-normal mr-1">{label}:</span>
          <span>{currentLabel}</span>
        </span>
        <svg
          className="size-3.5 shrink-0 text-[#727272] transition-colors group-hover:text-[#1F1F1F]"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          aria-label={label}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function FeaturedItem({ item }: { item: HostOpportunityItem }) {
  const { t } = useLanguage();
  const catMeta = getCategoryMeta(item.category);
  const prioMeta = getPriorityMeta(item.priority);
  return (
    <article className="group flex h-full flex-col justify-between rounded-3xl border border-[#E5E5E5] bg-white p-5 sm:p-6 shadow-2xs transition-all duration-300 hover:border-[#1F1F1F] hover:shadow-xs">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium shrink-0 ${priorityClass(item.priority)}`}>
              {prioMeta ? t(prioMeta.key, prioMeta.fallback) : item.priority}
            </span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#727272]">
              {catMeta ? t(catMeta.key, catMeta.fallback) : item.category}
            </span>
          </div>
          <span className="truncate text-xs font-normal text-[#727272] bg-[#FAFAFB] border border-[#EDEDED] px-2.5 py-0.5 rounded-full max-w-[170px] sm:max-w-[200px]">
            {item.listingTitle}
          </span>
        </div>
        <h4 className="mt-3 text-base sm:text-lg font-medium text-[#1F1F1F] leading-snug">
          {item.title}
        </h4>
        <div className="mt-3.5 rounded-2xl border border-[#EDEDED] bg-[#FAFAFB] p-3 sm:p-3.5">
          <div className="flex items-start gap-2.5">
            <svg
              className="size-4 shrink-0 text-[#1F1F1F] mt-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-medium text-[#1F1F1F]">{t("host_insights_opp_why_matters", "Why it matters:")} </span>
              <span className="text-[#727272] leading-relaxed">{item.evidence}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 sm:mt-5 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-3 border-t border-[#EDEDED] pt-3">
        <Link
          href={item.actionHref}
          className="group/btn inline-flex w-full min-[420px]:w-auto justify-center items-center gap-2 rounded-full bg-[#1F1F1F] px-5 py-2 text-xs font-medium text-white shadow-2xs transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F]"
        >
          <span>{item.actionLabel}</span>
          <svg
            className="size-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </Link>
        <span className="text-xs font-normal text-[#727272] text-right">{t("host_insights_opp_impact_high", "Impact: High")}</span>
      </div>
    </article>
  );
}

function OpportunityRow({
  item,
  menuOpen,
  isUpdating,
  onMenu,
  onDismiss,
  onSnooze,
}: {
  item: HostOpportunityItem;
  menuOpen: boolean;
  isUpdating: boolean;
  onMenu: () => void;
  onDismiss: () => void;
  onSnooze: () => void;
}) {
  const { t } = useLanguage();
  const catMeta = getCategoryMeta(item.category);
  const prioMeta = getPriorityMeta(item.priority);
  return (
    <article className="group relative flex flex-col gap-4 p-4.5 sm:p-6 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-[#FAFAFB]">
      <div className="min-w-0 flex-1 flex items-start gap-3.5">
        {item.listingPhoto ? (
          <Image
            src={item.listingPhoto}
            alt={item.listingTitle}
            width={48}
            height={48}
            className="hidden sm:block size-12 shrink-0 rounded-xl object-cover border border-zinc-200/80"
          />
        ) : (
          <div className="hidden sm:flex size-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-xs text-zinc-500 border border-zinc-200/60">
            Home
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium shrink-0 ${priorityClass(item.priority)}`}>
              {prioMeta ? t(prioMeta.key, prioMeta.fallback) : item.priority}
            </span>
            <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1F1F] shrink-0">
              {catMeta ? t(catMeta.key, catMeta.fallback) : item.category}
            </span>
            {item.isPublished !== undefined && (
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium shrink-0 ${item.isPublished ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"}`}>
                {item.isPublished ? "Active listing" : "Draft listing"}
              </span>
            )}
            <span className="text-xs text-[#727272] truncate max-w-[180px] sm:max-w-[240px]">
              {item.listingTitle}
            </span>
          </div>
          <h3 className="mt-2 text-base font-medium text-[#1F1F1F]">{item.title}</h3>
          <p className="mt-1 text-xs sm:text-sm font-normal text-[#727272] leading-relaxed">{item.description}</p>
          <div className="mt-2.5 flex flex-col min-[480px]:flex-row min-[480px]:flex-wrap min-[480px]:items-center gap-x-4 gap-y-1 text-xs text-[#727272]">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span className="font-medium text-[#1F1F1F] shrink-0">{t("host_insights_opp_evidence_label", "Evidence:")}</span>
              <span className="truncate">{item.evidence}</span>
            </span>
            {item.snoozedUntil && (
              <span className="inline-flex items-center gap-1 text-[#D97706] shrink-0">
                <svg className="size-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>{t("host_insights_opp_snoozed_until", { date: formatReportingDate(item.snoozedUntil) }, "Snoozed until {date}")}</span>
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2.5 pt-1 sm:pt-0 w-full sm:w-auto shrink-0 justify-between sm:justify-start">
        <Link
          href={item.actionHref}
          className="group/btn flex-1 sm:flex-initial inline-flex justify-center items-center gap-1.5 rounded-full bg-[#1F1F1F] px-4.5 py-2 text-xs font-medium text-white shadow-2xs transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F]"
        >
          <span>{item.actionLabel}</span>
          <svg
            className="size-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </Link>
        {item.status === "ACTIVE" && item.dismissible && (
          <div className="relative shrink-0">
            <button
              type="button"
              aria-label={t("host_insights_opp_more_actions_aria", { title: item.title }, "More actions for {title}")}
              onClick={onMenu}
              className="flex size-8 items-center justify-center rounded-full border border-[#D7D7D7] bg-white text-[#727272] transition-colors hover:border-[#1F1F1F] hover:text-[#1F1F1F] cursor-pointer"
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="19" cy="12" r="1.5" />
                <circle cx="5" cy="12" r="1.5" />
              </svg>
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-10 mt-1.5 w-36 rounded-2xl border border-[#E5E5E5] bg-white p-1.5 shadow-lg animate-in fade-in-0 zoom-in-95 duration-100">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={onSnooze}
                  className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-[#1F1F1F] hover:bg-[#F9F9F9] disabled:opacity-50 cursor-pointer"
                >
                  {t("host_insights_opp_snooze_7d", "Snooze 7 days")}
                </button>
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={onDismiss}
                  className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                >
                  {t("common_dismiss", "Dismiss")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function EmptyState({ status }: { status: OpportunityStatus }) {
  const { t } = useLanguage();
  return (
    <div className="rounded-3xl border border-dashed border-[#D7D7D7] bg-[#FAFAFB] p-10 sm:p-14 text-center shadow-2xs">
      <div className="mx-auto mb-3.5 flex size-12 items-center justify-center rounded-full border border-[#EDEDED] bg-white text-[#1F1F1F] shadow-2xs">
        <svg
          className="size-6 text-[#727272]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </div>
      <h3 className="text-base font-medium text-[#1F1F1F]">
        {status === "ACTIVE"
          ? t("host_insights_opp_empty_active", "No active opportunities")
          : status === "SNOOZED"
            ? t("host_insights_opp_empty_snoozed", "No snoozed opportunities")
            : status === "RESOLVED"
              ? t("host_insights_opp_empty_resolved", "No resolved opportunities")
              : t("host_insights_opp_empty_dismissed", "No dismissed opportunities")}
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm font-normal text-[#727272] leading-relaxed">
        {status === "ACTIVE"
          ? t("host_insights_opp_empty_active_desc", "Your portfolio is currently well optimized. Check back as new guest searches and competitor changes are detected.")
          : t("host_insights_opp_empty_other_desc", "Items with this lifecycle status will appear here.")}
      </p>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl border border-[#E5E5E5] bg-white animate-pulse shadow-2xs">
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex flex-col gap-3 border-b border-[#EDEDED] p-4.5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2.5 flex-1">
            <div className="flex gap-2">
              <div className="h-5 w-16 rounded-full bg-[#F3F4F5]" />
              <div className="h-5 w-24 rounded-full bg-[#F3F4F5]" />
            </div>
            <div className="h-4 w-2/5 rounded bg-[#F3F4F5]" />
            <div className="h-3 w-3/5 rounded bg-[#FAFAFA]" />
          </div>
          <div className="h-9 w-28 rounded-full bg-[#F3F4F5]" />
        </div>
      ))}
    </div>
  );
}
