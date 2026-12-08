"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { HostDashboardData } from "@/services/host-dashboard.service";
import type { ListingDTO } from "@/services/mappers";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import type { DateRangePreset } from "@/lib/dashboard/reporting-filter";
import { MetricTrend, ReportingErrorState, ReportingNavigationArrow, StatusBadge } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import { PropertySelector, type PropertyListingOption } from "@/components/host/reporting/property-selector";
import {
  describeListingStatus,
  describePayoutStatus,
  formatExactCurrency,
  formatPercentage,
  formatRating,
  formatResponseDuration,
  formatStayNights,
} from "@/lib/dashboard/formatters";

interface HostKpiOverviewProps {
  initialData?: HostDashboardData | null;
  appliedPropertyId?: string | null;
  initialStartDate?: string | null;
  initialEndDate?: string | null;
  listings?: ListingDTO[];
  onSelectBookingId?: (bookingId: string) => void;
  /** Development-only visual fixtures must never call protected reporting APIs. */
  disableRemoteRefresh?: boolean;
}

const primaryKpiGridClass =
  "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4";
const secondaryKpiGridClass =
  "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";
const cardClass =
  "flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.03)]";
const insetSurfaceClass = "rounded-xl bg-zinc-50/70";
function dashboardScopeKey(
  listingId: string | null | undefined,
  period: string = "this_month",
  startDate?: string | null,
  endDate?: string | null,
  currency?: string | null,
) {
  return `${listingId ?? "all-properties"}:${period}:${startDate ?? ""}:${endDate ?? ""}:${currency ?? ""}`;
}

