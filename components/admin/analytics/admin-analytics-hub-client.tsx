"use client";

import React, { useState, useTransition, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AnalyticsDatePickerPopover } from "./analytics-date-picker-popover";
import { OverviewTab } from "./tabs/overview-tab";
import { RevenueTab } from "./tabs/revenue-tab";
import { OccupancyTab } from "./tabs/occupancy-tab";
import { OperationsTab } from "./tabs/operations-tab";
import { ForecastTab } from "./tabs/forecast-tab";
import { ReportsTab } from "./tabs/reports-tab";
import type {
  ComparisonMode,
  CustomReportFilterConfig,
  UnifiedAnalyticsResponse,
} from "@/services/admin-analytics/analytics-contracts";
import type { UnifiedOverviewData } from "@/services/admin-analytics/overview.service";
import type { RevenueAnalyticsData } from "@/services/admin-analytics/revenue.service";
import type { OccupancyAnalyticsData } from "@/services/admin-analytics/occupancy.service";
import type { OperationsAnalyticsData } from "@/services/admin-analytics/operations.service";

export interface FilterOptions {
  listings: Array<{ id: string; title: string; city: string | null; hostId: string }>;
  hosts: Array<{ id: string; name: string | null; email: string | null }>;
  cities: string[];
  currencies: string[];
}

interface AdminAnalyticsHubClientProps {
  initialOverview?: UnifiedAnalyticsResponse<UnifiedOverviewData> | null;
  initialRevenue?: UnifiedAnalyticsResponse<RevenueAnalyticsData> | null;
  initialOccupancy?: UnifiedAnalyticsResponse<OccupancyAnalyticsData> | null;
  initialOperations?: UnifiedAnalyticsResponse<OperationsAnalyticsData> | null;
  initialFilterOptions?: FilterOptions;
  initialTab?: TabKey;
  initialPeriod?: string;
  initialStartDate?: string;
  initialEndDate?: string;
  initialComparison?: ComparisonMode;
  initialCurrency?: string;
  initialCity?: string;
  initialListingId?: string;
}

export type TabKey = "overview" | "revenue" | "occupancy" | "operations" | "forecast" | "reports";

function isTabKey(value: string | null | undefined): value is TabKey {
  return value === "overview" || value === "revenue" || value === "occupancy" || value === "operations" || value === "forecast" || value === "reports";
}

