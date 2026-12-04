"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";
import type {
  HostEarningsTransactionKind,
  HostEarningsTransactionResult,
} from "@/services/payout.service";

const statusStyle = (status: string) =>
  status === "PAID"
    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
    : status === "PROCESSING"
      ? "bg-amber-50 text-amber-700 border border-amber-200"
      : "bg-[#FEF9EE] text-[#D97706] border border-[#FCDF9C]";

export function HostTransactionsClient({
  kind,
  initialData,
  initialCurrency,
}: {
  kind: HostEarningsTransactionKind;
  initialData: HostEarningsTransactionResult;
  initialCurrency: string;
}) {
  const { t, language } = useLanguage();
  const pathname = usePathname(),
    router = useRouter(),
    searchParams = useSearchParams();

  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(language, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount / 100);

  const dt = (value?: string | null) =>
    value
      ? new Intl.DateTimeFormat(language, {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(value))
      : t("host_tx_date_pending", "Date pending");

  const statusLabel = (status: string) => {
    switch (status) {
      case "SCHEDULED":
        return t("host_tx_status_scheduled", "Scheduled");
      case "ELIGIBLE_SETTLEMENT":
        return t("host_tx_status_ready", "Ready");
      case "PROCESSING":
        return t("host_tx_status_processing", "Processing");
      case "PAID":
        return t("host_tx_status_paid", "Paid");
      default:
        return status.replaceAll("_", " ");
    }
  };

  const datePresetLabel = (presetKey: string) => {
    switch (presetKey) {
      case "all":
        return t("host_tx_date_all", "All dates");
      case "next_30_days":
        return t("host_tx_date_next_30", "Next 30 days");
      case "next_60_days":
        return t("host_tx_date_next_60", "Next 60 days");
      case "next_90_days":
        return t("host_tx_date_next_90", "Next 90 days");
      case "this_month":
        return t("host_report_period_this_month", "This month");
      case "last_month":
        return t("host_report_period_last_month", "Last month");
      case "last_30_days":
        return t("host_dash_kpi_last_30_days", "Last 30 days");
      case "this_year":
        return t("host_tx_date_this_year", "This year");
      case "custom":
        return t("host_report_period_custom", "Custom range");
      default:
        return presetKey.replaceAll("_", " ");
    }
  };
  const { currency: globalDisplayCurrency } = useCurrency();
  const activeCurrency = (searchParams.get("currency") || initialCurrency).toUpperCase();
  const prevGlobalCurrency = useRef(globalDisplayCurrency);
  const [data, setData] = useState(initialData),
    [loading, setLoading] = useState(false),
    [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [draftDatePreset, setDraftDatePreset] = useState("all");
  const [draftStartDate, setDraftStartDate] = useState("");
  const [draftEndDate, setDraftEndDate] = useState("");
  const [dateFilterError, setDateFilterError] = useState<string | null>(null);
  const request = useRef(0);

  const load = useCallback(
    async (params: URLSearchParams) => {
      if (!params.get("currency")) params.set("currency", activeCurrency);
      const id = ++request.current;
      setLoading(true);
      setError(null);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      try {
        const response = await fetch(
          `/api/v1/host/earnings/transactions?status=${kind}&${params.toString()}`,
        );
        const payload = await response.json();
        if (!response.ok)
          throw new Error(
            payload?.error?.message || t("host_tx_err_load", "Unable to load transactions."),
          );
        if (id === request.current) setData(payload.data || payload);
      } catch (cause) {
        if (id === request.current)
          setError(
            cause instanceof Error
              ? cause.message
              : t("host_tx_err_load", "Unable to load transactions."),
          );
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [activeCurrency, kind, pathname, router, t],
  );

  const update = useCallback(
    (values: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(values).forEach(([key, value]) =>
        value ? params.set(key, value) : params.delete(key),
      );
      if (!params.get("currency")) params.set("currency", activeCurrency);
      if (!Object.hasOwn(values, "page")) params.delete("page");
      void load(params);
    },
    [activeCurrency, load, searchParams],
  );

  // Real-time synchronization: when the user changes main currency in the global "Languages & currency" modal
  useEffect(() => {
    if (globalDisplayCurrency && prevGlobalCurrency.current !== globalDisplayCurrency) {
      prevGlobalCurrency.current = globalDisplayCurrency;
      update({ currency: globalDisplayCurrency });
    }
  }, [globalDisplayCurrency, update]);

  const setCustomDate = (key: "startDate" | "endDate", value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("datePreset", "custom");
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    if (params.get("startDate") && params.get("endDate")) {
      void load(params);
    } else {
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };

  const debounceTarget = useRef({ searchParams, update });
  useEffect(() => {
    debounceTarget.current = { searchParams, update };
  }, [searchParams, update]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const target = debounceTarget.current;
      if (search !== (target.searchParams.get("search") || ""))
        target.update({ search: search || null });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const isUpcoming = kind === "upcoming";
  const isAllTransactions = kind === "all";
  const title = isAllTransactions
    ? t("host_tx_title_all", "Transactions")
    : isUpcoming
      ? t("host_today_tab_upcoming", "Upcoming")
      : t("host_tx_status_paid", "Paid");
  const totalCurrency = data.totalsByCurrency[0]?.currency || activeCurrency;
  const total = money(data.totalsByCurrency[0]?.amount || 0, totalCurrency);
  const statusTotals = data.statusTotalsByCurrency.find(
    (item) => item.currency === totalCurrency,
  );
  const datePreset = searchParams.get("datePreset") || "all";

  const exportParams = new URLSearchParams(searchParams.toString());
  exportParams.set("currency", activeCurrency);

  const openDateFilter = () => {
    setDraftDatePreset(datePreset);
    setDraftStartDate(searchParams.get("startDate") || "");
    setDraftEndDate(searchParams.get("endDate") || "");
    setDateFilterError(null);
    setDateFilterOpen(true);
  };

  const applyDateFilter = () => {
    if (draftDatePreset === "custom" && (!draftStartDate || !draftEndDate)) {
      setDateFilterError(t("host_tx_err_both_dates", "Choose both dates for a custom range."));
      return;
    }
    if (draftDatePreset === "custom" && draftStartDate > draftEndDate) {
      setDateFilterError(t("host_tx_err_date_order", "The start date must be before the end date."));
      return;
    }
    setDateFilterOpen(false);
    update({
      datePreset: draftDatePreset === "all" ? null : draftDatePreset,
      startDate: draftDatePreset === "custom" ? draftStartDate : null,
      endDate: draftDatePreset === "custom" ? draftEndDate : null,
    });
  };

  const hasActiveFilters =
    searchParams.get("datePreset") ||
    searchParams.get("propertyId") ||
    searchParams.get("earningsType") ||
    searchParams.get("payoutStatus") ||
    searchParams.get("sort") ||
    search;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Header */}
      <header className="rounded-3xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-800 px-5 py-6 text-white shadow-sm sm:px-7 sm:py-8">
        <Link
          href="/host/earnings"
          className="inline-flex items-center gap-1 text-sm font-medium text-white transition hover:text-[#FCDF9C]"
        >
          <ReportingNavigationArrow direction="left" />
          <span>{withoutNavigationArrow(t("host_tx_back_to_earnings", "Back to earnings"))}</span>
        </Link>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#FCDF9C]">
              {t("host_tx_payout_activity", "Payout activity")}
            </p>
            <h1 className="mt-2 text-white text-3xl font-medium tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="mt-2 text-sm text-white">
              {isAllTransactions
                ? t("host_tx_subtitle_all", "View and manage your hosting financial transaction history.")
                : isUpcoming
                ? t("host_tx_subtitle_upcoming", "Scheduled, ready and processing payouts")
                : t("host_tx_subtitle_paid", "Verified payout executions")}
            </p>
          </div>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-zinc-100">
            {t("host_tx_settlement_currency", { currency: activeCurrency }, "{currency} settlement currency")}
          </span>
        </div>
      </header>

      {/* Filters */}
      <div className="space-y-4 rounded-xl border border-[#E5E5E5] bg-white p-5 shadow-[0_2px_4px_rgba(0,0,0,0.25)]">
        {/* Search */}
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#727272]">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("host_tx_search_placeholder", "Search reservation, property or guest…")}
            className="w-full rounded-full border border-[#D7D7D7] bg-[#F9F9F9] py-2.5 pl-10 pr-10 text-sm text-[#1F1F1F] transition placeholder:text-[#A0A0A0] focus:border-[#1F1F1F] focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#727272] hover:text-[#1F1F1F]"
            >
              {t("host_calendar_clear", "Clear")}
            </button>
          )}
        </div>

        {/* Filter chips — scrollable row */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile: date filter button */}
          <button
            type="button"
            onClick={openDateFilter}
            className="inline-flex items-center gap-2 shrink-0 rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-3 py-1.5 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] sm:hidden"
          >
            <span>
              {datePresetLabel(datePreset)}
            </span>
            <svg
              className="h-3.5 w-3.5 text-[#727272]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {/* Desktop: date select */}
          <div className="group relative hidden shrink-0 sm:inline-flex items-center">
            <select
              aria-label={t("host_tx_aria_date_filter", "Date filter")}
              value={datePreset}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "custom") {
                  const params = new URLSearchParams(searchParams.toString());
                  params.set("datePreset", "custom");
                  params.delete("page");
                  router.replace(`${pathname}?${params.toString()}`, {
                    scroll: false,
                  });
                } else {
                  update({ datePreset: v === "all" ? null : v, startDate: null, endDate: null });
                }
              }}
              className="appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-1.5 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="all">{t("host_tx_date_all", "All dates")}</option>
              {isUpcoming && (
                <>
                  <option value="next_30_days">{t("host_tx_date_next_30", "Next 30 days")}</option>
                  <option value="next_60_days">{t("host_tx_date_next_60", "Next 60 days")}</option>
                  <option value="next_90_days">{t("host_tx_date_next_90", "Next 90 days")}</option>
                </>
              )}
              <option value="this_month">{t("host_report_period_this_month", "This month")}</option>
              <option value="last_month">{t("host_report_period_last_month", "Last month")}</option>
              <option value="last_30_days">{t("host_dash_kpi_last_30_days", "Last 30 days")}</option>
              <option value="this_year">{t("host_tx_date_this_year", "This year")}</option>
              <option value="custom">{t("host_report_period_custom", "Custom range")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Listing filter */}
          <div className="group relative shrink-0 inline-flex items-center">
            <select
              aria-label={t("host_tx_aria_listing_filter", "Listing filter")}
              value={searchParams.get("propertyId") || ""}
              onChange={(e) => update({ propertyId: e.target.value || null })}
              className="max-w-[260px] sm:max-w-[320px] truncate appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-1.5 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="">{t("host_calendar_all_listings", "All listings")}</option>
              {data.listings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Payout status filter */}
          <div className="group relative shrink-0 inline-flex items-center">
            <select
              aria-label={t("host_report_label_payout_status", "Payout Status")}
              value={searchParams.get("payoutStatus") || ""}
              onChange={(e) => update({ payoutStatus: e.target.value || null })}
              className="appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-1.5 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="">{t("host_tx_all_statuses", "All statuses")}</option>
              {isUpcoming ? (
                <>
                  <option value="SCHEDULED">{t("host_tx_status_scheduled", "Scheduled")}</option>
                  <option value="ELIGIBLE_SETTLEMENT">{t("host_tx_status_ready_settlement", "Ready for settlement")}</option>
                  <option value="PROCESSING">{t("host_tx_status_processing", "Processing")}</option>
                </>
              ) : (
                <option value="PAID">{t("host_tx_status_paid", "Paid")}</option>
              )}
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Sort filter */}
          <div className="group relative shrink-0 inline-flex items-center">
            <select
              aria-label={t("host_tx_aria_sort", "Sort")}
              value={searchParams.get("sort") || "date_desc"}
              onChange={(e) =>
                update({ sort: e.target.value === "date_desc" ? null : e.target.value })
              }
              className="appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-1.5 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="date_desc">{t("host_tx_sort_recent", "Most recent")}</option>
              <option value="date_asc">{t("host_tx_sort_oldest", "Oldest first")}</option>
              <option value="amount_desc">{t("host_tx_sort_highest", "Highest amount")}</option>
              <option value="amount_asc">{t("host_tx_sort_lowest", "Lowest amount")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Transactions per page */}
          <div className="group relative shrink-0 inline-flex items-center">
            <select
              aria-label={t("host_tx_aria_per_page", "Transactions per page")}
              value={searchParams.get("limit") || String(data.pagination.limit)}
              onChange={(e) => update({ limit: e.target.value === "20" ? null : e.target.value })}
              className="appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-1.5 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="10">{t("host_tx_per_page", { count: 10 }, "{count} per page")}</option>
              <option value="20">{t("host_tx_per_page", { count: 20 }, "{count} per page")}</option>
              <option value="25">{t("host_tx_per_page", { count: 25 }, "{count} per page")}</option>
              <option value="50">{t("host_tx_per_page", { count: 50 }, "{count} per page")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                update({
                  datePreset: null,
                  propertyId: null,
                  currency: activeCurrency,
                  earningsType: null,
                  payoutStatus: null,
                  sort: null,
                  search: null,
                  startDate: null,
                  endDate: null,
                });
              }}
              className="ml-auto shrink-0 rounded-full px-3 py-1.5 text-sm font-medium hover:text-[#1f1f1f] underline text-[#727272] underline-offset-3"
            >
              {t("home_clear_all", "Clear all")}
            </button>
          )}
        </div>

        {/* Custom date pickers (desktop) */}
        {datePreset === "custom" && (
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#EDEDED]">
            <label className="text-xs font-medium text-[#727272]">
              {t("host_tx_from", "From")}
              <input
                type="date"
                value={searchParams.get("startDate") || ""}
                onChange={(e) => setCustomDate("startDate", e.target.value)}
                className="mt-1 block w-full rounded-2xl border border-[#D7D7D7] px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-[#727272]">
              {t("host_tx_to", "To")}
              <input
                type="date"
                value={searchParams.get("endDate") || ""}
                onChange={(e) => setCustomDate("endDate", e.target.value)}
                className="mt-1 block w-full rounded-2xl border border-[#D7D7D7] px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
              />
            </label>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() =>
              void load(new URLSearchParams(searchParams.toString()))
            }
            className="font-medium underline hover:text-rose-950"
          >
            {t("host_dash_retry", "Retry")}
          </button>
        </div>
      )}

      {/* Summary */}
      <section
        aria-busy={loading}
        className={`flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-5 shadow-sm sm:flex-row sm:items-center sm:p-6 transition-opacity ${loading ? "opacity-50" : ""}`}
      >
        <div>
          <p className="text-sm font-medium text-[#727272]">
            {isAllTransactions
              ? t("host_tx_total_recorded_earnings", "Total recorded host earnings")
              : isUpcoming
                ? t("host_tx_total_upcoming_payouts", "Total upcoming payouts")
                : t("host_tx_total_paid_payouts", "Total paid payouts")}
          </p>
          <p className="mt-2 text-3xl font-medium tracking-tight text-[#1f1f1f] sm:text-4xl">
            {total}
          </p>
          <p className="mt-2 text-sm text-[#727272]">
            {data.pagination.total}{" "}
            {data.pagination.total === 1
              ? t("host_tx_singular", "transaction")
              : t("host_tx_plural", "transactions")}{" "}
            ·{" "}
            {t(
              "host_tx_based_on",
              {
                basis:
                  data.dateBasis === "EXECUTED_AT"
                    ? t("host_tx_basis_executed", "execution date")
                    : data.dateBasis === "SCHEDULED_PAYOUT_DATE"
                      ? t("host_tx_basis_scheduled", "scheduled payout date")
                      : t("host_tx_basis_mixed", "executed date when paid; scheduled payout date otherwise"),
              },
              "based on {basis}",
            )}{" "}
            · {totalCurrency}
          </p>
        </div>

        {/* Export */}
        <a
          href={`/api/v1/host/earnings/export?status=${kind}&${exportParams.toString()}`}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white"
        >
          <span aria-hidden="true">↓</span> {t("host_tx_export_csv", "Export filtered CSV")}
        </a>
      </section>

      {isAllTransactions && (
        <section
          className="grid gap-3 sm:grid-cols-2"
          aria-label={t("host_tx_aria_status_totals", "Transaction status totals")}
        >
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
            <p className="text-sm font-medium text-emerald-800">
              {t("host_report_completed_payouts", "Completed payouts")}
            </p>
            <p className="mt-1 text-2xl font-medium tabular-nums text-emerald-950">
              {money(statusTotals?.paidAmount || 0, totalCurrency)}
            </p>
            <p className="mt-7 text-xs text-emerald-800">
              {t("host_tx_completed_transfers_note", "Executed host payout transfers only")}
            </p>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
            <p className="text-sm font-medium text-sky-800">
              {t("host_tx_pending_payouts", "Pending payouts")}
            </p>
            <p className="mt-1 text-2xl font-medium tabular-nums text-sky-950">
              {money(statusTotals?.pendingAmount || 0, totalCurrency)}
            </p>
            <p className="mt-7 text-xs text-sky-800">
              {t("host_tx_pending_transfers_note", "Scheduled, ready, or processing host earnings")}
            </p>
          </div>
        </section>
      )}

      {/* Transaction list */}
      <div
        aria-busy={loading}
        className={`overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm transition-opacity ${loading ? "opacity-50" : ""}`}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50 px-5 py-3.5">
          <div>
            <h2 className="text-xl font-medium text-[#1f1f1f]">
              {isAllTransactions
                ? t("host_tx_fin_details_heading", "Financial transaction details")
                : t("host_tx_payout_details_heading", "Payout details")}
            </h2>
            <p className="mt-0.5 text-sm text-[#727272]">
              {t("host_tx_amounts_shown_in", { currency: totalCurrency }, "Amounts shown in {currency}")}
            </p>
          </div>
          <span className="text-base font-medium text-[#1f1f1f]">
            {t("host_tx_total_count", { count: data.pagination.total }, "{count} Total")}
          </span>
        </div>
        {data.transactions.length ? (
          data.transactions.map((item) => {
            const returnTo = encodeURIComponent(
              pathname + (searchParams.toString() ? "?" + searchParams.toString() : ""),
            );
            return (
              <Link
                key={item.bookingId}
                href={`/host/earnings/transactions/${item.bookingId}?returnTo=${returnTo}`}
                className="flex w-full items-center gap-3 border-b border-zinc-100 px-4 py-4 text-left last:border-b-0 transition hover:bg-amber-50/40 sm:px-5"
              >
                {/* Listing photo */}
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100 text-sm ring-1 ring-zinc-200">
                  {item.listingPhoto ? (
                    <Image
                      src={item.listingPhoto}
                      alt=""
                      width={48}
                      height={48}
                      unoptimized
                      className="size-full object-cover transition group-hover:scale-105"
                    />
                  ) : (
                    <svg className="h-5 w-5 text-[#727272]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                      <polyline points="9 22 9 12 15 12 15 22" />
                    </svg>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#1F1F1F]">
                    {item.listingTitle}
                  </p>
                  <p className="mt-1 truncate text-xs text-zinc-500">
                    {item.guestName} ·{" "}
                    {dt(item.startDate)} – {dt(item.endDate)}
                  </p>
                  <p className="mt-1 text-xs text-[#727272]">
                    {t(
                      "host_tx_host_payout_ref",
                      {
                        id: item.bookingId.slice(0, 12),
                        date: dt(
                          item.status === "PAID"
                            ? item.executionDetails?.executedAt || item.scheduledPayoutDate
                            : item.scheduledPayoutDate,
                        ),
                      },
                      "Host payout · {id} · {date}",
                    )}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="text-sm font-medium tabular-nums text-[#1f1f1f]">
                    {money(item.netPayout, item.currency)}
                  </p>
                  <span
                    className={`mt-0.5 inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium tracking-wide ${statusStyle(item.status)}`}
                  >
                    {statusLabel(item.status)}
                  </span>
                </div>
                <svg className="h-4 w-4 shrink-0 text-[#727272] transition group-hover:translate-x-0.5 group-hover:text-[#1F1F1F]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </Link>
            );
          })
        ) : (
          <div className="px-5 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F3F4F5] text-[#727272]">
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
            </div>
            <p className="mt-3 font-medium text-[#1F1F1F]">
              {t("host_tx_empty_title", "No transactions found")}
            </p>
            <p className="mt-1 text-xs text-[#727272]">
              {t("host_tx_empty_desc", "Try adjusting your filters or date range.")}
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={data.pagination.page <= 1 || loading}
            onClick={() => update({ page: String(data.pagination.page - 1) })}
            className="rounded-full border border-[#D7D7D7] bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("host_tx_prev_btn", "Previous")}
          </button>
          <span className="text-xs font-medium text-[#727272]">
            {t(
              "host_tx_page_of",
              { page: data.pagination.page, totalPages: data.pagination.totalPages },
              "Page {page} of {totalPages}",
            )}
          </span>
          <button
            type="button"
            disabled={data.pagination.page >= data.pagination.totalPages || loading}
            onClick={() => update({ page: String(data.pagination.page + 1) })}
            className="rounded-full border border-[#D7D7D7] bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t("host_tx_next_btn", "Next")}
          </button>
        </div>
      )}

      {/* Mobile date filter sheet */}
      {dateFilterOpen && (
        <MobileDateFilterSheet
          kind={kind}
          preset={draftDatePreset}
          startDate={draftStartDate}
          endDate={draftEndDate}
          error={dateFilterError}
          onClose={() => setDateFilterOpen(false)}
          onPresetChange={(v) => {
            setDraftDatePreset(v);
            setDateFilterError(null);
          }}
          onStartDateChange={setDraftStartDate}
          onEndDateChange={setDraftEndDate}
          onApply={applyDateFilter}
        />
      )}
    </div>
  );
}

