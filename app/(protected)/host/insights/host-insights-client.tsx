"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  HostInsightsData,
  HostInsightsReviewsListPayload,
  HostInsightsReviewsPageData,
  InsightsTab,
} from "@/services/host-insights.service";
import type { DateRangePreset } from "@/lib/dashboard/reporting-filter";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { InsightsHeader } from "@/components/host/insights/insights-header";
import { InsightsTabNav } from "@/components/host/insights/insights-tab-nav";
import { InsightsReviewsTab } from "@/components/host/insights/insights-reviews-tab";
import { InsightsStatsTab } from "@/components/host/insights/insights-stats-tab";
import { InsightsOpportunitiesTab } from "@/components/host/insights/insights-opportunities-tab";
import { InsightsSuperhostTab } from "@/components/host/insights/insights-superhost-tab";
import { ReportingErrorState } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import {
  InsightsOpportunitiesSkeleton,
  InsightsReviewsSkeleton,
  InsightsStatsSkeleton,
  InsightsSuperhostSkeleton,
} from "@/components/host/insights/insights-page-skeleton";
import { formatReportingDate } from "@/lib/dashboard/formatters";

type InsightsPagePayload = HostInsightsData | HostInsightsReviewsPageData;

function isFullInsightsData(data: InsightsPagePayload): data is HostInsightsData {
  return "stats" in data && "superhost" in data;
}

interface HostInsightsClientProps {
  initialData: InsightsPagePayload;
  initialReviews?: HostInsightsReviewsListPayload;
}

