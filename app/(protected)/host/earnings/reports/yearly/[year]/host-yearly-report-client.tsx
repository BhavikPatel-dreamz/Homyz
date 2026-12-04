"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingBreadcrumbs, ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import type { HostYearlyEarningsReportData } from "@/services/host-reporting.service";

interface HostYearlyReportClientProps {
  initialData: HostYearlyEarningsReportData;
}

export function HostYearlyReportClient({ initialData }: HostYearlyReportClientProps) {
  const { t, language } = useLanguage();
  const searchParams = useSearchParams();
  const [data] = useState<HostYearlyEarningsReportData>(initialData);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [downloadingType, setDownloadingType] = useState<"csv" | "pdf" | null>(null);

  const fmtMoney = (amount: number, curr: string) =>
    new Intl.NumberFormat(language, {
      style: "currency",
      currency: curr || "SAR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100);

  const localizeMonth = (month: number, fallback: string, short = false) => {
    try {
      return new Intl.DateTimeFormat(language, {
        month: short ? "short" : "long",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(data.year, month - 1, 1)));
    } catch {
      return short ? fallback.slice(0, 3) : fallback;
    }
  };

  const query = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams]);

  const currency = data.selectedCurrency || "SAR";
  const summary = data.summary;
  const maxMonthly = Math.max(1, ...data.monthlyBreakdown.map((m) => m.netEarnings));

  const handleDownload = async (format: "csv" | "pdf") => {
    setDownloadingType(format);
    try {
      const exportParams = new URLSearchParams();
      exportParams.set("period", "custom");
      exportParams.set("startDate", `${data.year}-01-01`);
      exportParams.set("endDate", `${data.year}-12-31`);
      if (data.selectedListingId) exportParams.set("propertyId", data.selectedListingId);
      if (currency) exportParams.set("currency", currency);
      exportParams.set("format", format);

      const res = await fetch(`/api/v1/host/earnings/reports/export?${exportParams.toString()}`);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const contentDisposition = res.headers.get("Content-Disposition");
      let filename = `homyz-annual-earnings-${data.year}.${format}`;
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
      alert(t("host_report_err_download_annual", "Failed to download annual report."));
    } finally {
      setDownloadingType(null);
    }
  };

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
          { label: `${data.year}` },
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
              {t("host_report_annual_eyebrow", "Annual Financial Statement")}
            </p>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F] sm:text-3xl">
              {t("host_report_yearly_title", { year: data.year }, "{year} Earnings Report")}
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              {t(
                "host_report_yearly_range",
                { year: data.year },
                "January 1, {year} – December 31, {year}",
              )}{" "}
              · {currency}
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

      {/* Annual Summary Card */}
      <section className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7">
        <h2 className="text-xs font-medium text-zinc-500">
          {t("host_report_annual_performance", "Annual Performance")}
        </h2>
        <div className="mt-2 flex flex-wrap items-baseline gap-3">
          <p className="text-3xl font-medium tracking-tight text-[#1F1F1F] sm:text-4xl">
            {fmtMoney(summary.netEarnings, currency)}
          </p>
          <span className="text-sm font-medium text-zinc-500">
            {t("host_report_total_net_earnings", "Total Net Earnings")}
          </span>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-zinc-200 pt-6 sm:grid-cols-5">
          <div>
            <p className="text-xs text-zinc-500">{t("host_report_field_gross", "Gross earnings")}</p>
            <p className="mt-1 text-lg font-medium text-zinc-900">
              {fmtMoney(summary.grossEarnings, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{t("host_earnings_taxes_collected_host", "Host-collected taxes")}</p>
            <p className="mt-1 text-lg font-medium text-emerald-700">
              +{fmtMoney(summary.taxesWithheld, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{t("host_dash_fee_service", "Host service fee")}</p>
            <p className="mt-1 text-lg font-medium text-rose-700">
              −{fmtMoney(summary.platformFee, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{t("host_report_completed_payouts", "Completed payouts")}</p>
            <p className="mt-1 text-lg font-medium text-emerald-700">
              {fmtMoney(summary.paidPayouts, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{t("host_dash_kpi_upcoming_payouts", "Upcoming payouts")}</p>
            <p className="mt-1 text-lg font-medium text-zinc-900">
              {fmtMoney(summary.upcomingPayouts, currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Monthly Bar Chart Comparison */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-baseline justify-between">
          <div>
            <h2 className="text-lg font-medium text-zinc-950">
              {t("host_report_monthly_comparison_title", "Monthly earnings comparison")}
            </h2>
            <p className="text-xs text-zinc-500">
              {t("host_report_monthly_comparison_desc", "Net earnings recognized across 12 calendar months")}
            </p>
          </div>
          <span className="text-xs font-medium text-zinc-400">{currency}</span>
        </div>

        {/* Visual Bar Graph */}
        <div className="mt-6 min-h-48 overflow-x-auto">
          <div className="flex h-48 min-w-[500px] items-end gap-2 border-b border-zinc-200 px-2 pb-6">
            {data.monthlyBreakdown.map((m, idx) => {
              const isSelected = selectedMonthIndex === idx;
              const heightPct = Math.max(m.netEarnings > 0 ? 5 : 2, (m.netEarnings / maxMonthly) * 100);

              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setSelectedMonthIndex(idx)}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end focus:outline-none"
                >
                  <span
                    className={`w-full rounded-t-sm transition-all ${
                      isSelected
                        ? "bg-[#1F1F1F]"
                        : m.netEarnings > 0
                          ? "bg-amber-400/80 group-hover:bg-[#1F1F1F]"
                          : "bg-zinc-200"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="absolute -bottom-5 text-[11px] font-medium text-zinc-500">
                    {localizeMonth(m.month, m.monthName, true)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedMonthIndex !== null && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-zinc-50 p-3 text-sm">
            <div>
              <span className="font-medium text-zinc-900">
                {localizeMonth(
                  data.monthlyBreakdown[selectedMonthIndex].month,
                  data.monthlyBreakdown[selectedMonthIndex].monthName,
                )}{" "}
                {data.year}:
              </span>{" "}
              {fmtMoney(data.monthlyBreakdown[selectedMonthIndex].netEarnings, currency)}
            </div>
            <Link
              href={`/host/earnings/reports/monthly/${data.year}/${data.monthlyBreakdown[selectedMonthIndex].month}${
                query.toString() ? `?${query.toString()}` : ""
              }`}
              className="font-medium text-zinc-950 underline underline-offset-2 hover:text-zinc-600"
            >
              <span>{withoutNavigationArrow(t("host_report_open_detailed", "Open detailed report"))}</span>
              <ReportingNavigationArrow />
            </Link>
          </div>
        )}
      </section>

      {/* Monthly Breakdown Table */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="text-xl font-medium text-zinc-950">
          {t("host_report_monthly_breakdown_title", "Monthly report breakdown")}
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          {t(
            "host_report_monthly_breakdown_desc",
            "Click any month to open its dedicated accounting snapshot and transaction details",
          )}
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs font-medium uppercase text-zinc-500">
              <tr>
                <th className="pb-3">{t("host_report_th_month", "Month")}</th>
                <th className="pb-3 text-right">{t("host_report_th_gross", "Gross")}</th>
                <th className="pb-3 text-right">{t("host_report_th_deductions", "Deductions")}</th>
                <th className="pb-3 text-right">{t("host_settings_reports_net_earnings", "Net Earnings")}</th>
                <th className="pb-3 text-right">{t("host_report_th_paid_out", "Paid Out")}</th>
                <th className="pb-3 text-center">{t("host_earnings_th_status", "Status")}</th>
                <th className="pb-3 text-right">{t("host_report_th_report", "Report")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.monthlyBreakdown.map((m) => {
                const monthDetailHref = `/host/earnings/reports/monthly/${m.year}/${m.month}${
                  query.toString() ? `?${query.toString()}` : ""
                }`;

                return (
                  <tr key={m.month} className="group hover:bg-zinc-50/70">
                    <td className="py-3.5 font-medium text-zinc-900">
                      <Link href={monthDetailHref} className="hover:underline">
                        {localizeMonth(m.month, m.monthName)} {m.year}
                      </Link>
                    </td>
                    <td className="py-3.5 text-right text-zinc-600">
                      {fmtMoney(m.grossEarnings, currency)}
                    </td>
                    <td className="py-3.5 text-right text-zinc-600">
                      −{fmtMoney(m.platformFee + m.taxesWithheld, currency)}
                    </td>
                    <td className="py-3.5 text-right font-medium text-zinc-950">
                      {fmtMoney(m.netEarnings, currency)}
                    </td>
                    <td className="py-3.5 text-right text-emerald-700">
                      {fmtMoney(m.paidPayouts, currency)}
                    </td>
                    <td className="py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          m.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-700"
                            : m.status === "IN_PROGRESS"
                              ? "bg-sky-50 text-sky-700"
                              : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {m.status === "COMPLETED"
                          ? t("dashboard_status_completed", "Completed")
                          : m.status === "IN_PROGRESS"
                            ? t("host_report_status_in_progress", "In progress")
                            : t("host_report_status_no_activity", "No activity")}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      <Link
                        href={monthDetailHref}
                        className="text-xs font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-600"
                      >
                        <span>{withoutNavigationArrow(t("host_report_view_arrow", "View"))}</span>
                        <ReportingNavigationArrow />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Property-wise annual breakdown */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <h2 className="text-xl font-medium text-zinc-950">
          {t("host_report_prop_annual_title", "Property annual earnings breakdown")}
        </h2>
        <p className="mt-1 text-xs text-zinc-500">
          {t("host_report_prop_annual_desc", "Annual financial totals aggregated per authorized property")}
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs font-medium uppercase text-zinc-500">
              <tr>
                <th className="pb-3">{t("host_report_th_prop_title", "Property Title")}</th>
                <th className="pb-3 text-center">{t("host_analytics_col_bookings", "Bookings")}</th>
                <th className="pb-3 text-right">{t("host_report_th_annual_gross", "Annual Gross")}</th>
                <th className="pb-3 text-right">{t("host_report_th_annual_deductions", "Annual Deductions")}</th>
                <th className="pb-3 text-right">{t("host_report_th_annual_net", "Annual Net Earnings")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.propertyBreakdown.length > 0 ? (
                data.propertyBreakdown.map((p) => (
                  <tr key={p.listingId} className="hover:bg-zinc-50/70">
                    <td className="py-3.5 font-medium text-zinc-900">{p.listingTitle}</td>
                    <td className="py-3.5 text-center text-zinc-600">{p.transactionsCount}</td>
                    <td className="py-3.5 text-right text-zinc-600">
                      {fmtMoney(p.grossEarnings, currency)}
                    </td>
                    <td className="py-3.5 text-right text-zinc-600">
                      −{fmtMoney(p.deductions, currency)}
                    </td>
                    <td className="py-3.5 text-right font-medium text-zinc-950">
                      {fmtMoney(p.netEarnings, currency)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-sm text-zinc-500">
                    {t("host_report_no_prop_records_year", "No property records for this calendar year.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