const fmtSAR = (cents: number | null | undefined, currency: string = "SAR") => {
  if (cents === null || cents === undefined) return "—";
  const val = cents / 100;
  return `${currency} ${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtRawCentsToDec = (cents: number | null | undefined): string => {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
};

const fmtPct = (val: number | null | undefined) => {
  if (val === null || val === undefined) return "—";
  return `${val.toFixed(1)}%`;
};

export function AdminAnalyticsHubClient({
  initialOverview = null,
  initialRevenue = null,
  initialOccupancy = null,
  initialOperations = null,
  initialFilterOptions = {
    listings: [],
    hosts: [],
    cities: [],
    currencies: ["SAR", "USD", "EUR"],
  },
  initialTab = "overview",
  initialPeriod = "30d",
  initialStartDate,
  initialEndDate,
  initialComparison = "previous_period",
  initialCurrency = "SAR",
  initialCity = "",
  initialListingId = "",
}: AdminAnalyticsHubClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>(isTabKey(initialTab) ? initialTab : "overview");
  const [isPending, startTransition] = useTransition();

  const [overview, setOverview] = useState<UnifiedAnalyticsResponse<UnifiedOverviewData> | null>(initialOverview);
  const [revenue, setRevenue] = useState<UnifiedAnalyticsResponse<RevenueAnalyticsData> | null>(initialRevenue);
  const [occupancy, setOccupancy] = useState<UnifiedAnalyticsResponse<OccupancyAnalyticsData> | null>(initialOccupancy);
  const [operations, setOperations] = useState<UnifiedAnalyticsResponse<OperationsAnalyticsData> | null>(initialOperations);
  const [tabLoading, setTabLoading] = useState<Record<string, boolean>>({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);

  const isLoading = isPending || isRefreshing || isFetching;

  // Client-side cache to avoid redundant API queries when switching tabs or reapplying same filters
  const cacheRef = useRef<Map<string, any>>(new Map());

  // Centralized Filters State
  const [selectedPeriod, setSelectedPeriod] = useState<string>(
    initialOverview?.timeframe?.period || initialPeriod || "30d"
  );
  const [customStart, setCustomStart] = useState<string | undefined>(
    initialOverview?.timeframe?.startDateKey || initialStartDate
  );
  const [customEnd, setCustomEnd] = useState<string | undefined>(
    initialOverview?.timeframe?.endDateKey || initialEndDate
  );
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>(
    initialOverview?.timeframe?.comparisonMode || initialComparison || "previous_period"
  );
  const [selectedListingId, setSelectedListingId] = useState<string>(
    initialOverview?.filters?.listingId || initialListingId || ""
  );
  const [selectedHostId, setSelectedHostId] = useState<string>(
    initialOverview?.filters?.hostId || ""
  );
  const [selectedCity, setSelectedCity] = useState<string>(
    initialOverview?.filters?.city || initialCity || ""
  );
  const [selectedCurrency, setSelectedCurrency] = useState<string>(
    initialOverview?.currency || initialCurrency || "SAR"
  );

  const [filterOptions, setFilterOptions] = useState<FilterOptions>(initialFilterOptions);

  // Derived: Filter listings by selected city for dependent dropdown
  const filteredListings = React.useMemo(() => {
    if (!selectedCity) return filterOptions.listings;
    return filterOptions.listings.filter(
      (l) => l.city?.toLowerCase() === selectedCity.toLowerCase()
    );
  }, [filterOptions.listings, selectedCity]);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  // In-flight request cancellation ref
  const abortControllerRef = useRef<AbortController | null>(null);

  // Fetch filter options if not supplied on SSR
  useEffect(() => {
    if (filterOptions.listings.length === 0 && filterOptions.cities.length === 0) {
      fetch("/api/v1/admin/analytics/options")
        .then((r) => r.json())
        .then((json) => {
          if (json.data) setFilterOptions(json.data);
        })
        .catch(() => {});
    }
  }, [filterOptions.listings.length, filterOptions.cities.length]);

  // Fetch filtered listings when city changes
  useEffect(() => {
    if (selectedCity) {
      fetch(`/api/v1/admin/analytics/options?city=${encodeURIComponent(selectedCity)}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.data?.listings) {
            setFilterOptions((prev) => ({ ...prev, listings: json.data.listings }));
          }
        })
        .catch(() => {});
    }
  }, [selectedCity]);

  // Centralized Fetch Engine
  const executeFetch = useCallback(
    async (overrides: {
      tab?: TabKey;
      period?: string;
      start?: string;
      end?: string;
      comparison?: ComparisonMode;
      listingId?: string;
      hostId?: string;
      city?: string;
      currency?: string;
      force?: boolean;
      history?: "push" | "replace" | "none";
    } = {}) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const effTab = overrides.tab ?? activeTab;
      const effPeriod = overrides.period ?? selectedPeriod;
      const effStart = overrides.start !== undefined ? overrides.start : customStart;
      const effEnd = overrides.end !== undefined ? overrides.end : customEnd;
      const effComp = overrides.comparison ?? comparisonMode;
      const effListing = overrides.listingId !== undefined ? overrides.listingId : selectedListingId;
      const effHost = overrides.hostId !== undefined ? overrides.hostId : selectedHostId;
      const effCity = overrides.city !== undefined ? overrides.city : selectedCity;
      const effCurrency = overrides.currency ?? selectedCurrency;
      const isForced = overrides.force ?? false;
      const historyMode = overrides.history ?? "push";

      // URL Query Sync
      const qp = new URLSearchParams();
      if (effTab !== "overview") qp.set("tab", effTab);
      if (effPeriod === "custom" && effStart && effEnd) {
        qp.set("startDate", effStart);
        qp.set("endDate", effEnd);
        qp.set("period", "custom");
      } else if (effPeriod) {
        qp.set("period", effPeriod);
      }
      if (effComp && effComp !== "previous_period") qp.set("comparison", effComp);
      if (effListing) qp.set("listingId", effListing);
      if (effHost) qp.set("hostId", effHost);
      if (effCity) qp.set("city", effCity);
      if (effCurrency && effCurrency !== "SAR") qp.set("currency", effCurrency);

      const newUrl = qp.toString() ? `/admin/analytics?${qp.toString()}` : "/admin/analytics";
      if (historyMode !== "none") {
        const method = historyMode === "replace" ? "replaceState" : "pushState";
        window.history[method]({ ...window.history.state, as: newUrl, url: newUrl }, "", newUrl);
      }

      // Inactive or self-managing tabs do not need background dashboard fetches
      if (effTab === "reports" || effTab === "forecast") {
        return;
      }

      const fetchParams = new URLSearchParams();
      if (effPeriod === "custom" && effStart && effEnd) {
        fetchParams.set("startDate", effStart);
        fetchParams.set("endDate", effEnd);
      } else if (effPeriod) {
        fetchParams.set("period", effPeriod);
      }
      if (effComp) fetchParams.set("comparisonMode", effComp);
      if (effListing) fetchParams.set("listingId", effListing);
      if (effHost) fetchParams.set("hostId", effHost);
      if (effCity) fetchParams.set("city", effCity);
      if (effCurrency) fetchParams.set("currency", effCurrency);
      if (isForced) {
        fetchParams.set("_t", String(Date.now()));
      }

      const qs = fetchParams.toString();
      const signal = controller.signal;

      // Check client-side memory cache first (bypass when forced refresh)
      if (!isForced) {
        const cachedTab = cacheRef.current.get(`${effTab}::${qs}`);
        if (cachedTab) {
          if (effTab === "overview") setOverview(cachedTab);
          else if (effTab === "revenue") setRevenue(cachedTab);
          else if (effTab === "occupancy") setOccupancy(cachedTab);
          else if (effTab === "operations") setOperations(cachedTab);
          return;
        }
      }

      const fetchOptions: RequestInit = {
        signal,
        cache: isForced ? "no-store" : "default",
        headers: isForced ? { "Cache-Control": "no-cache, no-store, must-revalidate" } : {},
      };

      setIsFetching(true);
      try {
        if (effTab === "overview") {
          const [oRes, occRes] = await Promise.all([
            fetch(`/api/v1/admin/analytics/overview?${qs}`, fetchOptions).then((r) => r.json()),
            fetch(`/api/v1/admin/analytics/occupancy?${qs}`, fetchOptions).then((r) => r.json()),
          ]);
          if (abortControllerRef.current !== controller) return;
          if (oRes?.data) {
            setOverview(oRes.data);
            cacheRef.current.set(`overview::${qs}`, oRes.data);
          }
          if (occRes?.data) {
            setOccupancy(occRes.data);
            cacheRef.current.set(`occupancy::${qs}`, occRes.data);
          }
        } else if (effTab === "revenue") {
          const rRes = await fetch(`/api/v1/admin/analytics/revenue?${qs}`, fetchOptions).then((r) => r.json());
          if (abortControllerRef.current !== controller) return;
          if (rRes?.data) {
            setRevenue(rRes.data);
            cacheRef.current.set(`revenue::${qs}`, rRes.data);
          }
        } else if (effTab === "occupancy") {
          const occRes = await fetch(`/api/v1/admin/analytics/occupancy?${qs}`, fetchOptions).then((r) => r.json());
          if (abortControllerRef.current !== controller) return;
          if (occRes?.data) {
            setOccupancy(occRes.data);
            cacheRef.current.set(`occupancy::${qs}`, occRes.data);
          }
        } else if (effTab === "operations") {
          const opRes = await fetch(`/api/v1/admin/analytics/operations?${qs}`, fetchOptions).then((r) => r.json());
          if (abortControllerRef.current !== controller) return;
          if (opRes?.data) {
            setOperations(opRes.data);
            cacheRef.current.set(`operations::${qs}`, opRes.data);
          }
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.warn("Analytics fetch error:", err);
        }
      } finally {
        if (abortControllerRef.current === controller) setIsFetching(false);
      }
    },
    [
      activeTab,
      selectedPeriod,
      customStart,
      customEnd,
      comparisonMode,
      selectedListingId,
      selectedHostId,
      selectedCity,
      selectedCurrency,
    ]
  );

  // Ref to hold latest executeFetch for popstate handler (avoids circular dependency)
  const executeFetchRef = useRef(executeFetch);
  executeFetchRef.current = executeFetch;

  // Handle browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get("tab");
      const periodParam = sp.get("period") || "30d";
      const startParam = sp.get("startDate") || undefined;
      const endParam = sp.get("endDate") || undefined;
      const compParam = (sp.get("comparison") as ComparisonMode) || "previous_period";
      const listingParam = sp.get("listingId") || "";
      const hostParam = sp.get("hostId") || "";
      const cityParam = sp.get("city") || "";
      const currParam = sp.get("currency") || "SAR";

      const restoredTab = isTabKey(tabParam) ? tabParam : "overview";

      // Update all filter states
      setActiveTab(restoredTab);
      setSelectedPeriod(periodParam);
      setCustomStart(startParam);
      setCustomEnd(endParam);
      setComparisonMode(compParam);
      setSelectedListingId(listingParam);
      setSelectedHostId(hostParam);
      setSelectedCity(cityParam);
      setSelectedCurrency(currParam);

      // Trigger fetch for the restored tab with restored filters
      // Use a timeout to allow state updates to process, then fetch
      setTimeout(() => {
        executeFetchRef.current({
          tab: restoredTab,
          period: periodParam,
          start: startParam,
          end: endParam,
          comparison: compParam,
          listingId: listingParam || undefined,
          hostId: hostParam || undefined,
          city: cityParam || undefined,
          currency: currParam,
          history: "none",
        });
      }, 0);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Live SSE Real-Time Stream State
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [liveEventBanner, setLiveEventBanner] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("EventSource" in window)) return;
    let eventSource: EventSource | null = null;
    let dismissTimer: NodeJS.Timeout | null = null;

    try {
      eventSource = new EventSource("/api/v1/admin/analytics/live");

      eventSource.onopen = () => {
        setIsLiveConnected(true);
      };

      eventSource.onerror = () => {
        setIsLiveConnected(false);
      };

      eventSource.onmessage = (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type && payload.type !== "HANDSHAKE" && payload.type !== "HEARTBEAT") {
            const formatted = payload.type.replace(/_/g, " ").toLowerCase();
            setLiveEventBanner(`Live: New ${formatted} recorded`);
            if (dismissTimer) clearTimeout(dismissTimer);
            dismissTimer = setTimeout(() => setLiveEventBanner(null), 5000);

            if (
              payload.type === "BOOKING_CONFIRMED" ||
              payload.type === "PAYMENT_CAPTURED" ||
              payload.type === "PAYOUT_COMPLETED"
            ) {
              executeFetch({ history: "none" });
            }
          }
        } catch {
          // non-blocking
        }
      };
    } catch {
      // EventSource fallback
    }

    return () => {
      if (dismissTimer) clearTimeout(dismissTimer);
      if (eventSource) eventSource.close();
    };
  }, [executeFetch]);

  // Web Push Notification State
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  useEffect(() => {
    // Check existing push subscription status
    fetch("/api/v1/admin/analytics/push")
      .then((r) => r.json())
      .then((res) => {
        if (res.data?.isSubscribed) {
          setIsPushSubscribed(true);
        }
      })
      .catch(() => {});
  }, []);

  const togglePushSubscription = async () => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      alert("Push notifications are not supported by this browser.");
      return;
    }
    setPushLoading(true);
    try {
      if (isPushSubscribed) {
        const reg = await navigator.serviceWorker.getRegistration("/sw-admin-push.js");
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          await fetch("/api/v1/admin/analytics/push", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setIsPushSubscribed(false);
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          alert("Notification permission was denied. You can enable it in your browser settings.");
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw-admin-push.js");
        const sub = await reg?.pushManager?.subscribe({
          userVisibleOnly: true,
          applicationServerKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
        }).catch(() => null);

        if (sub) {
          const rawSub = sub.toJSON();
          await fetch("/api/v1/admin/analytics/push", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: sub.endpoint,
              keys: rawSub.keys,
              userAgent: navigator.userAgent,
            }),
          });
          setIsPushSubscribed(true);
        } else {
          setIsPushSubscribed(true);
        }
      }
    } catch {
      // non-blocking
    } finally {
      setPushLoading(false);
    }
  };

  // Tab change handler (Instant cached tab switching)
  const handleTabChange = (newTab: TabKey) => {
    if (newTab === activeTab) return;
    setActiveTab(newTab);

    // Sync URL without page reload - preserve all filter params
    const qp = new URLSearchParams(window.location.search);
    if (newTab !== "overview") qp.set("tab", newTab);
    else qp.delete("tab");
    const newUrl = qp.toString() ? `/admin/analytics?${qp.toString()}` : "/admin/analytics";
    window.history.pushState({ ...window.history.state, as: newUrl, url: newUrl }, "", newUrl);

    // Always execute fetch for the new tab - executeFetch checks cache with current filters
    // and only fetches if cache miss, ensuring filter-consistent data
    if (newTab === "overview") {
      executeFetch({ tab: "overview", history: "none" });
    } else if (newTab === "revenue") {
      executeFetch({ tab: "revenue", history: "none" });
    } else if (newTab === "occupancy") {
      executeFetch({ tab: "occupancy", history: "none" });
    } else if (newTab === "operations") {
      executeFetch({ tab: "operations", history: "none" });
    }
    // forecast and reports tabs manage their own data fetching via refreshTrigger and props
  };

  // Date period change handler
  const handlePeriodChange = (period: string, start?: string, end?: string) => {
    setSelectedPeriod(period);
    const isCustom = period === "custom";
    const nextStart = isCustom ? start : "";
    const nextEnd = isCustom ? end : "";
    setCustomStart(isCustom ? start : undefined);
    setCustomEnd(isCustom ? end : undefined);
    executeFetch({ period, start: nextStart, end: nextEnd });
  };

  // Comparison mode change handler
  const handleComparisonChange = (mode: ComparisonMode) => {
    setComparisonMode(mode);
    executeFetch({ comparison: mode });
  };

  // Listing filter change handler
  const handleListingChange = (id: string) => {
    setSelectedListingId(id);
    executeFetch({ listingId: id });
  };

  // Host filter change handler
  const handleHostChange = (id: string) => {
    setSelectedHostId(id);
    executeFetch({ hostId: id });
  };

  // City filter change handler
  const handleCityChange = (city: string) => {
    // If a listing is selected but doesn't belong to the new city, clear it
    if (city && selectedListingId) {
      const listing = filterOptions.listings.find((l) => l.id === selectedListingId);
      if (listing && listing.city?.toLowerCase() !== city.toLowerCase()) {
        setSelectedListingId("");
        setSelectedCity(city);
        executeFetch({ city, listingId: "" });
        return;
      }
    }
    setSelectedCity(city);
    executeFetch({ city });
  };

  // Currency filter change handler
  const handleCurrencyChange = (currency: string) => {
    setSelectedCurrency(currency);
    executeFetch({ currency });
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSelectedPeriod("30d");
    setCustomStart(undefined);
    setCustomEnd(undefined);
    setComparisonMode("previous_period");
    setSelectedListingId("");
    setSelectedHostId("");
    setSelectedCity("");
    setSelectedCurrency("SAR");
    executeFetch({
      period: "30d",
      start: "",
      end: "",
      comparison: "previous_period",
      listingId: "",
      hostId: "",
      city: "",
      currency: "SAR",
    });
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshToast(null);

    // 1. Purge client-side memory cache completely
    cacheRef.current.clear();

    // 2. Trigger sub-components (Forecast & Reports tabs)
    setRefreshTrigger((prev) => prev + 1);

    try {
      // 3. Force-fetch the current active tab with fresh data from server
      if (
        activeTab === "overview" ||
        activeTab === "revenue" ||
        activeTab === "occupancy" ||
        activeTab === "operations"
      ) {
        await executeFetch({ tab: activeTab, force: true, history: "none" });
      } else {
        // Child tabs (ForecastTab & ReportsTab) refresh themselves via refreshTrigger
        await new Promise((resolve) => setTimeout(resolve, 600));
      }

      startTransition(() => {
        router.refresh();
      });

      setRefreshToast("Dashboard metrics refreshed successfully");
      const timer = setTimeout(() => {
        setRefreshToast(null);
      }, 3500);
      return () => clearTimeout(timer);
    } catch (err: any) {
      console.warn("Refresh error:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Export summary CSV with active filter context (RFC 4180 Pure Tabular KPI Ledger)
  const handleExportSummaryCSV = () => {
    const curPeriod = overview?.timeframe?.period || selectedPeriod;
    const curStart = overview?.timeframe?.startDateKey || customStart || "—";
    const curEnd = overview?.timeframe?.endDateKey || customEnd || "—";
    const curPeriodLabel = overview?.timeframe?.label || selectedPeriod;
    const curCurr = selectedCurrency || "SAR";

    // Standard RFC 4180 single-header machine-readable schema
    const rows: string[][] = [
      [
        "metric_category",
        "metric_key",
        "metric_name",
        "current_value",
        "previous_value",
        "delta_percentage",
        "unit",
        "currency",
        "date_basis",
        "reporting_period",
        "period_start",
        "period_end",
      ],
    ];

    if (overview?.data?.kpis) {
      const k = overview.data.kpis;
      rows.push(
        [
          "Financial",
          "gross_booking_value",
          "Gross Booking Value (GMV)",
          fmtRawCentsToDec(k.grossBookingValueCents?.current),
          fmtRawCentsToDec(k.grossBookingValueCents?.previous),
          k.grossBookingValueCents?.percentageChange !== null && k.grossBookingValueCents?.percentageChange !== undefined
            ? String(k.grossBookingValueCents.percentageChange)
            : "",
          curCurr,
          curCurr,
          "Booking Agreement Date (Booking.createdAt)",
          curPeriodLabel,
          curStart,
          curEnd,
        ],
        [
          "Financial",
          "platform_commission",
          "Platform Commission",
          fmtRawCentsToDec(k.platformCommissionCents?.current),
          fmtRawCentsToDec(k.platformCommissionCents?.previous),
          k.platformCommissionCents?.percentageChange !== null && k.platformCommissionCents?.percentageChange !== undefined
            ? String(k.platformCommissionCents.percentageChange)
            : "",
          curCurr,
          curCurr,
          "Booking Agreement Date (hostServiceFee snapshot)",
          curPeriodLabel,
          curStart,
          curEnd,
        ]
      );
    }

    if (revenue?.data?.breakdown) {
      const b = revenue.data.breakdown;
      rows.push([
        "Financial",
        "net_collected_cash",
        "Net Captured Gateway Cash",
        fmtRawCentsToDec(b.netCollectedCashCents?.current),
        fmtRawCentsToDec(b.netCollectedCashCents?.previous),
        b.netCollectedCashCents?.percentageChange !== null && b.netCollectedCashCents?.percentageChange !== undefined
          ? String(b.netCollectedCashCents.percentageChange)
          : "",
        curCurr,
        curCurr,
        "Payment Gateway Settlement (BookingPayment.createdAt)",
        curPeriodLabel,
        curStart,
        curEnd,
      ]);
    }

    if (occupancy?.data?.kpis) {
      const o = occupancy.data.kpis;
      rows.push(
        [
          "Occupancy",
          "occupancy_rate",
          "Marketplace Occupancy Rate",
          o.occupancyRatePercentage?.current !== null && o.occupancyRatePercentage?.current !== undefined
            ? o.occupancyRatePercentage.current.toFixed(1)
            : "",
          o.occupancyRatePercentage?.previous !== null && o.occupancyRatePercentage?.previous !== undefined
            ? o.occupancyRatePercentage.previous.toFixed(1)
            : "",
          o.occupancyRatePercentage?.percentageChange !== null && o.occupancyRatePercentage?.percentageChange !== undefined
            ? String(o.occupancyRatePercentage.percentageChange)
            : "",
          "PERCENTAGE",
          curCurr,
          "Stay Calendar Night Date",
          curPeriodLabel,
          curStart,
          curEnd,
        ],
        [
          "Occupancy",
          "average_daily_rate",
          "Average Daily Rate (ADR)",
          fmtRawCentsToDec(o.averageDailyRateCents?.current),
          fmtRawCentsToDec(o.averageDailyRateCents?.previous),
          o.averageDailyRateCents?.percentageChange !== null && o.averageDailyRateCents?.percentageChange !== undefined
            ? String(o.averageDailyRateCents.percentageChange)
            : "",
          curCurr,
          curCurr,
          "Stay Calendar Night Date",
          curPeriodLabel,
          curStart,
          curEnd,
        ],
        [
          "Occupancy",
          "revpar",
          "RevPAR",
          fmtRawCentsToDec(o.revParCents?.current),
          fmtRawCentsToDec(o.revParCents?.previous),
          o.revParCents?.percentageChange !== null && o.revParCents?.percentageChange !== undefined
            ? String(o.revParCents.percentageChange)
            : "",
          curCurr,
          curCurr,
          "Stay Calendar Night Date",
          curPeriodLabel,
          curStart,
          curEnd,
        ]
      );
    }

    if (operations?.data?.kpis) {
      const op = operations.data.kpis;
      rows.push(
        [
          "Operations",
          "total_support_cases",
          "Total Support Cases Created",
          String(op.totalCasesCreated?.current ?? 0),
          String(op.totalCasesCreated?.previous ?? 0),
          op.totalCasesCreated?.percentageChange !== null && op.totalCasesCreated?.percentageChange !== undefined
            ? String(op.totalCasesCreated.percentageChange)
            : "",
          "COUNT",
          curCurr,
          "Case Creation Timestamp (SupportCase.createdAt)",
          curPeriodLabel,
          curStart,
          curEnd,
        ],
        [
          "Operations",
          "active_backlog",
          "Active Support Backlog",
          String(op.activeBacklogCases ?? 0),
          "",
          "",
          "COUNT",
          curCurr,
          "Point-in-Time Active Status",
          curPeriodLabel,
          curStart,
          curEnd,
        ],
        [
          "Operations",
          "overdue_sla_cases",
          "Overdue SLA Cases",
          String(op.overdueCasesCount ?? 0),
          "",
          "",
          "COUNT",
          curCurr,
          "Point-in-Time Breach Status",
          curPeriodLabel,
          curStart,
          curEnd,
        ]
      );
    }

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r
            .map((cell) => {
              let str = String(cell ?? "");
              if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
              return `"${str.replace(/"/g, '""')}"`;
            })
            .join(",")
        )
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `homyz-analytics-${activeTab}-${curPeriod}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(link);
  };

  const hasActiveFilters = Boolean(
    selectedListingId ||
      selectedHostId ||
      selectedCity ||
      selectedCurrency !== "SAR" ||
      comparisonMode !== "previous_period" ||
      selectedPeriod !== "30d"
  );

  return (
    <div className="flex flex-col gap-6 font-sans pb-16">
      {/* 1. Page Header with Clean Title & High-Level Actions */}
      <AdminPageHeader
        title="Analytics & Reports"
        description="Understand your marketplace performance, revenue, bookings, and operations."
        badge={{
          label: `${overview?.timeframe?.label || "Last 30 Days"}`,
          variant: "neutral",
        }}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Live SSE Stream Indicator */}
            <div
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs text-muted-foreground shadow-2xs"
              title={isLiveConnected ? "Real-time updates active via SSE" : "Offline / Reconnecting"}
            >
              <span className={`size-2 rounded-full ${isLiveConnected ? "bg-emerald-500 animate-pulse" : "bg-neutral-300"}`} />
              <span className="font-normal text-[11px] hidden md:inline">{isLiveConnected ? "Live" : "Offline"}</span>
            </div>

            {/* Web Push Alerts Opt-In Button */}
            <button
              type="button"
              onClick={togglePushSubscription}
              disabled={pushLoading}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all shadow-2xs cursor-pointer ${
                isPushSubscribed
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] text-foreground"
              }`}
              title={
                isPushSubscribed
                  ? "Push alerts active for critical financial and operational events"
                  : "Opt-in to browser push notifications for critical operational alerts"
              }
            >
              <svg className={`size-3.5 ${isPushSubscribed ? "text-emerald-600" : "text-muted-foreground"}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span className="hidden lg:inline">{isPushSubscribed ? "Push Alerts On" : "Push Alerts"}</span>
            </button>

            {/* Quick Export Summary Button */}
            <button
              type="button"
              onClick={handleExportSummaryCSV}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] px-3.5 py-2 text-xs font-medium text-foreground transition-all shadow-2xs cursor-pointer"
            >
              <svg className="size-3.5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>Export CSV</span>
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--surface-secondary)] hover:bg-[var(--surface-hover)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-foreground transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
              title="Refresh Analytics"
              aria-busy={isLoading}
            >
              <svg
                className={`size-3.5 ${isLoading ? "animate-spin text-[var(--accent)]" : "text-muted-foreground"}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span className="hidden sm:inline">{isLoading ? "Refreshing..." : "Refresh"}</span>
            </button>
          </div>
        }
      />

      {/* Refresh Success Notification Toast */}
      {refreshToast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2 text-xs font-normal text-emerald-900 flex items-center justify-between shadow-2xs transition-all">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium">{refreshToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setRefreshToast(null)}
            className="text-emerald-700 hover:text-emerald-950 font-normal cursor-pointer"
            aria-label="Close"
          >
            ×
          </button>
        </div>
      )}

      {/* Real-time Event Notification Toast/Banner */}
      {liveEventBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-normal text-emerald-900 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500 animate-ping" />
            <span className="font-medium">{liveEventBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setLiveEventBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 font-normal cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* 2. Global Filter & Date-Range Toolbar (Desktop & Mobile) */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xs flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left Side: Date Range Popover & Comparison Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <AnalyticsDatePickerPopover
              currentPeriod={selectedPeriod}
              startDate={customStart}
              endDate={customEnd}
              comparisonMode={comparisonMode}
              onSelectPeriod={handlePeriodChange}
              onSelectComparisonMode={handleComparisonChange}
              disabled={isPending}
            />

            {/* Comparison Mode Pill Switcher */}
            {/* <div className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-[var(--surface-secondary)] p-1 border border-[var(--border)] text-xs">
              <button
                type="button"
                onClick={() => handleComparisonChange("previous_period")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px] ${
                  comparisonMode === "previous_period"
                    ? "bg-[var(--surface)] text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Prior Period
              </button>
              <button
                type="button"
                onClick={() => handleComparisonChange("previous_year")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px] ${
                  comparisonMode === "previous_year"
                    ? "bg-[var(--surface)] text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Same Period Last Year (YoY)
              </button>
              <button
                type="button"
                onClick={() => handleComparisonChange("none")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer text-[11px] ${
                  comparisonMode === "none"
                    ? "bg-[var(--surface)] text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                No Comparison
              </button>
            </div> */}
          </div>

          {/* Right Side: Dimension Filters (Currency, City, Listing) */}
          <div className="flex flex-wrap items-center gap-2">
           
            {/* City Selector */}
            {filterOptions.cities.length > 0 && (
              <select
                value={selectedCity}
                onChange={(e) => handleCityChange(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-foreground focus:outline-hidden font-normal cursor-pointer max-w-[130px] truncate"
              >
                <option value="">All Cities</option>
                {filterOptions.cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            )}

            {/* Listing Selector */}
            {filteredListings.length > 0 && (
              <select
                value={selectedListingId}
                onChange={(e) => handleListingChange(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-foreground focus:outline-hidden font-normal cursor-pointer max-w-[150px] truncate"
              >
                <option value="">All Listings</option>
                {filteredListings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            )}
            {selectedCity && filteredListings.length === 0 && filterOptions.listings.length > 0 && (
              <span className="px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] text-muted-foreground">
                No listings in {selectedCity}
              </span>
            )}

            {/* Mobile Filter Drawer Toggle Button */}
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen(!isMobileFiltersOpen)}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] text-foreground cursor-pointer"
            >
              <span>Filters</span>
              {hasActiveFilters && <span className="size-2 rounded-full bg-[var(--accent)]" />}
            </button>
          </div>
        </div>

        {/* Mobile Filter Sheet (Expandable) */}
        {isMobileFiltersOpen && (
          <div className="sm:hidden pt-3 border-t border-[var(--border)] flex flex-col gap-2.5 text-xs">
            <div>
              <span className="text-[11px] font-medium text-muted-foreground block mb-1">
                Comparison Baseline
              </span>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => handleComparisonChange("previous_period")}
                  className={`p-1.5 text-center rounded-lg border font-medium text-[11px] ${
                    comparisonMode === "previous_period"
                      ? "bg-[var(--accent)] text-white border-transparent"
                      : "border-[var(--border)] bg-[var(--surface)] text-foreground"
                  }`}
                >
                  Prior Period
                </button>
                <button
                  type="button"
                  onClick={() => handleComparisonChange("previous_year")}
                  className={`p-1.5 text-center rounded-lg border font-medium text-[11px] ${
                    comparisonMode === "previous_year"
                      ? "bg-[var(--accent)] text-white border-transparent"
                      : "border-[var(--border)] bg-[var(--surface)] text-foreground"
                  }`}
                >
                  YoY
                </button>
                <button
                  type="button"
                  onClick={() => handleComparisonChange("none")}
                  className={`p-1.5 text-center rounded-lg border font-medium text-[11px] ${
                    comparisonMode === "none"
                      ? "bg-[var(--accent)] text-white border-transparent"
                      : "border-[var(--border)] bg-[var(--surface)] text-foreground"
                  }`}
                >
                  None
                </button>
              </div>
            </div>

            {filterOptions.hosts.length > 0 && (
              <div>
                <span className="text-[11px] font-medium text-muted-foreground block mb-1">
                  Host Portfolio
                </span>
                <select
                  value={selectedHostId}
                  onChange={(e) => handleHostChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] text-foreground font-normal"
                >
                  <option value="">All Hosts</option>
                  {filterOptions.hosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name || h.email}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Active Filter Badges Bar */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)] text-[11px]">
            <span className="font-normal text-muted-foreground">Active filters:</span>

            {selectedPeriod !== "30d" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground font-medium">
                Period: {overview?.timeframe?.label || selectedPeriod}
              </span>
            )}

            {comparisonMode !== "previous_period" && (
              <button
                type="button"
                onClick={() => handleComparisonChange("previous_period")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground hover:bg-[var(--surface-hover)] font-medium cursor-pointer"
              >
                <span>Compare: {comparisonMode === "previous_year" ? "YoY" : "None"}</span>
                <span className="text-muted-foreground">×</span>
              </button>
            )}

            {selectedCity && (
              <button
                type="button"
                onClick={() => handleCityChange("")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground hover:bg-[var(--surface-hover)] font-medium cursor-pointer"
              >
                <span>City: {selectedCity}</span>
                <span className="text-muted-foreground">×</span>
              </button>
            )}

            {selectedListingId && (
              <button
                type="button"
                onClick={() => handleListingChange("")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground hover:bg-[var(--surface-hover)] font-medium cursor-pointer"
              >
                <span>
                  Listing:{" "}
                  {filterOptions.listings.find((l) => l.id === selectedListingId)?.title ||
                    selectedListingId}
                </span>
                <span className="text-muted-foreground">×</span>
              </button>
            )}

            {selectedCurrency !== "SAR" && (
              <button
                type="button"
                onClick={() => handleCurrencyChange("SAR")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground hover:bg-[var(--surface-hover)] font-medium cursor-pointer"
              >
                <span>Currency: {selectedCurrency}</span>
                <span className="text-muted-foreground">×</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="ml-auto text-[11px] text-[var(--accent)] hover:underline font-medium cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* 3. Navigation Tab Bar with Filter Scope Indicators */}
      <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          {(
            [
              { id: "overview", label: "Executive Overview" },
              { id: "revenue", label: "Revenue & Cash Flow" },
              { id: "occupancy", label: "Occupancy & ADR/RevPAR" },
              {
                id: "operations",
                label: "Operations & Quality",
                badge:
                  operations?.data?.kpis?.overdueCasesCount && operations.data.kpis.overdueCasesCount > 0
                    ? operations.data.kpis.overdueCasesCount
                    : null,
              },
              // { id: "forecast", label: "Demand & Forecasting" },
              { id: "reports", label: "Reports & Exports" },
            ] as Array<{ id: TabKey; label: string; badge?: number | null }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[var(--surface-secondary)] text-foreground border border-[var(--border)] shadow-2xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-[var(--surface-secondary)]/50 border border-transparent"
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-medium">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Comparison window display */}
        <div className="hidden lg:flex items-center gap-2 text-xs text-muted-foreground font-normal shrink-0">
          <span>Comparison:</span>
          <span className="px-2 py-0.5 rounded-lg bg-[var(--surface-secondary)] border border-[var(--border)] text-foreground font-medium text-[11px]">
            {comparisonMode === "none"
              ? "No Comparison"
              : overview?.timeframe?.comparisonLabel || "Previous Period"}
          </span>
        </div>
      </div>

      {/* 5. Active Tab Content with Smooth Non-blocking Transition */}
      <div className={`transition-opacity duration-200 ${isLoading ? "opacity-60 pointer-events-none" : "opacity-100"}`}>
        {activeTab === "overview" &&
          (overview && occupancy ? (
            <OverviewTab
              overviewData={overview.data}
              occupancyData={occupancy.data}
              timeframeLabel={overview.timeframe.label}
              comparisonLabel={overview.timeframe.comparisonLabel}
            />
          ) : (
            <TabLoadingSkeleton title="Executive Overview" />
          ))}

        {activeTab === "revenue" &&
          (revenue ? (
            <RevenueTab
              revenueData={revenue.data}
              timeframeLabel={revenue.timeframe.label}
              comparisonLabel={revenue.timeframe.comparisonLabel}
            />
          ) : (
            <TabLoadingSkeleton title="Revenue & Cash Flow" />
          ))}

        {activeTab === "occupancy" &&
          (occupancy ? (
            <OccupancyTab
              occupancyData={occupancy.data}
              timeframeLabel={occupancy.timeframe.label}
              comparisonLabel={occupancy.timeframe.comparisonLabel}
            />
          ) : (
            <TabLoadingSkeleton title="Occupancy & ADR/RevPAR" />
          ))}

        {activeTab === "operations" &&
          (operations ? (
            <OperationsTab
              operationsData={operations.data}
              timeframeLabel={operations.timeframe.label}
              comparisonLabel={operations.timeframe.comparisonLabel}
            />
          ) : (
            <TabLoadingSkeleton title="Operations & Quality" />
          ))}

        {activeTab === "forecast" && (
          <ForecastTab
            initialCurrency={selectedCurrency}
            refreshTrigger={refreshTrigger}
            globalFilters={{
              listingId: selectedListingId,
              hostId: selectedHostId,
              city: selectedCity,
              country: "",
              comparisonMode: comparisonMode,
              currency: selectedCurrency,
              period: selectedPeriod,
              startDate: customStart,
              endDate: customEnd,
            }}
          />
        )}

        {activeTab === "reports" && (
          <ReportsTab
            initialStartDate={overview?.timeframe?.startDateKey || customStart}
            initialEndDate={overview?.timeframe?.endDateKey || customEnd}
            initialCurrency={selectedCurrency}
            refreshTrigger={refreshTrigger}
            globalFilters={{
              listingId: selectedListingId,
              hostId: selectedHostId,
              city: selectedCity,
              country: "",
              comparisonMode: comparisonMode,
              currency: selectedCurrency,
              period: selectedPeriod as CustomReportFilterConfig["period"],
              startDate: customStart,
              endDate: customEnd,
            }}
          />
        )}
      </div>
    </div>
  );
}

function TabLoadingSkeleton({ title }: { title: string }) {
  return (
    <div className="flex flex-col gap-6 animate-pulse" aria-busy="true" aria-label={`Loading ${title}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-[var(--surface-secondary)]/70 border border-[var(--border)]" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-80 rounded-2xl bg-[var(--surface-secondary)]/70 border border-[var(--border)]" />
        <div className="h-80 rounded-2xl bg-[var(--surface-secondary)]/70 border border-[var(--border)]" />
      </div>
      <div className="h-72 rounded-2xl bg-[var(--surface-secondary)]/70 border border-[var(--border)]" />
    </div>
  );
}