export function HostInsightsClient({ initialData, initialReviews }: HostInsightsClientProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<InsightsTab | null>(null);

  const data = initialData;
  const fullData = isFullInsightsData(data) ? data : null;
  const [error, setError] = useState<string | null>(null);
  const [oppCountOverride, setOppCountOverride] = useState<{ base: number; count: number } | null>(null);
  const opportunitiesCount =
    oppCountOverride && oppCountOverride.base === data.opportunities.totalCount
      ? oppCountOverride.count
      : data.opportunities.totalCount;
  const setOpportunitiesCount = useCallback(
    (count: number) => setOppCountOverride({ base: data.opportunities.totalCount, count }),
    [data.opportunities.totalCount],
  );
  const { currency: globalDisplayCurrency } = useCurrency();
  const hasMountedCurrencySync = useRef(false);
  const prevGlobalCurrency = useRef(globalDisplayCurrency);
  const activePendingTab = isPending ? pendingTab : null;

  const query = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams]);
  const requestedTab = searchParams.get("tab");
  const requestedPeriod = searchParams.get("period") as DateRangePreset | null;
  const hasCustomRange =
    requestedPeriod === "custom" &&
    Boolean(searchParams.get("startDate")) &&
    Boolean(searchParams.get("endDate"));

  // The URL is the applied reporting-filter state. Server data is only the
  // fallback while a page is first rendered without explicit query params.
  const appliedPeriod: DateRangePreset = hasCustomRange
    ? "custom"
    : requestedPeriod && requestedPeriod !== "custom"
      ? requestedPeriod
      : data.reportingPeriod.preset;
  const appliedStartDate = hasCustomRange
    ? searchParams.get("startDate")!
    : data.reportingPeriod.startDateKey;
  const appliedEndDate = hasCustomRange
    ? searchParams.get("endDate")!
    : data.reportingPeriod.endDateKey;
  const appliedPeriodLabel = hasCustomRange
    ? `${formatReportingDate(appliedStartDate)} – ${formatReportingDate(appliedEndDate)}`
    : data.reportingPeriod.label;
  const activeTab: InsightsTab =
    requestedTab === "reviews" ||
    requestedTab === "stats" ||
    requestedTab === "opportunities" ||
    requestedTab === "superhost"
      ? requestedTab
      : data.activeTab || "reviews";

  const updateFilters = useCallback(
    (changes: Record<string, string | null>, nextTab?: InsightsTab) => {
      setError(null);
      if (nextTab) setPendingTab(nextTab);
      const next = new URLSearchParams(
        typeof window === "undefined" ? query : window.location.search,
      );
      Object.entries(changes).forEach(([key, value]) => {
        if (value) next.set(key, value);
        else next.delete(key);
      });

      startTransition(() => {
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      });
    },
    [pathname, query, router],
  );

  const handleTabChange = (newTab: InsightsTab) => {
    if (newTab === activeTab) return;
    updateFilters({ tab: newTab }, newTab);
  };

  const handleListingChange = (listingId: string | null) => {
    updateFilters({ propertyId: listingId });
  };

  const handlePeriodChange = (period: DateRangePreset) => {
    updateFilters({ period, startDate: null, endDate: null });
  };

  const handleCustomDateChange = (startDate: string, endDate: string) => {
    if (startDate && endDate && startDate > endDate) {
      setError(
        t(
          "host_insights_err_custom_date",
          "The custom start date must be on or before the end date.",
        ),
      );
      return;
    }
    updateFilters({ period: "custom", startDate: startDate || null, endDate: endDate || null });
  };

  // Sync currency changes ONLY after hydration, never overwriting an explicit URL
  // currency param during the initial localStorage hydration tick.
  useEffect(() => {
    if (!hasMountedCurrencySync.current) {
      hasMountedCurrencySync.current = true;
      prevGlobalCurrency.current = globalDisplayCurrency;
      return;
    }
    if (globalDisplayCurrency && prevGlobalCurrency.current !== globalDisplayCurrency) {
      prevGlobalCurrency.current = globalDisplayCurrency;
      const urlCurrency = new URLSearchParams(window.location.search).get("currency");
      if (urlCurrency && urlCurrency === globalDisplayCurrency) return;
      // Only refetch server data when viewing a currency-sensitive tab.
      if (activeTab === "reviews") return;
      const next = new URLSearchParams(window.location.search);
      next.set("currency", globalDisplayCurrency);
      startTransition(() => {
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      });
    }
  }, [activeTab, globalDisplayCurrency, pathname, router]);

  const showCrossTabSkeleton =
    (isPending && activePendingTab !== null && activePendingTab !== data.activeTab) ||
    (activeTab !== "reviews" && !fullData);
  const renderedTab = showCrossTabSkeleton ? (activePendingTab ?? activeTab) : activeTab;

  return (
    <div className="space-y-6 sm:space-y-7">
      <HostReportingNav
        activeSection="insights"
        listingId={data.selectedListingId}
        period={appliedPeriod}
        startDate={appliedStartDate}
        endDate={appliedEndDate}
        currency={query.get("currency") || globalDisplayCurrency}
      />

      {/* Header with Title and Filters */}
      <InsightsHeader
        activeTab={activeTab}
        listings={data.listings}
        selectedListingId={data.selectedListingId}
        onListingChange={handleListingChange}
        selectedPeriod={appliedPeriod}
        onPeriodChange={handlePeriodChange}
        startDate={appliedStartDate}
        endDate={appliedEndDate}
        onCustomDateChange={handleCustomDateChange}
        periodLabel={appliedPeriodLabel}
      />

      {/* 4-Tab Navigation */}
      <InsightsTabNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        reviewCount={data.reviews.totalReviewsCount}
        opportunitiesCount={opportunitiesCount}
      />

      {/* Error state */}
      {error && (
        <ReportingErrorState
          message={error}
          onRetry={() => router.refresh()}
          retryLabel={t("host_dash_retry", "Retry")}
        />
      )}

      {/* Active Tab View — keep UI visible during same-tab refreshes instead of blanking to a skeleton */}
      <div
        aria-busy={isPending}
        className={`transition-opacity duration-200 ${
          isPending && !showCrossTabSkeleton ? "pointer-events-none opacity-60" : "opacity-100"
        }`}
      >
        {showCrossTabSkeleton ? (
          <InsightsContentSkeleton tab={renderedTab} />
        ) : (
          <>
            {activeTab === "reviews" && (
              <InsightsReviewsTab
                data={data.reviews}
                periodLabel={appliedPeriodLabel}
                selectedListingId={data.selectedListingId}
                selectedPeriod={appliedPeriod}
                startDate={appliedPeriod === "custom" ? appliedStartDate : undefined}
                endDate={appliedPeriod === "custom" ? appliedEndDate : undefined}
                initialReviews={initialReviews}
                onShowAllReviews={() =>
                  updateFilters({ period: "last_12_months", startDate: null, endDate: null })
                }
              />
            )}

            {activeTab === "stats" && fullData && (
              <InsightsStatsTab
                data={fullData.stats}
                entitlements={fullData.entitlements}
                periodLabel={appliedPeriodLabel}
                reviews={fullData.reviews}
                opportunities={fullData.opportunities}
              />
            )}

            {activeTab === "opportunities" && fullData && (
              <InsightsOpportunitiesTab
                data={fullData.opportunities}
                selectedListingId={fullData.selectedListingId}
                onTotalCountChange={setOpportunitiesCount}
              />
            )}

            {activeTab === "superhost" && fullData && (
              <InsightsSuperhostTab data={fullData.superhost} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function InsightsContentSkeleton({ tab }: { tab: InsightsTab }) {
  if (tab === "stats") {
    return <InsightsStatsSkeleton />;
  }

  if (tab === "opportunities") {
    return <InsightsOpportunitiesSkeleton />;
  }

  if (tab === "superhost") {
    return <InsightsSuperhostSkeleton />;
  }

  return <InsightsReviewsSkeleton />;
}