function formatCurrency(cents: number, currency = "SAR") {
  return `${currency} ${(cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function reportingLocale(language: string, selectedLangLabel: string) {
  if (language === "ar") return "ar-EG";
  if (language === "hi") return "hi-IN";
  if (language === "en") return selectedLangLabel === "English (UK)" ? "en-GB" : "en-US";
  return language;
}

function formatShortReportingDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

type DashboardTranslation = (key: string, fallback?: string) => string;

const DATE_PRESETS: Array<{ id: DateRangePreset; labelKey: string; fallback: string }> = [
  { id: "this_month", labelKey: "host_dash_filter_this_month", fallback: "This month" },
  { id: "last_month", labelKey: "host_dash_filter_last_month", fallback: "Last month" },
  { id: "last_7_days", labelKey: "host_dash_filter_last_7_days", fallback: "Last 7 days" },
  { id: "last_30_days", labelKey: "host_dash_filter_last_30_days", fallback: "Last 30 days" },
  { id: "last_90_days", labelKey: "host_dash_filter_last_90_days", fallback: "Last 90 days" },
  { id: "this_year", labelKey: "host_dash_filter_this_year", fallback: "This year" },
  { id: "custom", labelKey: "host_dash_filter_custom", fallback: "Custom range" },
];

export function HostKpiOverview({
  initialData,
  appliedPropertyId,
  initialStartDate,
  initialEndDate,
  listings = [],
  onSelectBookingId,
  disableRemoteRefresh = false,
}: HostKpiOverviewProps) {
  const { t: rawT, language, selectedLangLabel } = useLanguage();
  const t: DashboardTranslation = (key, fallback) => rawT(key as TranslationKey, fallback) || fallback || "";
  const dashboardLocale = reportingLocale(language, selectedLangLabel);

  const [data, setData] = useState<HostDashboardData | null>(initialData || null);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    appliedPropertyId || initialData?.filterListingId || null,
  );
  const [selectedPeriod, setSelectedPeriod] = useState<DateRangePreset>(
    initialData?.reportingPeriod?.preset || "this_month",
  );
  const [selectedCurrency, setSelectedCurrency] = useState<string>(
    initialData?.filterCurrency || "",
  );
  const [customStartDate, setCustomStartDate] = useState<string>(initialStartDate || "");
  const [customEndDate, setCustomEndDate] = useState<string>(initialEndDate || "");
  const [showCustomModal, setShowCustomModal] = useState(false);

  const [loading, setLoading] = useState(() => !initialData);
  const [error, setError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);

  const [dataScopeKey, setDataScopeKey] = useState(() =>
    dashboardScopeKey(
      appliedPropertyId || initialData?.filterListingId,
      initialData?.reportingPeriod?.preset || "this_month",
      initialStartDate,
      initialEndDate,
      initialData?.filterCurrency,
    ),
  );

  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [trendMode, setTrendMode] = useState<"earnings" | "occupancy">("earnings");
  const [scheduleTab, setScheduleTab] = useState<"check_ins" | "check_outs">("check_ins");

  const dateDropdownRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isInitialMount = useRef(true);
  const requestIdRef = useRef(0);

  // Sync initial query params from URL if on client
  useEffect(() => {
    if (typeof window === "undefined") return;
    const search = new URLSearchParams(window.location.search);
    const urlPropertyId = search.get("propertyId") || search.get("listingId");
    const urlPeriod = search.get("period") as DateRangePreset | null;
    const urlStart = search.get("startDate");
    const urlEnd = search.get("endDate");
    const urlCurrency = search.get("currency");

    const timer = window.setTimeout(() => {
      if (urlPropertyId) setSelectedPropertyId((current) => current === urlPropertyId ? current : urlPropertyId);
      if (urlPeriod) setSelectedPeriod((current) => current === urlPeriod ? current : urlPeriod);
      if (urlStart) setCustomStartDate(urlStart);
      if (urlEnd) setCustomEndDate(urlEnd);
      if (urlCurrency) setSelectedCurrency((current) => current === urlCurrency ? current : urlCurrency);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Update browser URL query params without reloading
  const updateUrlHistory = (
    propId: string | null,
    period: DateRangePreset,
    start?: string,
    end?: string,
    currency?: string,
  ) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (propId) url.searchParams.set("propertyId", propId);
    else {
      url.searchParams.delete("propertyId");
      url.searchParams.delete("listingId");
    }

    if (period && period !== "this_month") url.searchParams.set("period", period);
    else url.searchParams.delete("period");

    if (period === "custom" && start && end) {
      url.searchParams.set("startDate", start);
      url.searchParams.set("endDate", end);
    } else {
      url.searchParams.delete("startDate");
      url.searchParams.delete("endDate");
    }
    if (currency) url.searchParams.set("currency", currency);
    else url.searchParams.delete("currency");

    window.history.replaceState({}, "", url.toString());
  };

  useEffect(() => {
    const scopeKey = dashboardScopeKey(
      selectedPropertyId,
      selectedPeriod,
      selectedPeriod === "custom" ? customStartDate : undefined,
      selectedPeriod === "custom" ? customEndDate : undefined,
      selectedCurrency,
    );

    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (initialData) {
        return;
      }
    }

    if (disableRemoteRefresh) {
      // Fixture filters still update their local/URL state for interaction
      // coverage, but their deterministic data must remain self-contained.
      setDataScopeKey(scopeKey);
      setLoading(false);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedPeriod) params.set("period", selectedPeriod);
    if (selectedPeriod === "custom" && customStartDate && customEndDate) {
      params.set("startDate", customStartDate);
      params.set("endDate", customEndDate);
    }
    if (selectedCurrency) params.set("currency", selectedCurrency);

    const query = params.toString() ? `?${params.toString()}` : "";

    fetch(`/api/v1/host/dashboard${query}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(
            body?.error?.message ||
              t("host_dash_could_not_load", "Could not load performance metrics"),
          );
        }
        return res.json();
      })
      .then((payload) => {
        if (requestId !== requestIdRef.current || !payload?.success || !payload?.data) return;
        setData(payload.data);
        if (payload.data.filterCurrency && payload.data.filterCurrency !== selectedCurrency) {
          setSelectedCurrency(payload.data.filterCurrency);
        }
        setDataScopeKey(scopeKey);
      })
      .catch((err) => {
        if (requestId === requestIdRef.current && err.name !== "AbortError") {
          setError(
            err.message ||
              t("host_dash_could_not_load", "Could not load performance metrics"),
          );
        }
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });

    return () => controller.abort();
    // `initialData` is deliberately only used to avoid the first duplicate request;
    // filter changes (rather than incoming server props) are the refresh contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPropertyId, selectedPeriod, customStartDate, customEndDate, selectedCurrency, reloadVersion]);

  const kpis = data?.kpis;
  const propertyOptions: PropertyListingOption[] =
    listings.length > 0
      ? listings.map((listing) => ({
          id: listing.id,
          title: listing.title,
          photo: Array.isArray(listing.photos) && listing.photos[0] ? String(listing.photos[0]) : null,
          city: listing.city || null,
          country: listing.country || null,
          status: listing.status || null,
        }))
      : data?.listings && data.listings.length > 0
        ? data.listings
        : (initialData?.listingHealth.listings ?? data?.listingHealth.listings ?? []).map(
            (listing) => ({
              id: listing.listingId,
              title: listing.title,
              photo: listing.coverPhotoUrl ?? null,
              status: listing.status ?? null,
            }),
          );
  const currentListing = selectedPropertyId
    ? propertyOptions.find((listing) => listing.id === selectedPropertyId)
    : null;
  const selectedScopeKey = dashboardScopeKey(
    selectedPropertyId,
    selectedPeriod,
    selectedPeriod === "custom" ? customStartDate : undefined,
    selectedPeriod === "custom" ? customEndDate : undefined,
    selectedCurrency,
  );
  const isRefreshing = loading || dataScopeKey !== selectedScopeKey;

  // Dropdown dismiss handlers
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dateDropdownRef.current &&
        !dateDropdownRef.current.contains(event.target as Node)
      ) {
        setDateDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectProperty = (propertyId: string | null) => {
    setSelectedPropertyId(propertyId);
    updateUrlHistory(propertyId, selectedPeriod, customStartDate, customEndDate, selectedCurrency);
  };

  const handleSelectPeriod = (period: DateRangePreset) => {
    setDateDropdownOpen(false);
    if (period === "custom") {
      setShowCustomModal(true);
      return;
    }
    setSelectedPeriod(period);
    updateUrlHistory(selectedPropertyId, period, undefined, undefined, selectedCurrency);
  };

  const handleApplyCustomDates = (e: React.FormEvent) => {
    e.preventDefault();
    if (customStartDate && customEndDate && customStartDate <= customEndDate) {
      setSelectedPeriod("custom");
      setShowCustomModal(false);
      updateUrlHistory(selectedPropertyId, "custom", customStartDate, customEndDate, selectedCurrency);
    }
  };

  const retryPropertyAnalytics = () => {
    setReloadVersion((prev) => prev + 1);
  };

  if (loading && !data) {
    return <HostDashboardOverviewSkeleton />;
  }

  if (error && !data) {
    return (
      <section
        role="alert"
        aria-live="polite"
        className="mx-auto mb-10 w-full rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900 font-sans"
      >
        <p className="font-medium text-base">{t("host_dash_load_failed", "Unable to load dashboard")}</p>
        <p className="mt-1 text-[#727272]">{error}</p>
        <button
          type="button"
          onClick={retryPropertyAnalytics}
          className="mt-4 inline-flex items-center rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white transition hover:bg-black"
        >
          {t("host_dash_retry", "Retry")}
        </button>
      </section>
    );
  }

  if (!kpis || !data) return null;

  const {
    guestAnalytics,
    guestFavoriteSummary,
    listingHealth,
    reviews,
    superhostEvaluation,
    thisMonthSnapshot,
  } = data;

  const selectedHealthListing = selectedPropertyId
    ? listingHealth.listings.find((listing) => listing.listingId === selectedPropertyId)
    : listingHealth.listings[0];
  const selectedFavorite = selectedPropertyId
    ? guestFavoriteSummary.find((listing) => listing.listingId === selectedPropertyId)
    : guestFavoriteSummary[0];
  const officialGuestFavorites = guestFavoriteSummary.filter((listing) => listing.officialStatus).length;

  const activePeriodConfig = DATE_PRESETS.find((p) => p.id === selectedPeriod) || DATE_PRESETS[0];

  const buildEarningsHref = (tab?: string) => {
    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedCurrency) params.set("currency", selectedCurrency);
    // Earnings accepts timeframe filters rather than dashboard presets. Passing
    // the resolved bounds preserves the exact URL-selected period rather than
    // silently reverting to its monthly default.
    params.set("timeframe", "custom");
    params.set("startDate", data.reportingPeriod.startDateKey);
    params.set("endDate", data.reportingPeriod.endDateKey);
    if (tab) params.set("tab", tab);
    const query = params.toString();
    return `/host/earnings${query ? `?${query}` : ""}`;
  };

  const buildUpcomingPayoutsHref = () => {
    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedCurrency) params.set("currency", selectedCurrency);
    const query = params.toString();
    return `/host/earnings/upcoming${query ? `?${query}` : ""}`;
  };

  const buildCalendarHref = () => {
    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    const query = params.toString();
    return `/host/calendar${query ? `?${query}` : ""}`;
  };

  const buildInsightsHref = (tab: "stats" | "reviews" | "opportunities" | "superhost" = "stats") => {
    const params = new URLSearchParams();
    params.set("tab", tab);
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedPeriod && selectedPeriod !== "this_month") params.set("period", selectedPeriod);
    if (selectedPeriod === "custom") {
      if (customStartDate) params.set("startDate", customStartDate);
      if (customEndDate) params.set("endDate", customEndDate);
    }
    if (selectedCurrency) params.set("currency", selectedCurrency);
    const query = params.toString();
    return `/host/insights?${query}`;
  };

  const buildStatMetricHref = (metric: string) => {
    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedPeriod && selectedPeriod !== "this_month") params.set("period", selectedPeriod);
    if (selectedPeriod === "custom") {
      if (customStartDate) params.set("startDate", customStartDate);
      if (customEndDate) params.set("endDate", customEndDate);
    }
    if (selectedCurrency) params.set("currency", selectedCurrency);
    const query = params.toString();
    return `/host/insights/stats/${metric}${query ? `?${query}` : ""}`;
  };

  const buildPlusHref = (basePath: string) => {
    const params = new URLSearchParams();
    if (selectedPropertyId) params.set("propertyId", selectedPropertyId);
    if (selectedPeriod && selectedPeriod !== "this_month") params.set("period", selectedPeriod);
    if (selectedPeriod === "custom") {
      if (customStartDate) params.set("startDate", customStartDate);
      if (customEndDate) params.set("endDate", customEndDate);
    }
    if (selectedCurrency) params.set("currency", selectedCurrency);
    const query = params.toString();
    return `${basePath}${query ? `?${query}` : ""}`;
  };

  const earningsHref = buildEarningsHref();

  return (
    <section
      aria-label={t("host_dash_aria_summary", "Host performance and earnings summary")}
      className="mx-auto mb-10 w-full font-sans"
    >
      <HostReportingNav
        activeSection="dashboard"
        listingId={selectedPropertyId}
        period={selectedPeriod}
        startDate={selectedPeriod === "custom" ? customStartDate : data.reportingPeriod.startDateKey}
        endDate={selectedPeriod === "custom" ? customEndDate : data.reportingPeriod.endDateKey}
        currency={selectedCurrency || data.filterCurrency}
        className="mb-5"
      />

      {/* Header and Controls */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-5 rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-5 sm:mb-7 sm:px-7 sm:py-6">
        <div>
          <div className="flex items-center gap-2.5">
            <p className="text-xs font-medium text-[#727272]">
              {t("host_dash_subhead", "Hosting dashboard")}
            </p>
            {data.isAccountInGoodStanding && (
              <StatusBadge tone="success">{t("host_dash_good_standing", "Good standing")}</StatusBadge>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F] sm:text-3xl">
            {t("host_dash_header_title", "Performance overview")}
          </h1>
          <p className="mt-1 text-sm text-[#727272]">
            {currentListing ? currentListing.title : t("host_dash_all_properties", "All properties")} ·{" "}
            <span className="font-medium text-[#1F1F1F]">{data.reportingPeriod.label}</span>
          </p>
        </div>

        {/* Filter Controls: Property and Reporting Period */}
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Property Selector Dropdown */}
          <PropertySelector
            listings={propertyOptions}
            selectedListingId={selectedPropertyId}
            onSelect={handleSelectProperty}
            align="responsive"
            className="w-full sm:w-auto"
          />

          {/* Date Range Filter Dropdown */}
          <div ref={dateDropdownRef} className="relative">
            <button
              type="button"
              aria-label={t("host_dash_filter_date_aria", "Filter dashboard by date range")}
              aria-expanded={dateDropdownOpen}
              aria-haspopup="listbox"
              onClick={() => setDateDropdownOpen((prev) => !prev)}
              className="inline-flex h-11 min-w-32 items-center justify-between gap-2 rounded-full border border-zinc-200/90 bg-white px-4 text-xs sm:text-sm font-medium text-[#1F1F1F] hover:border-[#1F1F1F] transition-colors cursor-pointer outline-none shadow-2xs"
            >
              <span className="truncate">{t(activePeriodConfig.labelKey, activePeriodConfig.fallback)}</span>
              <svg
                className={`size-3.5 shrink-0 text-[#727272] transition-transform duration-200 ${
                  dateDropdownOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {dateDropdownOpen && (
              <div
                role="listbox"
                aria-label={t("host_dash_filter_date_aria", "Filter dashboard by date range")}
                className="visible-scrollbar absolute right-0 top-full z-50 mt-1.5 w-48 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl"
              >
                {DATE_PRESETS.map((preset) => {
                  const isSelected = selectedPeriod === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelectPeriod(preset.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#FDE29B] font-medium text-[#1F1F1F]"
                          : "text-[#1F1F1F] hover:bg-[#F3F4F6]"
                      }`}
                    >
                      <span>{t(preset.labelKey, preset.fallback)}</span>
                      {isSelected && (
                        <svg className="size-4 shrink-0 text-[#1F1F1F]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* {data.availableCurrencies.length > 1 && (
            <label className="sr-only" htmlFor="dashboard-currency">Settlement currency</label>
          )}
          {data.availableCurrencies.length > 1 && (
            <select
              id="dashboard-currency"
              aria-label="Filter dashboard by settlement currency"
              value={selectedCurrency || data.filterCurrency}
              onChange={(event) => handleSelectCurrency(event.target.value)}
              className="h-10 rounded-full border border-zinc-300 bg-white px-3.5 text-xs font-medium text-[#1F1F1F] shadow-2xs outline-none hover:border-zinc-500 sm:text-sm"
            >
              {data.availableCurrencies.map((currency) => (
                <option key={currency} value={currency}>{currency}</option>
              ))}
            </select>
          )} */}

          {loading && (
            <span
              role="status"
              aria-label={t("host_dash_updating_aria", "Updating property analytics")}
              className="size-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700"
            />
          )}
        </div>
      </header>



      {error && dataScopeKey !== selectedScopeKey && (
        <div className="mb-4">
          <ReportingErrorState
            message={t("host_dash_error_refresh", "Couldn’t refresh analytics for this property.")}
            onRetry={retryPropertyAnalytics}
            retryLabel={t("host_dash_retry", "Retry")}
          />
        </div>
      )}

      {/* 2. Key Performance Overview */}
      <div className={primaryKpiGridClass}>
        <PrimaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_period_earnings", "Selected-period earnings")}
          period={kpis.monthlyEarnings.periodLabel}
          value={formatCurrency(kpis.monthlyEarnings.amountCents, kpis.monthlyEarnings.currency)}
          detail={
            kpis.monthlyEarnings.changePercentage === null
              ? t("host_dash_kpi_completed_stays_month", "Completed stays in period")
              : `${kpis.monthlyEarnings.changePercentage >= 0 ? "+" : ""}${kpis.monthlyEarnings.changePercentage}% ${t("host_dash_kpi_vs_prior", "vs prior period")}`
          }
          detailTone={
            kpis.monthlyEarnings.changePercentage === null
              ? undefined
              : kpis.monthlyEarnings.changePercentage >= 0
                ? "positive"
                : "negative"
          }
          href={earningsHref}
        />
        <PrimaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_ytd_earnings", "Year-to-date earnings")}
          period={kpis.ytdEarnings.periodLabel}
          value={formatCurrency(kpis.ytdEarnings.amountCents, kpis.ytdEarnings.currency)}
          detail={t("host_dash_kpi_completed_stay_payouts", "Completed stay payouts")}
          href={earningsHref}
        />
        <PrimaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_upcoming_payouts", "Upcoming payouts")}
          period={`${kpis.upcomingPayout.count} ${kpis.upcomingPayout.count === 1 ? t("host_dash_reservation_singular", "reservation") : t("host_dash_reservation_plural", "reservations")}`}
          value={formatCurrency(kpis.upcomingPayout.totalUpcomingAmountCents, kpis.upcomingPayout.currency)}
          detail={
            kpis.upcomingPayout.nextPayoutAmountCents === null
              ? t("host_dash_no_upcoming_payout", "No eligible upcoming payout")
              : `${t("host_dash_next_label", "Next:")} ${formatCurrency(kpis.upcomingPayout.nextPayoutAmountCents, kpis.upcomingPayout.currency)}`
          }
          href={buildUpcomingPayoutsHref()}
        />
        <PrimaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_occupancy", "Occupancy")}
          period={kpis.occupancy.periodLabel}
          value={formatPercentage(kpis.occupancy.ratePercentage)}
          detail={`${kpis.occupancy.bookedNights} ${t("host_dash_booked_of", "booked of")} ${kpis.occupancy.totalBookableNights} ${t("host_dash_nights", "nights")}`}
          progress={kpis.occupancy.ratePercentage}
          href={buildPlusHref("/host/insights/stats/booking-analytics") + (buildPlusHref("/host/insights/stats/booking-analytics").includes("?") ? "&tab=occupancy" : "?tab=occupancy")}
        />
      </div>

      {/* Supporting Business Metrics */}
      <div className={`mt-3 ${secondaryKpiGridClass}`}>
        <SecondaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_reservations", "Reservations")}
          value={`${thisMonthSnapshot.bookingsCount}`}
          detail={`${data.reportingActivity.completedStaysCount} ${t("host_dash_kpi_completed_stays", "completed stays")} · ${kpis.occupancy.periodLabel}`}
          href="/host/today?tab=upcoming"
        />
        <SecondaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_guest_rating", "Guest rating")}
          value={kpis.averageRating.overallRating === null ? "—" : `${formatRating(kpis.averageRating.overallRating)} / 5`}
          detail={`${kpis.averageRating.totalReviewsCount} ${kpis.averageRating.totalReviewsCount === 1 ? t("host_dash_review_singular", "review") : t("host_dash_review_plural", "reviews")}`}
          href={buildInsightsHref("reviews")}
        />
        <SecondaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_booked_vs_available", "Booked vs available")}
          value={`${kpis.occupancy.bookedNights} / ${kpis.occupancy.availableNights}`}
          detail={`${kpis.occupancy.blockedNights} ${t("host_dash_blocked_nights", "blocked nights")}`}
          href={buildCalendarHref()}
        />
        <SecondaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_avg_booking_val", "Avg booking value")}
          value={kpis.averageBookingValue.hostPayoutCents === null ? "—" : formatCurrency(kpis.averageBookingValue.hostPayoutCents, kpis.averageBookingValue.currency)}
          detail={kpis.averageBookingValue.completedBookingsCount > 0
            ? t("host_dash_kpi_net_payout_stay", "Net payout per stay")
            : t("host_dash_no_eligible_completed_stays", "No completed stays")}
          href={buildStatMetricHref("rates")}
        />
        <SecondaryKpi
          refreshing={isRefreshing}
          label={t("host_dash_kpi_avg_stay", "Avg stay length")}
          value={kpis.averageStayLength.completedStaysCount > 0
            ? formatStayNights(kpis.averageStayLength.nights)
            : "—"}
          detail={kpis.averageStayLength.completedStaysCount > 0
            ? t("host_dash_kpi_completed_stays", "Completed stays")
            : t("host_dash_no_completed_stays", "No completed stays")}
          href={buildPlusHref("/host/insights/stats/booking-analytics") + (buildPlusHref("/host/insights/stats/booking-analytics").includes("?") ? "&tab=stay-length" : "?tab=stay-length")}
        />
      </div>

      {/* 3. Earnings & Occupancy Trends + Calendar Availability */}
      <section
        aria-labelledby="performance-trends-heading"
        className="mt-6 rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#727272]">
              {t("host_dash_trends_subtitle", "Earnings and occupancy performance")}
            </p>
            <h2 id="performance-trends-heading" className="mt-1 text-lg font-medium tracking-tight text-[#1F1F1F]">
              {t("host_dash_trends_title", "Earnings & occupancy trends")}
            </h2>
            <p className="mt-0.5 text-xs text-[#727272] sm:text-sm">
              {data.reportingPeriod.label} · {data.reportingPeriod.comparisonLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTrendMode("earnings")}
                className={`rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                  trendMode === "earnings" ? "bg-[#1F1F1F] text-white" : "text-[#727272] hover:text-[#1F1F1F]"
                }`}
              >
                {t("host_dash_trend_earnings", "Earnings")}
              </button>
              <button
                type="button"
                onClick={() => setTrendMode("occupancy")}
                className={`rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                  trendMode === "occupancy" ? "bg-[#1F1F1F] text-white" : "text-[#727272] hover:text-[#1F1F1F]"
                }`}
              >
                {t("host_dash_trend_occupancy", "Occupancy")}
              </button>
            </div>
            <Link
              href={trendMode === "earnings" ? earningsHref : buildCalendarHref()}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] transition hover:border-zinc-900 hover:bg-zinc-50"
            >
              <span>{trendMode === "earnings" ? t("host_dash_open_earnings", "Open earnings") : t("host_dash_open_calendar", "Open calendar")}</span>
              <ReportingNavigationArrow />
            </Link>
          </div>
        </div>

        <DashboardPerformanceChart
          points={data.performanceTrend ?? []}
          mode={trendMode}
          currency={kpis.monthlyEarnings.currency}
          refreshing={isRefreshing}
          comparisonLabel={data.reportingPeriod.comparisonLabel}
        />

        {isRefreshing ? (
          <div className="mt-5 h-20 animate-pulse rounded-xl bg-zinc-100" />
        ) : (
          <div className="mt-5 border-t border-zinc-100 pt-4">
            <AvailabilityOverview
              bookedNights={kpis.occupancy.bookedNights}
              availableNights={kpis.occupancy.availableNights}
              blockedNights={kpis.occupancy.blockedNights}
              occupancyRate={kpis.occupancy.ratePercentage}
              reservationsCreated={data.reportingActivity.confirmedBookingsCount}
              periodLabel={data.reportingPeriod.label}
              t={t}
            />
          </div>
        )}
      </section>

      {/* Restrained Dashboard Plus Quick-Access Strip */}
      {data.entitlements?.hasDashboardPlus ? (
        <section
          aria-labelledby="dashboard-plus-tools-heading"
          className="mt-5 rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-4 sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#FCDF9C] px-2.5 py-0.5 text-xs font-medium text-[#1F1F1F]">
                  {t("host_dash_plus_badge", "Dashboard Plus")}
                </span>
                <span className="text-xs text-[#727272]">
                  {data.entitlements.status === "ADMIN_GRANTED"
                    ? data.entitlements.expiresAt
                      ? t("host_dash_plus_status_complimentary_temp", "Complimentary (Temporary)")
                      : t("host_dash_plus_status_complimentary", "Complimentary")
                    : data.entitlements.status === "TRIAL"
                    ? t("host_dash_plus_status_trial", "Trial active")
                    : t("host_dash_plus_status_active", "Active")}
                </span>
              </div>
              <h2 id="dashboard-plus-tools-heading" className="mt-1.5 text-base font-medium text-[#1F1F1F]">
                {t("host_dash_plus_tools_title", "Advanced analytics & operations")}
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                {t("host_dash_plus_tools_desc", "Inspect booking pace, RevPAN profitability, property comparisons, and turnover operations.")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={buildPlusHref("/host/insights/stats/booking-analytics")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F1F1F] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
              >
                <span>{t("host_dash_plus_link_booking_analytics", "Booking Analytics")}</span>
                <ReportingNavigationArrow />
              </Link>
              <Link
                href={buildPlusHref("/host/earnings/analytics/revpan")}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] transition hover:border-zinc-500"
              >
                <span>{t("host_dash_plus_link_revpan", "RevPAN")}</span>
                <ReportingNavigationArrow />
              </Link>
              <Link
                href={buildPlusHref("/host/operations")}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] transition hover:border-zinc-500"
              >
                <span>{t("host_dash_plus_link_operations", "Operations")}</span>
                <ReportingNavigationArrow />
              </Link>
              <Link
                href={buildPlusHref("/host/insights/listing-performance")}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] transition hover:border-zinc-500"
              >
                <span>{t("host_dash_plus_link_comparisons", "Comparisons")}</span>
                <ReportingNavigationArrow />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-labelledby="dashboard-tier-heading"
          className="mt-4 rounded-[12px] border border-white bg-[#F3F4F5] p-4 shadow-[0_2px_4px_0px_#00000040] sm:p-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                  {t("host_dash_standard_badge", "Standard Dashboard")}
                </span>
                <span className="text-xs text-[#727272]">{t("host_dash_standard_included", "Included with hosting")}</span>
              </div>
              <h2 id="dashboard-tier-heading" className="mt-1 text-sm font-medium text-[#1F1F1F]">
                {t("host_dash_standard_tools_active", "Standard Hosting Tools Active")}
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                {t("host_dash_standard_tools_desc", "Your overview includes all core earnings, reservations, calendar, reviews, and Superhost progress. Advanced analytics (RevPAN, booking pacing, expense tracking) require Dashboard Plus.")}
              </p>
            </div>
            <div className="shrink-0">
              <span className="inline-flex items-center rounded-full bg-white border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 shadow-2xs">
                {t("host_dash_plus_available_hint", "Plus available via admin grant or subscription")}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 4. Upcoming Reservations, Payout Schedule & Operational Attention */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Upcoming Check-ins & Check-outs */}
        <section className="lg:col-span-7 flex flex-col rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]" aria-labelledby="upcoming-reservation-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 id="upcoming-reservation-heading" className="text-base font-medium text-[#1F1F1F]">
                {t("host_dash_upcoming_res_title", "Upcoming reservations")}
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                {t("host_dash_upcoming_res_subtitle", "Confirmed arrivals and departures requiring readiness.")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setScheduleTab("check_ins")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                    scheduleTab === "check_ins" ? "bg-[#1F1F1F] text-white" : "text-[#727272] hover:text-[#1F1F1F]"
                  }`}
                >
                  Check-ins ({kpis.upcomingReservations?.length ?? (kpis.nextUpcomingReservation ? 1 : 0)})
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleTab("check_outs")}
                  className={`rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
                    scheduleTab === "check_outs" ? "bg-[#1F1F1F] text-white" : "text-[#727272] hover:text-[#1F1F1F]"
                  }`}
                >
                  Check-outs ({data.upcomingCheckOuts?.length ?? 0})
                </button>
              </div>
              <Link
                href="/host/today?tab=upcoming"
                className="rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-[#1F1F1F] transition hover:border-zinc-900"
              >
                {t("host_dash_view_all_reservations", "Today view")}
              </Link>
            </div>
          </div>

          {isRefreshing ? (
            <ReservationSkeleton />
          ) : scheduleTab === "check_ins" ? (
            kpis.nextUpcomingReservation ? (
              <div className="mt-4 space-y-3">
                <UpcomingReservation
                  reservation={kpis.nextUpcomingReservation}
                  onSelectBookingId={onSelectBookingId}
                />
                {kpis.upcomingReservations && kpis.upcomingReservations.length > 1 && (
                  <div className="space-y-2 border-t border-zinc-100 pt-3">
                    {kpis.upcomingReservations.slice(1, 4).map((res) => (
                      <div
                        key={res.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/70 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1F1F1F]">
                            {res.guestName} · <span className="font-normal text-[#727272]">{res.listingTitle}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-[#727272]">
                            Check-in {res.startDate} – {res.endDate} ({formatStayNights(res.nights)})
                          </p>
                        </div>
                        <Link
                          href={`/host/bookings/${res.id}`}
                          onClick={() => onSelectBookingId?.(res.id)}
                          className="shrink-0 rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-[#1F1F1F] hover:border-zinc-500"
                        >
                          {t("host_dash_btn_details", "Open")}
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#727272]">
                {t("host_dash_no_upcoming_reservations", "No upcoming check-ins scheduled. Review calendar availability in")}{" "}
                <Link href="/host/calendar" className="font-medium underline underline-offset-2 text-[#1F1F1F]">
                  {t("host_dash_host_calendar_link", "Host Calendar")}
                </Link>
                .
              </p>
            )
          ) : (data.upcomingCheckOuts?.length ?? 0) > 0 ? (
            <div className="mt-4 space-y-2">
              {data.upcomingCheckOuts!.map((co) => (
                <div
                  key={co.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-100 bg-zinc-50/70 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#1F1F1F]">
                      {co.guestName} · <span className="font-normal text-[#727272]">{co.listingTitle}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#727272]">
                      Check-out {co.endDate} by {co.checkOutTime} · {formatStayNights(co.nights)}
                    </p>
                  </div>
                  <Link
                    href={`/host/bookings/${co.id}`}
                    className="shrink-0 rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-[#1F1F1F] hover:border-zinc-500"
                  >
                    Open
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#727272]">
              No upcoming check-outs from active stays right now.
            </p>
          )}
        </section>

        {/* Right Column: Operational Attention + Upcoming Payout Snapshot */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section className={`${cardClass} p-5`} aria-labelledby="operational-attention-heading">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3">
              <div>
                <h2 id="operational-attention-heading" className="text-base font-medium text-[#1F1F1F]">
                  Operational attention
                </h2>
                <p className="mt-0.5 text-xs text-[#727272]">
                  Turnovers, cleaning tasks, and preventive maintenance
                </p>
              </div>
              <Link
                href={buildPlusHref("/host/operations")}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-[#1F1F1F] hover:border-zinc-900"
              >
                <span>Open ops</span>
                <ReportingNavigationArrow />
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                href={buildPlusHref("/host/operations")}
                className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 transition hover:border-zinc-300"
              >
                <p className="text-xs text-[#727272]">Cleaning tasks</p>
                <p className="mt-1 text-xl font-medium text-[#1F1F1F]">
                  {data.operationalAttention?.pendingCleaningCount ?? 0}
                </p>
                <p className={`mt-1 text-xs ${(data.operationalAttention?.overdueCleaningCount ?? 0) > 0 ? "text-rose-700 font-medium" : "text-[#727272]"}`}>
                  {(data.operationalAttention?.overdueCleaningCount ?? 0) > 0
                    ? `${data.operationalAttention!.overdueCleaningCount} overdue`
                    : "All on schedule"}
                </p>
              </Link>
              <Link
                href={buildPlusHref("/host/operations")}
                className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 transition hover:border-zinc-300"
              >
                <p className="text-xs text-[#727272]">Maintenance items</p>
                <p className="mt-1 text-xl font-medium text-[#1F1F1F]">
                  {data.operationalAttention?.pendingMaintenanceCount ?? 0}
                </p>
                <p className={`mt-1 text-xs ${(data.operationalAttention?.overdueMaintenanceCount ?? 0) > 0 ? "text-rose-700 font-medium" : "text-[#727272]"}`}>
                  {(data.operationalAttention?.overdueMaintenanceCount ?? 0) > 0
                    ? `${data.operationalAttention!.overdueMaintenanceCount} overdue`
                    : "No overdue work"}
                </p>
              </Link>
            </div>
          </section>

          <section className={`${cardClass} p-5`} aria-labelledby="upcoming-payout-details-heading">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <h2 id="upcoming-payout-details-heading" className="text-base font-medium text-[#1F1F1F]">
                  {t("host_dash_upcoming_payout_title", "Next payout")}
                </h2>
                <p className="mt-0.5 text-xs text-[#727272]">
                  {kpis.upcomingPayout.nextPayoutListingTitle || t("host_dash_upcoming_payout_subtitle", "Verified and scheduled host settlement")}
                </p>
              </div>
              <Link
                href={buildUpcomingPayoutsHref()}
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#1F1F1F] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800"
              >
                <span>View payouts</span>
                <ReportingNavigationArrow />
              </Link>
            </div>

            {kpis.upcomingPayout.nextPayoutAmountCents !== null ? (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xl font-medium text-[#1F1F1F]">
                    {formatExactCurrency(kpis.upcomingPayout.nextPayoutAmountCents, kpis.upcomingPayout.currency)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#727272]">
                    {kpis.upcomingPayout.nextPayoutExpectedArrival || "Settlement timing pending"} ·{" "}
                    {kpis.upcomingPayout.nextPayoutMethodMasked || "No bank account configured"}
                  </p>
                </div>
                <StatusBadge
                  tone={kpis.upcomingPayout.nextPayoutStatus === "ELIGIBLE_SETTLEMENT" ? "warning" : "neutral"}
                >
                  {describePayoutStatus(kpis.upcomingPayout.nextPayoutStatus || "SCHEDULED").label}
                </StatusBadge>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#727272]">
                {t("host_dash_no_upcoming_payout_desc", "No outstanding payouts scheduled at this time.")}
              </p>
            )}
          </section>
        </div>
      </div>

      {/* 5. Property Performance Overview */}
      {data.propertyPerformance && data.propertyPerformance.length > 0 && (
        <section className={`mt-5 ${cardClass} p-5 sm:p-6`} aria-labelledby="property-performance-heading">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-100 pb-4">
            <div>
              <h2 id="property-performance-heading" className="text-base font-medium text-[#1F1F1F] sm:text-lg">
                Property performance
              </h2>
              <p className="mt-0.5 text-xs text-[#727272] sm:text-sm">
                Realized earnings, occupancy, reservations, and ratings across your portfolio for {data.reportingPeriod.label}.
              </p>
            </div>
            <Link
              href={buildPlusHref("/host/insights/listing-performance")}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:border-zinc-900"
            >
              <span>Compare properties</span>
              <ReportingNavigationArrow />
            </Link>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-100 text-xs text-[#727272]">
                  <th className="py-2.5 pr-4 font-medium">Listing</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right font-medium">Earnings</th>
                  <th className="py-2.5 px-3 text-right font-medium">Occupancy</th>
                  <th className="py-2.5 px-3 text-right font-medium">Reservations</th>
                  <th className="py-2.5 px-3 text-right font-medium">Rating</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.propertyPerformance.map((prop) => {
                  const statusMeta = describeListingStatus({
                    status: prop.status,
                    published: prop.published,
                    isPaused: prop.isPaused,
                  });
                  return (
                    <tr key={prop.listingId} className="hover:bg-zinc-50/70">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3 min-w-0">
                          {prop.coverPhotoUrl ? (
                            <Image
                              src={prop.coverPhotoUrl}
                              alt={prop.title}
                              width={44}
                              height={34}
                              className="h-9 w-11 shrink-0 rounded-lg object-cover border border-zinc-200/70"
                            />
                          ) : (
                            <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-xs text-zinc-500">
                              Home
                            </div>
                          )}
                          <span className="truncate font-medium text-[#1F1F1F]">{prop.title}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge tone={statusMeta.tone}>{statusMeta.label}</StatusBadge>
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-[#1F1F1F] whitespace-nowrap">
                        {formatExactCurrency(prop.earningsCents, prop.currency)}
                      </td>
                      <td className="py-3 px-3 text-right text-[#1F1F1F]">
                        {prop.occupancyRatePercentage === null ? "—" : formatPercentage(prop.occupancyRatePercentage)}
                      </td>
                      <td className="py-3 px-3 text-right text-[#1F1F1F]">{prop.reservationsCount}</td>
                      <td className="py-3 px-3 text-right text-[#1F1F1F]">
                        {prop.overallRating === null ? "—" : `${formatRating(prop.overallRating)} (${prop.reviewsCount})`}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Link
                          href={statusMeta.isDraft ? `/host/listings/${prop.listingId}` : buildPlusHref(`/host/listings/${prop.listingId}`)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1F1F1F] hover:underline"
                        >
                          <span>{statusMeta.isDraft ? "Finish setup" : "Manage"}</span>
                          <ReportingNavigationArrow className="size-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 6. Host Quality & Guest Experience + Recent Reviews Summary */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <section className={`lg:col-span-7 ${cardClass} p-5`} aria-labelledby="host-status-heading">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div>
              <h2 id="host-status-heading" className="text-base font-medium text-[#1F1F1F]">
                {t("host_dash_status_title", "Host quality & readiness")}
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                {t("host_dash_status_subtitle", "Superhost tracking, Guest Favorite standing, and listing readiness.")}
              </p>
            </div>
            <Link
              href={buildInsightsHref("superhost")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F1F1F] hover:underline"
            >
              <span>View Insights</span>
              <ReportingNavigationArrow className="size-3" />
            </Link>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <StatusCard
              title={t("host_dash_superhost_title", "Superhost")}
              status={
                superhostEvaluation.officialStatus
                  ? t("host_dash_official_superhost", "Superhost")
                  : superhostEvaluation.currentProgress.eligibleNow
                    ? t("host_dash_eligible_next_eval", "On track")
                    : t("host_dash_not_yet_eligible", "In progress")
              }
              tone={superhostEvaluation.officialStatus ? "positive" : "neutral"}
              actionHref={buildInsightsHref("superhost")}
              actionLabel="Details"
              details={[
                `${superhostEvaluation.currentProgress.completedReservationsCount} / 10 completed stays`,
                superhostEvaluation.currentProgress.overallRating === null
                  ? "No rating yet"
                  : `${formatRating(superhostEvaluation.currentProgress.overallRating)} / 4.80 rating`,
                superhostEvaluation.currentProgress.responseRatePercentage === null
                  ? "No inquiries yet"
                  : `${formatPercentage(superhostEvaluation.currentProgress.responseRatePercentage)} response`,
              ]}
            />

            <StatusCard
              title={t("host_dash_guest_favorite_title", "Guest Favorite")}
              status={
                selectedFavorite?.officialStatus
                  ? "Awarded"
                  : selectedFavorite?.eligibleNow
                    ? "Eligible"
                    : "In progress"
              }
              tone={selectedFavorite?.officialStatus ? "positive" : "neutral"}
              actionHref={buildInsightsHref("opportunities")}
              actionLabel="Details"
              details={[
                `${officialGuestFavorites} of ${guestFavoriteSummary.length} properties awarded`,
                selectedFavorite ? selectedFavorite.title : "",
                selectedFavorite?.overallRating ? `${formatRating(selectedFavorite.overallRating)} (${selectedFavorite.reviewsCount} reviews)` : "",
              ]}
            />

            <StatusCard
              title={t("host_dash_listing_readiness", "Listing readiness")}
              status={
                selectedHealthListing && selectedHealthListing.missingFields.length === 0
                  ? t("host_dash_complete_badge", "Complete")
                  : t("host_dash_needs_attention", "Needs details")
              }
              tone={selectedHealthListing && selectedHealthListing.missingFields.length === 0 ? "positive" : "neutral"}
              actionHref={selectedHealthListing ? `/host/insights?tab=opportunities&propertyId=${selectedHealthListing.listingId}` : buildInsightsHref("opportunities")}
              actionLabel="Fix"
              details={[
                selectedHealthListing
                  ? `${selectedHealthListing.completedChecks} of ${selectedHealthListing.totalChecks} checks passed`
                  : "",
                selectedHealthListing?.missingFields.length
                  ? `Needs: ${selectedHealthListing.missingFields.slice(0, 2).join(", ")}`
                  : "All checklist items complete",
                `Response time: ${formatResponseDuration(listingHealth.averageResponseTimeMinutes)}`,
              ]}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs text-[#727272]">
            <span>
              Returning guests:{" "}
              <Link href="/host/insights/stats/guests/returning" className="font-medium text-[#1F1F1F] underline">
                {formatPercentage(guestAnalytics.returningGuestsPercentage)}
              </Link>{" "}
              · Origins:{" "}
              <Link href="/host/insights/stats/guests/origins" className="font-medium text-[#1F1F1F] underline">
                {guestAnalytics.uniqueGuestsCount} {guestAnalytics.uniqueGuestsCount === 1 ? "guest" : "guests"}
              </Link>
            </span>
            <Link href="/host/insights/stats/guests/check-in" className="font-medium text-[#1F1F1F] hover:underline">
              Check-in guide views
            </Link>
          </div>
        </section>

        <section className={`lg:col-span-5 ${cardClass} p-5`} aria-labelledby="reviews-heading">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div>
              <h2 id="reviews-heading" className="text-base font-medium text-[#1F1F1F]">
                Recent guest feedback
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                {reviews.overallRating === null ? "No published rating yet" : `${formatRating(reviews.overallRating)} average across ${reviews.totalReviewsCount} reviews`}
              </p>
            </div>
            <Link
              href={buildInsightsHref("reviews")}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-[#1F1F1F] hover:border-zinc-900"
            >
              <span>All reviews</span>
              <ReportingNavigationArrow />
            </Link>
          </div>
          {reviews.recentReviews.length > 0 ? (
            <div className="mt-3 divide-y divide-zinc-100">
              {reviews.recentReviews.slice(0, 3).map((review) => (
                <Link
                  key={review.id}
                  href={`/host/insights/reviews/${review.id}`}
                  className="block py-3 transition hover:opacity-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#1F1F1F] truncate">{review.guestName}</span>
                    <span className="shrink-0 text-xs font-medium text-[#1F1F1F]">
                      {review.rating.toFixed(1)} / 5 · {formatShortReportingDate(review.createdAt, dashboardLocale)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#727272] truncate">{review.listingTitle}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{review.comment}</p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#727272]">No published guest reviews yet for the current property scope.</p>
          )}
        </section>
      </div>

      {/* 7. Actionable Opportunities */}
      {data.recommendations.length > 0 && (
        <section className={`mt-5 ${cardClass} p-5`} aria-labelledby="host-recommendations-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3">
            <div>
              <h2 id="host-recommendations-heading" className="text-base font-medium text-[#1F1F1F]">
                Actionable opportunities
              </h2>
              <p className="mt-0.5 text-xs text-[#727272]">
                High-priority improvements detected for your listings.
              </p>
            </div>
            <Link
              href={buildInsightsHref("opportunities")}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:border-zinc-900"
            >
              <span>View all opportunities</span>
              <ReportingNavigationArrow />
            </Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {data.recommendations.slice(0, 4).map((rec) => (
              <article
                key={rec.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-100 bg-zinc-50/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-medium text-[#1F1F1F]">{rec.title}</h3>
                    <PriorityBadge priority={rec.priority} />
                  </div>
                  <p className="mt-1.5 text-xs text-[#727272] leading-relaxed">{rec.description}</p>
                </div>
                <div className="mt-3 border-t border-zinc-100 pt-2.5">
                  <Link
                    href={rec.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1F1F1F] hover:underline"
                  >
                    <span>{rec.actionLabel}</span>
                    <ReportingNavigationArrow className="size-3" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Custom Date Range Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-base font-medium text-[#1F1F1F]">
              {t("host_dash_select_custom_range", "Select date range")}
            </h3>
            <form onSubmit={handleApplyCustomDates} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-[#727272]">{t("host_dash_start_date_label", "Start Date")}</label>
                <input
                  type="date"
                  required
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-300 p-2 text-sm text-[#1F1F1F] focus:border-black focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#727272]">{t("host_dash_end_date_label", "End Date")}</label>
                <input
                  type="date"
                  required
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-300 p-2 text-sm text-[#1F1F1F] focus:border-black focus:outline-none"
                />
              </div>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#727272] hover:bg-zinc-100"
                >
                  {t("common_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white hover:bg-black"
                >
                  {t("host_dash_apply_range", "Apply range")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

function AvailabilityOverview({
  bookedNights,
  availableNights,
  blockedNights,
  occupancyRate,
  reservationsCreated,
  periodLabel,
  t,
}: {
  bookedNights: number;
  availableNights: number;
  blockedNights: number;
  occupancyRate: number;
  reservationsCreated: number;
  periodLabel: string;
  t: DashboardTranslation;
}) {
  const totalCalendarNights = bookedNights + availableNights + blockedNights;
  const segments = [
    { label: t("host_dash_booked_nights", "Booked"), value: bookedNights, className: "bg-[#1F1F1F]" },
    { label: t("host_dash_available_nights", "Available"), value: availableNights, className: "bg-[#FCDF9C]" },
    { label: t("host_dash_availability_blocked", "Blocked"), value: blockedNights, className: "bg-zinc-300" },
  ];

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <div>
        <div
          aria-label={t("host_dash_availability_chart_aria", "Night availability distribution")}
          className="flex h-3 overflow-hidden rounded-full bg-zinc-100"
        >
          {totalCalendarNights > 0 ? segments.map((segment) => segment.value > 0 && (
            <div
              key={segment.label}
              className={`${segment.className} first:rounded-l-full last:rounded-r-full`}
              style={{ width: `${(segment.value / totalCalendarNights) * 100}%` }}
              title={`${segment.label}: ${segment.value}`}
            />
          )) : <div className="w-full bg-zinc-100" />}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-xs sm:text-sm">
          {segments.map((segment) => (
            <div key={segment.label} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[#727272]">
                <span className={`size-2 shrink-0 rounded-full ${segment.className}`} aria-hidden="true" />
                <span className="truncate">{segment.label}</span>
              </dt>
              <dd className="mt-1 text-lg font-medium tracking-tight text-[#1F1F1F]">{segment.value}</dd>
              <p className="text-[11px] text-[#727272]">{t("host_dash_nights", "nights")}</p>
            </div>
          ))}
        </dl>
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
        <div>
          <p className="text-xs text-[#727272]">{t("host_dash_kpi_occupancy", "Occupancy")}</p>
          <p className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F]">{occupancyRate}%</p>
        </div>
        <div>
          <p className="text-xs text-[#727272]">{t("host_dash_reservations_created", "Reservations created")}</p>
          <p className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F]">{reservationsCreated}</p>
          <p className="mt-0.5 text-[11px] text-[#727272]">{periodLabel}</p>
        </div>
      </div>
    </div>
  );
}

function PrimaryKpi({
  refreshing,
  label,
  period,
  value,
  detail,
  detailTone,
  progress,
  href,
}: {
  refreshing: boolean;
  label: string;
  period: string;
  value: string;
  detail: string;
  detailTone?: "positive" | "negative";
  progress?: number;
  href?: string;
}) {
  const content = (
    <article
      aria-busy={refreshing}
      className={`${cardClass} group min-h-37.5 overflow-hidden p-4 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_5px_12px_rgba(31,31,31,0.16)] sm:p-5`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-sm font-medium text-[#727272] group-hover:text-[#1F1F1F] transition-colors">
            {label}
          </p>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-white/80 px-2 py-1 text-right text-[11px] font-medium text-[#1F1F1F]">
            {period}
          </span>
        </div>
        {refreshing ? (
          <div className="mt-2 h-7 w-28 animate-pulse rounded bg-zinc-100" />
        ) : (
          <p className="mt-3 lg:text-2xl text-xl font-medium text-[#1F1F1F]">
            {value}
          </p>
        )}
      </div>
      <div className="mt-4 border-t border-[#1F1F1F]/10 pt-3">
        {refreshing ? (
          <>
            <div className="h-3 w-32 animate-pulse rounded bg-zinc-100" />
            {progress !== undefined && (
              <div className="mt-2 h-1.5 rounded-full bg-zinc-100" />
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs">
              <MetricTrend tone={detailTone === "positive" ? "positive" : detailTone === "negative" ? "negative" : "neutral"}>
                {detail}
              </MetricTrend>
              {href && (
                <span className="opacity-0 transition-opacity text-zinc-500 group-hover:opacity-100">
                  <ReportingNavigationArrow className="size-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </div>
            {progress !== undefined && (
              <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200/60 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1F1F1F] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );

  if (href) {
    return (
      <Link href={href} className="block outline-none rounded-[12px] focus-visible:ring-2 focus-visible:ring-black">
        {content}
      </Link>
    );
  }

  return content;
}

function SecondaryKpi({
  refreshing,
  label,
  value,
  detail,
  href,
}: {
  refreshing: boolean;
  label: string;
  value: string;
  detail: string;
  href?: string;
}) {
  const content = (
    <article
      aria-busy={refreshing}
      className={`${cardClass} group min-h-36 p-3.5 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_10px_rgba(31,31,31,0.12)]`}
    >
      <p className="text-sm font-normal text-[#727272]">{label}</p>
      {refreshing ? (
        <div className="mt-3 h-5 w-16 animate-pulse rounded bg-zinc-100" />
      ) : (
        <p className="mt-2 text-lg font-medium text-[#1F1F1F]">{value}</p>
      )}
      <div className="mt-auto pt-2 flex items-center justify-between">
        <p className="text-[11px] text-[#727272]">{detail}</p>
        {href && (
          <span className="opacity-0 transition-opacity text-zinc-500 group-hover:opacity-100">
            <ReportingNavigationArrow className="size-3 transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </div>
    </article>
  );

  if (href) {
    return (
      <Link href={href} className="block outline-none rounded-[12px] focus-visible:ring-2 focus-visible:ring-black">
        {content}
      </Link>
    );
  }

  return content;
}

function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === "CRITICAL"
      ? "bg-rose-100 text-rose-800"
      : priority === "HIGH"
        ? "bg-amber-100 text-amber-900"
        : "bg-zinc-200 text-zinc-700";
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium leading-tight ${tone}`}>
      {priority}
    </span>
  );
}