/* ─── Mobile Date Filter Bottom Sheet ────────────────────────────────────── */
function MobileDateFilterSheet({
  kind,
  preset,
  startDate,
  endDate,
  error,
  onClose,
  onPresetChange,
  onStartDateChange,
  onEndDateChange,
  onApply,
}: {
  kind: HostEarningsTransactionKind;
  preset: string;
  startDate: string;
  endDate: string;
  error: string | null;
  onClose: () => void;
  onPresetChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onApply: () => void;
}) {
  const { t } = useLanguage();
  const options: ReadonlyArray<readonly [string, TranslationKey, string]> =
    kind === "all"
      ? [
          ["all", "host_tx_date_all", "All dates"],
          ["next_30_days", "host_tx_date_next_30", "Next 30 days"],
          ["next_60_days", "host_tx_date_next_60", "Next 60 days"],
          ["next_90_days", "host_tx_date_next_90", "Next 90 days"],
          ["this_month", "host_report_period_this_month", "This month"],
          ["last_month", "host_report_period_last_month", "Last month"],
          ["last_30_days", "host_dash_kpi_last_30_days", "Last 30 days"],
          ["this_year", "host_tx_date_this_year", "This year"],
          ["custom", "host_tx_date_custom_dates", "Custom dates"],
        ]
      : kind === "upcoming"
      ? [
          ["all", "host_tx_date_all", "All dates"],
          ["next_30_days", "host_tx_date_next_30", "Next 30 days"],
          ["next_60_days", "host_tx_date_next_60", "Next 60 days"],
          ["next_90_days", "host_tx_date_next_90", "Next 90 days"],
          ["this_month", "host_report_period_this_month", "This month"],
          ["custom", "host_tx_date_custom_dates", "Custom dates"],
        ]
      : [
          ["all", "host_tx_date_all", "All dates"],
          ["this_month", "host_report_period_this_month", "This month"],
          ["last_month", "host_report_period_last_month", "Last month"],
          ["last_30_days", "host_dash_kpi_last_30_days", "Last 30 days"],
          ["this_year", "host_tx_date_this_year", "This year"],
          ["custom", "host_tx_date_custom_dates", "Custom dates"],
        ];

  return (
    <ModalOverlay
      role="dialog"
      aria-modal="true"
      aria-labelledby="date-filter-title"
      className="fixed inset-0 z-50 flex items-end bg-black/45 sm:hidden"
    >
      <div className="w-full max-h-[90vh] overflow-y-auto rounded-t-3xl border-t border-[#E5E5E5] bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl">
        <div className="flex items-center justify-between">
          <h2
            id="date-filter-title"
            className="text-lg font-medium text-[#1F1F1F]"
          >
            {t("host_tx_aria_date_filter", "Date filter")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("host_tx_close_date_filter_aria", "Close date filter")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#727272] transition hover:bg-[#F3F4F5] hover:text-[#1F1F1F]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="mt-4 space-y-1">
          {options.map(([value, key, fallback]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center justify-between rounded-2xl px-3.5 py-3 transition hover:bg-[#F9F9F9]"
            >
              <span className="text-sm font-medium text-[#1F1F1F]">{t(key, fallback)}</span>
              <input
                type="radio"
                name="mobile-date-filter"
                checked={preset === value}
                onChange={() => onPresetChange(value)}
                className="size-4 accent-[#1F1F1F]"
              />
            </label>
          ))}
        </div>
        {preset === "custom" && (
          <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-[#EDEDED]">
            <label className="text-xs font-medium text-[#727272]">
              {t("host_tx_from", "From")}
              <input
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="mt-1 block w-full rounded-2xl border border-[#D7D7D7] px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-[#727272]">
              {t("host_tx_to", "To")}
              <input
                type="date"
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="mt-1 block w-full rounded-2xl border border-[#D7D7D7] px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
              />
            </label>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-4 text-xs font-medium text-rose-600">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onApply}
          className="mt-6 w-full rounded-full bg-[#1F1F1F] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F]"
        >
          {t("host_calendar_apply", "Apply")}
        </button>
      </div>
    </ModalOverlay>
  );
}
