"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingBreadcrumbs, ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import type { HostMonthlyEarningsReportData } from "@/services/host-reporting.service";

interface HostMonthlyReportClientProps {
  initialData: HostMonthlyEarningsReportData;
}

const statusStyle = (value: string) =>
  value === "PAID"
    ? "bg-emerald-50 text-emerald-700"
    : value === "PROCESSING"
      ? "bg-violet-50 text-violet-700"
      : "bg-sky-50 text-sky-700";

export function HostMonthlyReportClient({ initialData }: HostMonthlyReportClientProps) {
  const { t, language } = useLanguage();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [data] = useState<HostMonthlyEarningsReportData>(initialData);
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState<string | null>(null);
  const [downloadingType, setDownloadingType] = useState<"csv" | "pdf" | null>(null);

  const fmtMoney = (amount: number, curr: string) =>
    new Intl.NumberFormat(language, {
      style: "currency",
      currency: curr || "SAR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100);

  const fmtDate = (dateStr?: string | null) =>
    dateStr
      ? new Intl.DateTimeFormat(language, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
          new Date(dateStr),
        )
      : "—";

  const statusText = (value: string) => {
    switch (value) {
      case "SCHEDULED":
        return t("host_tx_status_scheduled", "Scheduled");
      case "ELIGIBLE_SETTLEMENT":
        return t("host_tx_status_ready_settlement", "Ready for settlement");
      case "PROCESSING":
        return t("host_tx_status_processing", "Processing");
      case "PAID":
        return t("host_tx_status_paid", "Paid");
      default:
        return value.replaceAll("_", " ");
    }
  };

  const localizedMonthLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(language, { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(Date.UTC(data.year, data.month - 1, 1)),
      );
    } catch {
      return data.monthLabel;
    }
  }, [data.year, data.month, data.monthLabel, language]);

  const query = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams]);

  const currency = data.selectedCurrency || "SAR";
  const summary = data.summary;

  const handlePropertyFilter = (listingId: string | null) => {
    setSelectedPropertyFilter((prev) => (prev === listingId ? null : listingId));
  };

  const handleDownload = async (format: "csv" | "pdf") => {
    setDownloadingType(format);
    try {
      const exportParams = new URLSearchParams();
      exportParams.set("period", "custom");
      exportParams.set("startDate", data.dateRange.start.slice(0, 10));
      exportParams.set("endDate", data.dateRange.end.slice(0, 10));
      if (data.selectedListingId) exportParams.set("propertyId", data.selectedListingId);
      if (currency) exportParams.set("currency", currency);
      exportParams.set("format", format);

      const res = await fetch(`/api/v1/host/earnings/reports/export?${exportParams.toString()}`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const contentDisposition = res.headers.get("Content-Disposition");
      let filename = `homyz-earnings-${data.year}-${String(data.month).padStart(2, "0")}.${format}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) filename = match[1];
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      alert(t("host_report_err_download_short", "Failed to download report."));
    } finally {
      setDownloadingType(null);
    }
  };

  const filteredTransactions = useMemo(() => {
    if (!selectedPropertyFilter) return data.transactions;
    return data.transactions.filter((tx) => tx.listingId === selectedPropertyFilter);
  }, [data.transactions, selectedPropertyFilter]);

  const returnToReportsHref = `/host/earnings/reports${query.toString() ? `?${query.toString()}` : ""}`;

  return (
    <div className="space-y-6">
      <HostReportingNav
        activeSection="reports"
        listingId={data.selectedListingId}
        currency={currency}
      />
      <ReportingBreadcrumbs
        items={[
          { label: t("host_nav_earnings", "Earnings"), href: "/host/earnings" },
          { label: t("host_report_page_title", "Reports"), href: returnToReportsHref },
          { label: localizedMonthLabel },
        ]}
      />

      {/* Header */}
      <header className="rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-6 py-6">
        <Link
          href={returnToReportsHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-[#1F1F1F]"
        >
          <ReportingNavigationArrow direction="left" />
          <span>{withoutNavigationArrow(t("host_report_back_all", "Back to all reports"))}</span>
        </Link>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              {t("host_report_monthly_eyebrow", "Monthly Earnings Report")}
            </p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F] sm:text-3xl">
              {localizedMonthLabel}
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              {fmtDate(data.dateRange.start)} – {fmtDate(data.dateRange.end)} · {currency}
              {data.selectedListingId && ` · ${t("host_report_filtered_by_listing", "Filtered by listing")}`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={() => handleDownload("csv")}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-50 cursor-pointer"
            >
              {downloadingType === "csv"
                ? t("host_report_exporting", "Exporting…")
                : t("host_report_download_csv", "Download CSV")}
            </button>
            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={() => handleDownload("pdf")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              {downloadingType === "pdf"
                ? t("host_report_exporting", "Exporting…")
                : t("host_report_download_pdf", "Download PDF")}
            </button>
          </div>
        </div>
      </header>

      {/* Financial Summary */}
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7">
        <h2 className="text-base font-medium text-[#1F1F1F]">
          {t("host_report_financial_summary", "Financial Summary")}
        </h2>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-4">
            <p className="text-xs text-zinc-500">{t("host_report_field_gross", "Gross earnings")}</p>
            <p className="mt-1 text-xl font-medium text-zinc-900">
              {fmtMoney(summary.grossEarnings, currency)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {t("host_report_before_deductions", "Before deductions")}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-4">
            <p className="text-xs text-zinc-500">{t("host_dash_fee_service", "Host service fee")}</p>
            <p className="mt-1 text-xl font-medium text-rose-700">
              −{fmtMoney(summary.platformFee, currency)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {t("host_report_platform_commission", "Platform commission")}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-100 bg-zinc-50/70 p-4">
            <p className="text-xs text-zinc-500">{t("host_report_adjustments", "Adjustments")}</p>
            <p className="mt-1 text-xl font-medium text-zinc-700">
              {summary.adjustments < 0 ? "−" : ""}
              {fmtMoney(Math.abs(summary.adjustments), currency)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {t("host_report_adjustments_desc", "Refunds, credits, disputes")}
            </p>
          </div>

          <div className="rounded-2xl border border-[#FCDF9C] bg-[#FEF9EE] p-4 text-[#1F1F1F]">
            <p className="text-xs text-[#727272]">{t("host_report_field_net", "Net earnings")}</p>
            <p className="mt-1 text-xl font-medium text-[#1F1F1F]">
              {fmtMoney(summary.netEarnings, currency)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#727272]">
              {t("host_report_recognized_payout", "Recognized host payout")}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-8 border-t border-zinc-200 pt-6">
          <div>
            <p className="text-xs text-zinc-500">
              {t("host_report_paid_disbursements", "Paid disbursements")}
            </p>
            <p className="mt-1 text-base font-medium text-emerald-700">
              {fmtMoney(summary.paidPayouts, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">
              {t("host_dash_kpi_upcoming_payouts", "Upcoming payouts")}
            </p>
            <p className="mt-1 text-base font-medium text-zinc-900">
              {fmtMoney(summary.upcomingPayouts, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">
              {t("host_earnings_taxes_collected_host", "Host-collected taxes (for remittance)")}
            </p>
            <p className="mt-1 text-base font-medium text-emerald-700">
              +{fmtMoney(summary.taxesWithheld, currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Breakdowns Grid */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Earnings by Property */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-zinc-950">
              {t("host_report_earnings_by_property", "Earnings by property")}
            </h2>
            {selectedPropertyFilter && (
              <button
                type="button"
                onClick={() => setSelectedPropertyFilter(null)}
                className="text-xs font-medium text-zinc-600 underline hover:text-zinc-950"
              >
                {t("host_report_clear_filter", "Clear filter")}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            {t("host_report_click_prop_filter", "Click a property to filter matching transactions below")}
          </p>

          <div className="mt-4 divide-y divide-zinc-100">
            {data.propertyBreakdown.length > 0 ? (
              data.propertyBreakdown.map((p) => {
                const isSelected = selectedPropertyFilter === p.listingId;
                return (
                  <button
                    key={p.listingId}
                    type="button"
                    onClick={() => handlePropertyFilter(p.listingId)}
                    className={`flex w-full items-center justify-between py-3 text-left transition-colors ${
                      isSelected ? "rounded-xl bg-zinc-100 px-3" : "hover:bg-zinc-50"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-zinc-900">{p.listingTitle}</p>
                      <p className="text-xs text-zinc-500">
                        {p.transactionsCount}{" "}
                        {p.transactionsCount === 1
                          ? t("host_earnings_perf_booking_singular", "booking")
                          : t("host_earnings_perf_booking_plural", "bookings")}{" "}
                        · {t("host_report_gross_colon", "Gross:")} {fmtMoney(p.grossEarnings, currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-zinc-950">
                        {fmtMoney(p.netEarnings, currency)}
                      </p>
                      <span className="text-[11px] text-zinc-400">
                        {isSelected
                          ? t("host_report_filtered_check", "Filtered ✓")
                          : withoutNavigationArrow(t("host_report_filter_arrow", "Filter"))}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="py-4 text-xs text-zinc-400">
                {t("host_report_no_prop_earnings", "No property earnings recorded.")}
              </p>
            )}
          </div>
        </section>

        {/* Earnings by Type & Payout Methods */}
        <section className="space-y-6">
          {/* Earnings by Type */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-medium text-zinc-950">
              {t("host_report_earnings_by_category", "Earnings by category")}
            </h2>
            <div className="mt-4 divide-y divide-zinc-100 text-sm">
              <div className="flex justify-between py-2.5">
                <span className="text-zinc-600">
                  {t("host_tx_nightly_accommodation", "Nightly accommodation")}
                </span>
                <span className="font-medium text-zinc-900">
                  {fmtMoney(data.earningsTypeBreakdown.accommodation, currency)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-zinc-600">{t("host_dash_fee_cleaning", "Cleaning fees")}</span>
                <span className="font-medium text-zinc-900">
                  {fmtMoney(data.earningsTypeBreakdown.cleaningFee, currency)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-zinc-600">
                  {t("host_report_additional_guest_fees", "Additional guest fees")}
                </span>
                <span className="font-medium text-zinc-900">
                  {fmtMoney(data.earningsTypeBreakdown.extraGuestFee, currency)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="text-zinc-600">{t("host_dash_fee_pet", "Pet fees")}</span>
                <span className="font-medium text-zinc-900">
                  {fmtMoney(data.earningsTypeBreakdown.petFee, currency)}
                </span>
              </div>
              {data.earningsTypeBreakdown.adjustments !== 0 && (
                <div className="flex justify-between py-2.5">
                  <span className="text-zinc-600">
                    {t("host_report_field_adjustments", "Recorded adjustments")}
                  </span>
                  <span className="font-medium text-zinc-900">
                    {fmtMoney(data.earningsTypeBreakdown.adjustments, currency)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Payout Methods Used */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-medium text-zinc-950">
              {t("host_report_payout_destination", "Payout destination")}
            </h2>
            <div className="mt-3 divide-y divide-zinc-100">
              {data.payoutMethodBreakdown.length > 0 ? (
                data.payoutMethodBreakdown.map((m, idx) => (
                  <div key={idx} className="flex justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-zinc-900">{m.bankName}</p>
                      <p className="font-mono text-xs text-zinc-500">{m.ibanMasked}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-zinc-900">{fmtMoney(m.amount, currency)}</p>
                      <p className="text-xs text-zinc-400">
                        {t("host_report_payouts_count", { count: m.count }, "{count} payouts")}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-2 text-xs text-zinc-500">
                  {t(
                    "host_report_payout_dest_empty",
                    "Disbursements are routed to verified bank payout methods upon completed stay.",
                  )}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Reservation Transactions List */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-medium text-zinc-950">
              {t("host_report_res_transactions", "Reservation transactions")}
            </h2>
            <p className="text-xs text-zinc-500">
              {filteredTransactions.length === 1
                ? t(
                    "host_report_tx_scope_singular",
                    { count: 1 },
                    "1 transaction in this reporting scope",
                  )
                : t(
                    "host_report_tx_scope_plural",
                    { count: filteredTransactions.length },
                    "{count} transactions in this reporting scope",
                  )}
              {selectedPropertyFilter &&
                ` ${t("host_report_filtered_by_prop_paren", "(filtered by property)")}`}
            </p>
          </div>
          {selectedPropertyFilter && (
            <button
              type="button"
              onClick={() => setSelectedPropertyFilter(null)}
              className="text-xs font-medium text-zinc-600 underline hover:text-zinc-950"
            >
              {t("host_report_show_all_props", "Show all properties")}
            </button>
          )}
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs font-medium uppercase text-zinc-500">
              <tr>
                <th className="pb-3">{t("host_report_th_ref_prop", "Reference / Property")}</th>
                <th className="pb-3">{t("host_report_th_guest_dates", "Guest & Dates")}</th>
                <th className="pb-3">{t("host_earnings_th_status", "Status")}</th>
                <th className="pb-3 text-right">{t("host_report_th_gross", "Gross")}</th>
                <th className="pb-3 text-right">{t("host_report_th_fee", "Fee")}</th>
                <th className="pb-3 text-right">{t("host_earnings_th_net", "Net Payout")}</th>
                <th className="pb-3 text-right">{t("host_report_th_action", "Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((tx) => {
                  const txDetailHref = `/host/earnings/transactions/${tx.bookingId}?returnTo=${encodeURIComponent(
                    pathname + (query.toString() ? `?${query.toString()}` : ""),
                  )}`;

                  return (
                    <tr key={tx.bookingId} className="group hover:bg-zinc-50/60">
                      <td className="py-3.5 pr-4">
                        <Link href={txDetailHref} className="font-medium text-zinc-900 hover:underline">
                          {tx.listingTitle}
                        </Link>
                        <p className="font-mono text-xs text-zinc-400">
                          {tx.bookingId.slice(0, 14)}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-zinc-800">{tx.guestName}</p>
                        <p className="text-xs text-zinc-500">
                          {fmtDate(tx.startDate)} – {fmtDate(tx.endDate)}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle(
                            tx.status,
                          )}`}
                        >
                          {statusText(tx.status)}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-right text-zinc-600">
                        {fmtMoney(tx.grossEarnings, tx.currency)}
                      </td>
                      <td className="py-3.5 pr-4 text-right text-zinc-600">
                        −{fmtMoney(tx.platformFee, tx.currency)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-medium text-zinc-950">
                        {fmtMoney(tx.netPayout, tx.currency)}
                      </td>
                      <td className="py-3.5 text-right">
                        <Link
                          href={txDetailHref}
                          className="text-xs font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-600"
                        >
                          <span>{withoutNavigationArrow(t("host_report_details_arrow", "Details"))}</span>
                          <ReportingNavigationArrow />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-zinc-500">
                    {t("host_report_no_tx_period", "No transactions recorded for this period.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Refunds and Adjustments (if any) */}
      {data.adjustmentsList.length > 0 && (
        <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
          <h2 className="text-xl font-medium text-zinc-950">
            {t("host_report_field_adjustments", "Recorded adjustments")}
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            {t(
              "host_report_recorded_adj_desc",
              "Deductions, dispute offsets or compensation credits applied this month",
            )}
          </p>

          <div className="mt-4 divide-y divide-zinc-100">
            {data.adjustmentsList.map((adj) => (
              <div key={adj.id} className="flex justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-zinc-900">{adj.type.replaceAll("_", " ")}</p>
                  <p className="text-xs text-zinc-500">{adj.reason} · {fmtDate(adj.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-zinc-900">
                    {fmtMoney(adj.amount, adj.currency)}
                  </p>
                  <span className="text-xs text-zinc-400">{statusText(adj.status)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
