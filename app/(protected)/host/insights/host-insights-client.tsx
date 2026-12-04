"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { HostInsightsData, InsightsTab } from "@/services/host-insights.service";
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

interface HostInsightsClientProps {
  initialData: HostInsightsData;
}

export function HostInsightsClient({ initialData }: HostInsightsClientProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const data = initialData;
  const [error, setError] = useState<string | null>(null);
  const [opportunitiesCount, setOpportunitiesCount] = useState(data.opportunities.totalCount);
  const { currency: globalDisplayCurrency } = useCurrency();
  const prevGlobalCurrency = useRef(globalDisplayCurrency);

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
  const activeTab: InsightsTab = requestedTab === "reviews" || requestedTab === "stats" || requestedTab === "opportunities" || requestedTab === "superhost"
    ? requestedTab
    : data.activeTab || "reviews";

  const updateFilters = useCallback((changes: Record<string, string | null>) => {
    setError(null);
    // Read the browser location at the moment of interaction. A pending
    // currency or tab transition must not overwrite a just-applied custom
    // range with an older `useSearchParams()` snapshot.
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
  }, [pathname, query, router]);

  const handleTabChange = (newTab: InsightsTab) => {
    updateFilters({ tab: newTab });
  };

  const handleListingChange = (listingId: string | null) => {
    updateFilters({ propertyId: listingId });
  };

  const handlePeriodChange = (period: DateRangePreset) => {
    updateFilters({ period, startDate: null, endDate: null });
  };

  const handleCustomDateChange = (startDate: string, endDate: string) => {
    if (startDate && endDate && startDate > endDate) {
      setError(t("host_insights_err_custom_date", "The custom start date must be on or before the end date."));
      return;
    }
    updateFilters({ period: "custom", startDate: startDate || null, endDate: endDate || null });
  };

  // Real-time synchronization: when the user changes main currency in the global "Languages & currency" modal
  useEffect(() => {
    if (globalDisplayCurrency && prevGlobalCurrency.current !== globalDisplayCurrency) {
      prevGlobalCurrency.current = globalDisplayCurrency;
      updateFilters({ currency: globalDisplayCurrency });
    }
  }, [globalDisplayCurrency, updateFilters]);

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
      {error && <ReportingErrorState message={error} onRetry={() => router.refresh()} retryLabel={t("host_dash_retry", "Retry")} />}

      {/* Active Tab View */}
      <div aria-busy={isPending} className={`transition-opacity duration-200 ${isPending ? "opacity-60" : "opacity-100"}`}>
        {isPending ? <InsightsContentSkeleton tab={activeTab} /> : <>
        {activeTab === "reviews" && (
          <InsightsReviewsTab
            data={data.reviews}
            periodLabel={appliedPeriodLabel}
            selectedListingId={data.selectedListingId}
            selectedPeriod={data.reportingPeriod.preset}
            startDate={query.get("startDate") || undefined}
            endDate={query.get("endDate") || undefined}
            onShowAllReviews={() => updateFilters({ period: "last_12_months", startDate: null, endDate: null })}
          />
        )}

        {activeTab === "stats" && (
          <InsightsStatsTab
            data={data.stats}
            entitlements={data.entitlements}
            periodLabel={appliedPeriodLabel}
            reviews={data.reviews}
            opportunities={data.opportunities}
          />
        )}

        {activeTab === "opportunities" && (
          <InsightsOpportunitiesTab
            data={data.opportunities}
            selectedListingId={data.selectedListingId}
            onTotalCountChange={setOpportunitiesCount}
          />
        )}

        {activeTab === "superhost" && (
          <InsightsSuperhostTab data={data.superhost} />
        )}
        </>}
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