function UpcomingReservation({
  reservation,
  onSelectBookingId,
}: {
  reservation: NonNullable<HostDashboardData["kpis"]["nextUpcomingReservation"]>;
  onSelectBookingId?: (bookingId: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="mt-4 grid gap-4 border-t border-zinc-100 pt-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white border border-[#727272] text-sm font-medium text-zinc-700">
          {reservation.guestImage ? (
            <Image
              src={reservation.guestImage}
              alt={reservation.guestName}
              width={40}
              height={40}
              unoptimized
              className="size-full object-cover"
            />
          ) : (
            reservation.guestName.charAt(0).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p className="text-base font-medium text-[#1F1F1F]">
            {reservation.guestName}{" "}
            <span className="font-normal text-[#727272] text-sm">· {reservation.listingTitle}</span>
          </p>
          <p className="mt-1 text-xs text-[#727272]">
            {reservation.startDate} {t("host_dash_at_time", "at")} {reservation.checkInTime} · {reservation.endDate} ·{" "}
            {reservation.nights} {reservation.nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")} ·{" "}
            {reservation.guests} {reservation.guests === 1 ? t("host_dash_guest_singular", "guest") : t("host_dash_guest_plural", "guests")}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-4 md:text-right">
        <div>
          <p className="text-xs font-medium text-[#727272]">
            {reservation.isPayoutEligible
              ? t("host_dash_eligible_payout", "Eligible payout")
              : t("host_dash_payment_status", "Payment status")}
          </p>
          <p className="mt-0.5 text-sm font-medium text-[#1F1F1F]">
            {reservation.isPayoutEligible
              ? formatCurrency(reservation.hostPayoutCents, reservation.currency)
              : t("host_dash_pending_payment", "Pending payment")}
          </p>
        </div>
        <Link
          href={`/host/bookings/${reservation.id}`}
          onClick={() => onSelectBookingId?.(reservation.id)}
          className="rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] shadow-xs transition hover:border-zinc-500 hover:bg-zinc-50"
        >
          {t("host_dash_btn_details", "Details")}
        </Link>
      </div>
    </div>
  );
}

function StatusCard({
  title,
  status,
  tone,
  details,
  actionHref,
  actionLabel,
}: {
  title: string;
  status: string;
  tone: "positive" | "neutral";
  details: string[];
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <article className={`${insetSurfaceClass} min-h-39 border border-zinc-100 p-4 shadow-2xs sm:p-5 flex flex-col justify-between`}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-[#1F1F1F]">{title}</p>
          {actionHref && actionLabel && (
            <Link href={actionHref} className="text-xs font-medium text-[#1F1F1F] underline hover:text-black">
              {actionLabel}
            </Link>
          )}
        </div>
        <p
          className={`mt-2.5 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
            tone === "positive" ? "bg-emerald-100 text-emerald-800" : "bg-[#FCDF9C] text-[#1F1F1F]"
          }`}
        >
          {status}
        </p>
        <ul className="mt-3.5 space-y-1.5 border-t border-[#1F1F1F]/10 pt-3">
          {details.filter(Boolean).map((detail) => (
            <li key={detail} className="flex items-start gap-2 text-xs leading-5 text-[#727272]">
              <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-[#727272]" />
              <span>{detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function ReservationSkeleton() {
  return (
    <div className="mt-4 flex animate-pulse items-center gap-3 border-t border-zinc-100 pt-4">
      <div className="size-10 rounded-full bg-zinc-200" />
      <div className="space-y-1.5">
        <div className="h-4 w-36 rounded bg-zinc-200" />
        <div className="h-3 w-52 rounded bg-zinc-100" />
      </div>
    </div>
  );
}

function getNiceCurrencyMaxCents(rawMaxCents: number): number {
  const major = Math.max(100, Math.ceil(rawMaxCents / 100));
  const magnitude = 10 ** Math.floor(Math.log10(major));
  const normalized = major / magnitude;
  // Multiples of 4 produce clean 4-interval Y-axis grid ticks (0%, 25%, 50%, 75%, 100%)
  const niceMultipliers = [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 4.8, 6, 8, 10];
  const chosen = niceMultipliers.find((m) => m >= normalized) ?? 10;
  return chosen * magnitude * 100;
}

function formatCompactChartCurrency(cents: number, currency = "SAR"): string {
  const major = cents / 100;
  if (major === 0) return `${currency} 0`;
  if (Math.abs(major) >= 1000) {
    const k = major / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, "");
    return `${currency} ${formatted}k`;
  }
  return `${currency} ${Math.round(major).toLocaleString()}`;
}

function DashboardPerformanceChart({
  points,
  mode,
  currency,
  refreshing,
  comparisonLabel,
}: {
  points: NonNullable<HostDashboardData["performanceTrend"]>;
  mode: "earnings" | "occupancy";
  currency: string;
  refreshing: boolean;
  comparisonLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (refreshing) {
    return <div className="mt-4 h-56 animate-pulse rounded-2xl bg-zinc-100" />;
  }

  const values = points.map((p) => (mode === "earnings" ? p.earningsCents : p.occupancyRatePercentage));
  const hasPreviousEarnings = points.some((p) => p.previousEarningsCents > 0);
  const hasData = values.some((v) => v > 0) || hasPreviousEarnings;
  if (!points.length || !hasData) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/70 px-4 py-8 text-center">
        <p className="text-sm font-medium text-[#1F1F1F]">
          {mode === "earnings"
            ? "No realized earnings recorded in this period"
            : "No booked nights recorded in this period"}
        </p>
        <p className="mt-1 text-xs text-[#727272]">
          {mode === "earnings"
            ? "Completed stays with settled or ready payouts will plot chronologically across this period."
            : "Booked nights from confirmed stays will appear here across the selected reporting window."}
        </p>
      </div>
    );
  }

  const rawMaxValue =
    mode === "occupancy"
      ? 100
      : Math.max(10000, ...points.map((p) => Math.max(p.earningsCents, p.previousEarningsCents)));
  const maxValue = mode === "occupancy" ? 100 : getNiceCurrencyMaxCents(rawMaxValue);

  const gridTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => Math.round(maxValue * ratio));
  const showComparisonSeries = mode === "earnings" && hasPreviousEarnings;
  const showBarValueLabels = points.length <= 12;
  const denseLabels = points.length > 16;
  const labelStride = denseLabels ? Math.ceil(points.length / 8) : 1;

  const barWidthClass =
    points.length <= 6
      ? showComparisonSeries
        ? "w-7 sm:w-9"
        : "w-10 sm:w-14"
      : points.length <= 14
        ? showComparisonSeries
          ? "w-4 sm:w-5"
          : "w-6 sm:w-8"
        : showComparisonSeries
          ? "w-2 sm:w-2.5"
          : "w-2.5 sm:w-3.5";

  const totalEarningsCents = points.reduce((acc, pt) => acc + pt.earningsCents, 0);
  const totalStays = points.reduce((acc, pt) => acc + pt.bookingsCount, 0);
  const peakPoint = points.reduce(
    (best, pt) => {
      const val = mode === "earnings" ? pt.earningsCents : pt.occupancyRatePercentage;
      const bestVal = mode === "earnings" ? best.earningsCents : best.occupancyRatePercentage;
      return val > bestVal ? pt : best;
    },
    points[0],
  );
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="mt-5">
      {/* Legend & Live Summary Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#727272]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#D97706]" aria-hidden="true" />
            <span className="font-medium text-[#1F1F1F]">
              {mode === "earnings" ? "Selected period" : "Occupancy rate"}
            </span>
          </span>
          {mode === "earnings" && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-zinc-300" aria-hidden="true" />
              <span>{comparisonLabel}</span>
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/90 bg-zinc-50/80 px-3 py-1 text-xs">
          {activePoint ? (
            <span className="font-medium text-[#1F1F1F] tabular-nums">
              {activePoint.label}:{" "}
              {mode === "earnings"
                ? `${formatExactCurrency(activePoint.earningsCents, currency)}${
                    hasPreviousEarnings
                      ? ` · prior ${formatExactCurrency(activePoint.previousEarningsCents, currency)}`
                      : ""
                  }`
                : `${formatPercentage(activePoint.occupancyRatePercentage)} · ${activePoint.bookingsCount} ${
                    activePoint.bookingsCount === 1 ? "stay" : "stays"
                  }`}
            </span>
          ) : (
            <span className="text-[#727272] tabular-nums">
              {mode === "earnings" ? (
                <>
                  Total <span className="font-medium text-[#1F1F1F]">{formatExactCurrency(totalEarningsCents, currency)}</span>
                  {" · "}
                  Peak <span className="font-medium text-[#1F1F1F]">{peakPoint.label}</span>
                </>
              ) : (
                <>
                  Peak <span className="font-medium text-[#1F1F1F]">{peakPoint.label}</span> ({formatPercentage(peakPoint.occupancyRatePercentage)})
                  {" · "}
                  {totalStays} {totalStays === 1 ? "stay" : "stays"}
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Chart Canvas with Y-Axis Scale & Dashed Gridlines */}
      <div className="flex items-stretch gap-2.5 sm:gap-4">
        {/* Left Y-Axis Labels */}
        <div
          className="flex h-52 w-14 shrink-0 flex-col justify-between pb-6 pt-5 text-right text-[11px] font-normal text-[#727272] tabular-nums sm:w-[72px]"
          aria-hidden="true"
        >
          {gridTicks.map((tick, idx) => (
            <span key={idx} className="leading-none">
              {mode === "earnings" ? formatCompactChartCurrency(tick, currency) : `${tick}%`}
            </span>
          ))}
        </div>

        {/* Bars & Grid Area */}
        <div className="relative min-w-0 flex-1">
          {/* Horizontal Dashed Gridlines */}
          <div
            className="pointer-events-none absolute inset-x-0 top-5 bottom-6 flex flex-col justify-between"
            aria-hidden="true"
          >
            {gridTicks.map((_, idx) => (
              <div
                key={idx}
                className={`w-full border-b ${
                  idx === gridTicks.length - 1
                    ? "border-zinc-200"
                    : "border-dashed border-zinc-200/80"
                }`}
              />
            ))}
          </div>

          {/* Interactive Bars Row */}
          <div className="relative z-10 flex h-52 items-end gap-1.5 pb-6 pt-5 sm:gap-2">
            {points.map((pt, idx) => {
              const val = mode === "earnings" ? pt.earningsCents : pt.occupancyRatePercentage;
              const prevVal = mode === "earnings" ? pt.previousEarningsCents : 0;
              const pct = val > 0 ? Math.min(100, Math.max(4, (val / maxValue) * 100)) : 0;
              const prevPct = prevVal > 0 ? Math.min(100, Math.max(4, (prevVal / maxValue) * 100)) : 0;
              const isHovered = hoveredIdx === idx;
              const valueLabel =
                mode === "earnings"
                  ? formatCompactChartCurrency(val, currency)
                  : formatPercentage(val);

              return (
                <button
                  key={`${pt.label}-${idx}`}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  aria-label={
                    mode === "earnings"
                      ? `${pt.label}: ${formatExactCurrency(val, currency)}`
                      : `${pt.label}: ${formatPercentage(val)}`
                  }
                  className={`group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-xl px-0.5 transition-colors cursor-pointer focus:outline-none ${
                    isHovered ? "bg-zinc-100/75" : "hover:bg-zinc-50/80"
                  }`}
                >
                  <div className="relative flex h-full w-full items-end justify-center gap-1 sm:gap-1.5">
                    {showComparisonSeries && (
                      <div
                        className={`${barWidthClass} rounded-t-md bg-zinc-300/90 transition-all duration-200 ${
                          isHovered ? "bg-zinc-400" : ""
                        }`}
                        style={{ height: `${prevPct}%` }}
                        title={`${pt.label} prior: ${formatExactCurrency(prevVal, currency)}`}
                      />
                    )}

                    <div className="relative flex h-full items-end justify-center">
                      {showBarValueLabels && val > 0 && (
                        <span
                          className={`pointer-events-none absolute whitespace-nowrap text-[11px] tabular-nums transition-colors ${
                            isHovered
                              ? "font-medium text-[#1F1F1F]"
                              : "font-normal text-[#727272]"
                          }`}
                          style={{
                            bottom: `calc(${pct}% + 5px)`,
                          }}
                        >
                          {valueLabel}
                        </span>
                      )}
                      <div
                        className={`${barWidthClass} rounded-t-lg transition-all duration-200 ${
                          val === 0
                            ? "h-[2px] bg-zinc-200"
                            : isHovered
                              ? "bg-[#1F1F1F] shadow-sm"
                              : "bg-gradient-to-t from-[#D97706] to-[#F59E0B]"
                        }`}
                        style={val > 0 ? { height: `${pct}%` } : undefined}
                        title={
                          mode === "earnings"
                            ? `${pt.label}: ${formatExactCurrency(val, currency)}`
                            : `${pt.label}: ${formatPercentage(val)}`
                        }
                      />
                    </div>
                  </div>

                  {/* X-Axis Label aligned cleanly under bar */}
                  <span
                    className={`absolute inset-x-0 -bottom-5 truncate text-center text-[11px] transition-colors ${
                      isHovered
                        ? "font-medium text-[#1F1F1F]"
                        : "font-normal text-[#727272]"
                    } ${
                      denseLabels && idx % labelStride !== 0 && idx !== points.length - 1
                        ? "opacity-0 sm:opacity-60"
                        : ""
                    }`}
                  >
                    {pt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Route and in-component loading fallback, matched to the dashboard's visual hierarchy. */
export function HostDashboardOverviewSkeleton() {
  const { t } = useLanguage();
  return (
    <section
      aria-label={t("host_dash_aria_loading", "Loading host performance dashboard")}
      aria-busy="true"
      className="mx-auto mb-4 w-full animate-pulse font-sans sm:mb-10"
    >
      <div className="mb-7 flex items-end justify-between gap-4 border-b border-[#1F1F1F]/10 pb-5 sm:mb-8">
        <div>
          <div className="mb-2 h-3 w-28 rounded bg-zinc-100" />
          <div className="h-9 w-60 rounded-lg bg-zinc-200" />
          <div className="mt-2 h-4 w-32 rounded bg-zinc-100" />
        </div>
        <div className="h-9 w-36 rounded-lg bg-zinc-100" />
      </div>
      <div className={primaryKpiGridClass}>
        {[...Array(4)].map((_, index) => (
          <KpiCardSkeleton key={index} />
        ))}
      </div>
      <div className={`mt-3 ${secondaryKpiGridClass}`}>
        {[...Array(5)].map((_, index) => (
          <SecondaryKpiSkeleton key={index} />
        ))}
      </div>
      <div className={`mt-3 ${cardClass} h-12`} />
      <DashboardSectionSkeleton className="mt-6" bodyRows={2} />
      <DashboardSectionSkeleton className="mt-4" bodyRows={1} />
      <ReviewSectionSkeleton />
      <DashboardSectionSkeleton className="mt-4" bodyRows={2} />
      <DashboardSectionSkeleton className="mt-4" metricCount={3} />
    </section>
  );
}

function KpiCardSkeleton() {
  return (
    <div className={`${cardClass} flex min-h-36 flex-col justify-between p-5`}>
      <div className="flex justify-between gap-2">
        <div className="h-3 w-24 rounded bg-zinc-100" />
        <div className="h-3 w-14 rounded bg-zinc-100" />
      </div>
      <div className="h-8 w-28 rounded bg-zinc-200" />
      <div className="h-3 w-32 border-t border-zinc-100 pt-3" />
    </div>
  );
}

function SecondaryKpiSkeleton() {
  return (
    <div className={`${cardClass} flex min-h-36 flex-col p-3.5`}>
      <div className="h-3 w-24 rounded bg-zinc-100" />
      <div className="mt-3 h-5 w-16 rounded bg-zinc-200" />
      <div className="mt-auto h-3 w-20 rounded bg-zinc-100" />
    </div>
  );
}

function ReviewSectionSkeleton() {
  return (
    <section className={`mt-4 ${cardClass} p-5`}>
      <div className="flex justify-between gap-3">
        <div>
          <div className="h-5 w-32 rounded bg-zinc-200" />
          <div className="mt-2 h-3 w-64 max-w-full rounded bg-zinc-100" />
        </div>
        <div>
          <div className="h-5 w-12 rounded bg-zinc-200" />
          <div className="mt-2 h-3 w-16 rounded bg-zinc-100" />
        </div>
      </div>
      <div className="mt-4 grid gap-6 border-t border-zinc-100 pt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
        <div>
          <div className="h-3 w-20 rounded bg-zinc-100" />
          <div className="mt-3 h-[250px] rounded-xl bg-zinc-50" />
        </div>
        <div>
          <div className="h-3 w-20 rounded bg-zinc-100" />
          <div className="mt-3 space-y-4">
            {[...Array(6)].map((_, index) => (
              <div key={index} className="h-3 rounded bg-zinc-100" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DashboardSectionSkeleton({
  className,
  metricCount = 0,
  bodyRows = 0,
}: {
  className: string;
  metricCount?: number;
  bodyRows?: number;
}) {
  return (
    <section className={`${className} ${cardClass} p-5`}>
      <div className="flex justify-between gap-3">
        <div>
          <div className="h-5 w-40 rounded bg-zinc-200" />
          <div className="mt-2 h-3 w-64 max-w-full rounded bg-zinc-100" />
        </div>
        <div className="h-5 w-20 rounded bg-zinc-100" />
      </div>
      <div className="mt-4 border-t border-zinc-100 pt-4">
        {metricCount > 0 && (
          <div
            className={`grid gap-3 ${metricCount === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"}`}
          >
            {[...Array(metricCount)].map((_, index) => (
              <div key={index} className="rounded-xl bg-zinc-50 p-3">
                <div className="h-3 w-16 rounded bg-zinc-100" />
                <div className="mt-2 h-5 w-20 rounded bg-zinc-200" />
              </div>
            ))}
          </div>
        )}
        {bodyRows > 0 && (
          <div className={`${metricCount ? "mt-4" : ""} space-y-3`}>
            {[...Array(bodyRows)].map((_, index) => (
              <div key={index} className="h-14 rounded-xl bg-zinc-50" />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
