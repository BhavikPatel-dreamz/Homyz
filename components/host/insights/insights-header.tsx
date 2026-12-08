"use client";

import React, { useRef, useState } from "react";
import type { DateRangePreset } from "@/lib/dashboard/reporting-filter";
import type { InsightsTab } from "@/services/host-insights.service";
import { PropertySelector, type PropertyListingOption } from "@/components/host/reporting/property-selector";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatReportingDate } from "@/lib/dashboard/formatters";

interface InsightsHeaderProps {
  activeTab: InsightsTab;
  listings: PropertyListingOption[];
  selectedListingId: string | null;
  onListingChange: (listingId: string | null) => void;
  selectedPeriod: DateRangePreset;
  onPeriodChange: (period: DateRangePreset) => void;
  startDate?: string;
  endDate?: string;
  onCustomDateChange: (startDate: string, endDate: string) => void;
  periodLabel: string;
}

const PERIOD_OPTIONS: Array<{ id: DateRangePreset; key: string; fallback: string }> = [
  { id: "this_month", key: "host_insights_period_this_month", fallback: "This month" },
  { id: "last_month", key: "host_insights_period_last_month", fallback: "Last month" },
  { id: "last_7_days", key: "host_insights_period_last_7_days", fallback: "Last 7 days" },
  { id: "last_30_days", key: "host_insights_period_last_30_days", fallback: "Last 30 days" },
  { id: "last_90_days", key: "host_insights_period_last_90_days", fallback: "Last 90 days" },
  { id: "last_3_months", key: "host_insights_period_last_3_months", fallback: "Last 3 months" },
  { id: "last_6_months", key: "host_insights_period_last_6_months", fallback: "Last 6 months" },
  { id: "last_12_months", key: "host_insights_period_last_12_months", fallback: "Last 12 months" },
  { id: "this_year", key: "host_insights_period_this_year", fallback: "This year" },
  { id: "custom", key: "host_insights_period_custom", fallback: "Custom range" },
];

export function InsightsHeader({
  activeTab,
  listings,
  selectedListingId,
  onListingChange,
  selectedPeriod,
  onPeriodChange,
  startDate,
  endDate,
  onCustomDateChange,
  periodLabel,
}: InsightsHeaderProps) {
  const { t } = useLanguage();
  const [isCustomRangeDialogOpen, setIsCustomRangeDialogOpen] = useState(false);
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [customRangeError, setCustomRangeError] = useState<string | null>(null);
  const customRangeFormRef = useRef<HTMLFormElement>(null);
  const isSuperhostTab = activeTab === "superhost";
  const selectedPeriodOpt = PERIOD_OPTIONS.find((opt) => opt.id === selectedPeriod);
  const selectedPeriodLabel = selectedPeriod === "custom" && startDate && endDate
    ? `${formatReportingDate(startDate)} – ${formatReportingDate(endDate)}`
    : selectedPeriodOpt
    ? t(selectedPeriodOpt.key, selectedPeriodOpt.fallback)
    : t("host_insights_select_period", "Select period");

  const openCustomRangeDialog = () => {
    setCustomStartDate(startDate || "");
    setCustomEndDate(endDate || "");
    setCustomRangeError(null);
    setIsCustomRangeDialogOpen(true);
  };

  const handlePeriodSelection = (period: DateRangePreset) => {
    if (period === "custom") {
      openCustomRangeDialog();
      return;
    }
    onPeriodChange(period);
  };

  const applyCustomRange = () => {
    // Date inputs are controlled, but read the submitted form as the final
    // source so a native date picker change and Apply in the same event turn
    // can never submit a stale React render.
    const values = new FormData(customRangeFormRef.current ?? undefined);
    const appliedStartDate = String(values.get("startDate") || customStartDate);
    const appliedEndDate = String(values.get("endDate") || customEndDate);

    if (!appliedStartDate || !appliedEndDate) {
      setCustomRangeError(t("host_reporting_err_both_dates", "Please select both start and end dates."));
      return;
    }
    if (appliedStartDate > appliedEndDate) {
      setCustomRangeError(t("host_reporting_err_date_order", "Start date cannot be after end date."));
      return;
    }

    onCustomDateChange(appliedStartDate, appliedEndDate);
    setIsCustomRangeDialogOpen(false);
  };

  return (
    <div className="flex flex-col gap-5 rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-5 sm:px-7 sm:py-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 max-w-lg xl:max-w-xl">
        <p className="text-xs font-medium text-[#727272]">{t("host_insights_eyebrow", "Host Analytics")}</p>
        <h1 className="mt-1 text-2xl min-[480px]:text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#1F1F1F]">
          {t("host_nav_insights", "Insights")}
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm font-normal text-[#727272] leading-relaxed">
          {t("host_insights_header_subtitle", { periodLabel }, "Track guest feedback, hosting performance, and key opportunities {periodLabel}.")}
        </p>
      </div>

      {/* Shared Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center shrink-0 w-full sm:w-auto">
        {/* Listing Selector (Not applicable to host-level Superhost) */}
        {!isSuperhostTab && (
          <PropertySelector
            listings={listings}
            selectedListingId={selectedListingId}
            onSelect={onListingChange}
            className="w-full sm:w-auto"
          />
        )}

        {/* Reporting Period Filter */}
        {!isSuperhostTab ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center w-full sm:w-auto">
            <div className="relative inline-block w-full sm:w-auto text-left">
              <div className="group flex h-11 sm:h-12 w-full sm:w-auto sm:min-w-[180px] lg:min-w-[195px] xl:min-w-[210px] shrink-0 items-center justify-between gap-2.5 sm:gap-3 rounded-full border border-[#D7D7D7] bg-white px-3 sm:px-3.5 text-left text-xs sm:text-sm font-medium transition-all hover:border-[#1F1F1F] focus-within:border-[#1F1F1F] focus-within:ring-2 focus-within:ring-[#1F1F1F]/5 cursor-pointer">
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                  {/* Calendar Icon Badge */}
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1F1F1F] text-white">
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                      <line x1="16" x2="16" y1="2" y2="6" />
                      <line x1="8" x2="8" y1="2" y2="6" />
                      <line x1="3" x2="21" y1="10" y2="10" />
                    </svg>
                  </div>

                  <div className="min-w-0 flex-1 truncate">
                    <p className="truncate text-sm font-normal text-[#1F1F1F]">
                      {selectedPeriodLabel}
                    </p>
                    <p className="truncate text-xs font-normal text-[#727272]">
                      {t("host_insights_reporting_period", "Reporting period")}
                    </p>
                  </div>
                </div>

                <svg
                  className="h-4 w-4 shrink-0 text-[#727272] transition-colors group-hover:text-[#1F1F1F]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>

                <select
                  value={selectedPeriod}
                  onChange={(e) => handlePeriodSelection(e.target.value as DateRangePreset)}
                  aria-label={t("host_insights_period_aria", "Insights reporting period")}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {t(opt.key, opt.fallback)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="inline-flex h-11 sm:h-12 items-center gap-2.5 rounded-full border border-[#EDEDED] bg-white px-4 py-2 text-xs font-medium text-[#727272] shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{t("host_insights_assessment_window", "12-Month Assessment Window")}</span>
          </div>
        )}
      </div>

      <ModalOverlay
        isOpen={isCustomRangeDialogOpen}
        onClose={() => setIsCustomRangeDialogOpen(false)}
        className="fixed inset-0 z-9999 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-insights-range-title"
          className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#727272]">{t("host_insights_reporting_period", "Reporting period")}</p>
              <h2 id="custom-insights-range-title" className="mt-1 text-xl font-medium tracking-[-0.02em] text-[#1F1F1F]">
                {t("host_reporting_custom_range_heading", "Custom Date Range")}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsCustomRangeDialogOpen(false)}
              aria-label={t("host_earnings_btn_cancel", "Cancel")}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#727272] transition-colors hover:bg-[#F3F4F5] hover:text-[#1F1F1F]"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="size-5">
                <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <form ref={customRangeFormRef} onSubmit={(event) => { event.preventDefault(); applyCustomRange(); }} className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#727272]">
              {t("host_insights_from_colon", "From:")}
              <input
                type="date"
                name="startDate"
                value={customStartDate}
                onChange={(event) => {
                  setCustomStartDate(event.target.value);
                  setCustomRangeError(null);
                }}
                aria-label={t("host_insights_custom_start_aria", "Custom start date")}
                className="mt-1.5 block h-11 w-full rounded-xl border border-[#D7D7D7] bg-white px-3 text-sm font-medium text-[#1F1F1F] shadow-2xs focus:border-[#1F1F1F] focus:outline-hidden"
              />
            </label>
            <label className="text-xs font-medium text-[#727272]">
              {t("host_insights_to_colon", "To:")}
              <input
                type="date"
                name="endDate"
                value={customEndDate}
                onChange={(event) => {
                  setCustomEndDate(event.target.value);
                  setCustomRangeError(null);
                }}
                aria-label={t("host_insights_custom_end_aria", "Custom end date")}
                className="mt-1.5 block h-11 w-full rounded-xl border border-[#D7D7D7] bg-white px-3 text-sm font-medium text-[#1F1F1F] shadow-2xs focus:border-[#1F1F1F] focus:outline-hidden"
              />
            </label>
          </div>

          {customRangeError && (
            <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {customRangeError}
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-zinc-200 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIsCustomRangeDialogOpen(false)}
              className="rounded-full border border-[#727272] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1F1F] transition-colors hover:border-[#1F1F1F] hover:bg-[#F3F4F5]"
            >
              {t("host_earnings_btn_cancel", "Cancel")}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#FCDF9C] px-6 py-2.5 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#1F1F1F] hover:text-white"
            >
              {t("host_reporting_apply_filter", "Apply Filter")}
            </button>
          </div>
          </form>
        </section>
      </ModalOverlay>
    </div>
  );
}
