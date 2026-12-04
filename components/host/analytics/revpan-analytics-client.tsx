"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLanguage } from "@/lib/i18n/language-context";
import type { HostEarningsAnalyticsData } from "@/services/host-earnings-analytics.service";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import { ReportingBreadcrumbs, ReportingNavigationArrow } from "@/components/host/reporting/reporting-ui";
import {
  FinancialKPICard,
  DonutBreakdownChart,
} from "@/components/host/analytics";

interface RevpanAnalyticsClientProps {
  data: HostEarningsAnalyticsData;
  backHref: string;
}

const fmt = (cents: number | null, currency = "SAR") => {
  if (cents === null) return "—";
  const val = Math.round(cents / 100);
  return `${currency} ${val.toLocaleString("en-US")}`;
};

export function RevpanAnalyticsClient({
  data,
  backHref,
}: RevpanAnalyticsClientProps) {
  const { t } = useLanguage();
  const currency = data.currency || "SAR";

  const revpanDelta = useMemo(() => {
    if (
      data.revpan.valueCents === null ||
      data.revpan.previousValueCents === null
    ) {
      return null;
    }
    const diff = data.revpan.valueCents - data.revpan.previousValueCents;
    if (data.revpan.previousValueCents <= 0) {
      return null;
    }
    return Math.round((diff / data.revpan.previousValueCents) * 100);
  }, [data.revpan]);
  const occupancyDelta = useMemo(() => {
    const previous = data.revpan.previousOccupancyRatePercentage;
    if (previous <= 0) return null;
    return Math.round(
      ((data.revpan.occupancyRatePercentage - previous) / previous) * 100,
    );
  }, [data.revpan]);

  const maxPropertyRevpan = Math.max(
    1,
    ...data.properties.map((p) => p.revpanCents || 0),
  );

  return (
    <div className="space-y-6">
      <HostReportingNav
        activeSection="analytics"
        listingId={data.selectedListingId}
        startDate={data.reportingPeriod.startDateKey}
        endDate={data.reportingPeriod.endDateKey}
        currency={currency}
      />

      <ReportingBreadcrumbs
        items={[
          { label: t("host_nav_earnings", "Earnings"), href: "/host/earnings" },
          { label: t("host_analytics_header_title", "Advanced Analytics"), href: backHref },
          { label: t("host_analytics_col_revpan", "RevPAN") },
        ]}
      />

      {/* ── 1. Top Header & Navigation ── */}
      <div className="rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-6 py-6">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-[#1F1F1F] transition"
        >
          <ReportingNavigationArrow direction="left" />
          <span>{t("host_analytics_revpan_back", "Back to Advanced Earnings Analytics")}</span>
        </Link>

        <div className="mt-4">
          <span className="text-xs font-medium text-amber-800">
            {t("host_analytics_revpan_eyebrow", "Dashboard Plus · Property efficiency")}
          </span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-medium tracking-tight text-[#1F1F1F]">
            {t("host_analytics_revpan_title", "Revenue per available night (RevPAN)")}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 font-normal leading-relaxed max-w-3xl">
            {t("host_analytics_revpan_subtitle", "Eligible accommodation revenue divided by bookable inventory nights. Owner-blocked nights and paused dates are excluded under the shared Host Dashboard inventory policy.")}
          </p>
        </div>
      </div>

      {/* ── 2. Top 4 Efficiency KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: RevPAN */}
        <FinancialKPICard
          icon={
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          }
          label={t("host_analytics_revpan_kpi_current", "Current RevPAN")}
          value={fmt(data.revpan.valueCents, currency)}
          percentageChange={revpanDelta}
          subtitle={t(
            "host_analytics_revpan_kpi_prev",
            { value: fmt(data.revpan.previousValueCents, currency) },
            "Previous: {value}",
          )}
        />

        {/* KPI 2: Occupancy Rate */}
        <FinancialKPICard
          icon={
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 14 14" />
            </svg>
          }
          label={t("host_analytics_revpan_kpi_occ", "Occupancy Rate")}
          value={`${data.revpan.occupancyRatePercentage}%`}
          percentageChange={occupancyDelta}
          subtitle={t(
            "host_analytics_revpan_kpi_occ_sub",
            { booked: data.revpan.bookedNights, bookable: data.revpan.bookableNights },
            "{booked} booked of {bookable} bookable",
          )}
        />

        {/* KPI 3: Average Daily Rate (ADR) */}
        <FinancialKPICard
          icon={
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <line x1="2" y1="10" x2="22" y2="10" />
            </svg>
          }
          label={t("host_analytics_revpan_kpi_adr", "Average Realized Nightly Rate")}
          value={fmt(data.revenue.averageRealizedNightlyRateCents, currency)}
          subtitle={t("host_analytics_revpan_kpi_adr_sub", "Realized rate per booked night")}
        />

        {/* KPI 4: Bookable Inventory */}
        <FinancialKPICard
          icon={
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          }
          label={t("host_analytics_revpan_kpi_inv", "Bookable Inventory Nights")}
          value={data.revpan.bookableNights}
          subtitle={t(
            "host_analytics_revpan_kpi_inv_sub",
            { count: data.revpan.availableNights },
            "{count} unbooked available nights",
          )}
        />
      </div>

      {/* ── 3. Performance Breakdown (Main RevPAN Banner & Inventory Card) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: RevPAN Benchmark Card */}
        <div className="lg:col-span-7 rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7 text-[#1F1F1F] flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="rounded-full bg-[#FCDF9C] px-2.5 py-0.5 text-[#1F1F1F]">
                {t("host_analytics_revpan_benchmark", "Efficiency benchmark")}
              </span>
              <span className="text-zinc-500">{data.reportingPeriod.label}</span>
            </div>

            <div className="mt-6 flex items-baseline gap-4">
              <span className="text-4xl sm:text-5xl font-medium tracking-tight text-[#1F1F1F]">
                {fmt(data.revpan.valueCents, currency)}
              </span>
              <span className="text-xs text-zinc-500 font-normal">
                {t("host_analytics_revpan_per_night", "per bookable night")}
              </span>
            </div>

            <p className="mt-3 text-xs sm:text-sm text-zinc-600 font-normal leading-relaxed max-w-lg">
              {t("host_analytics_revpan_hero_desc", "RevPAN combines your pricing power with listing utilization. It reveals how effectively each bookable calendar night is monetized, regardless of length of stay.")}
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-zinc-100">
              <div>
                <span className="text-xs text-zinc-500 font-normal block">
                  {t("host_dash_fee_accommodation", "Accommodation")}
                </span>
                <span className="text-sm font-medium text-[#1F1F1F] block mt-0.5">
                  {fmt(data.revenue.eligibleAccommodationRevenueCents, currency)}
                </span>
              </div>
              <div>
                <span className="text-xs text-zinc-500 font-normal block">
                  {t("host_analytics_revpan_booked_nights", "Booked Nights")}
                </span>
                <span className="text-sm font-medium text-[#1F1F1F] block mt-0.5">
                  {t("host_analytics_nights_val", { count: data.revpan.bookedNights }, "{count} nights")}
                </span>
              </div>
              <div>
                <span className="text-xs text-zinc-500 font-normal block">
                  {t("host_analytics_revpan_unbooked_nights", "Unbooked Nights")}
                </span>
                <span className="text-sm font-medium text-[#1F1F1F] block mt-0.5">
                  {t("host_analytics_nights_val", { count: data.revpan.availableNights }, "{count} nights")}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500 font-normal">
            <span>{data.reportingPeriod.comparisonLabel}</span>
            <span>{t("host_analytics_revpan_policy", "Policy: bookable eligible inventory")}</span>
          </div>
        </div>

        {/* Right: Inventory Relationship Card */}
        <div className="lg:col-span-5 rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-amber-50 text-amber-800">
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
                  <path d="M22 12A10 10 0 0 0 12 2v10z" />
                </svg>
              </div>
              <h3 className="text-sm font-medium text-zinc-950">
                {t("host_analytics_revpan_inv_title", "Inventory relationship")}
              </h3>
            </div>
            <p className="mt-1 text-xs text-zinc-500 font-normal">
              {t("host_analytics_revpan_inv_desc", "Booked vs available capacity breakdown")}
            </p>

            <div className="mt-5 flex items-center justify-center">
              <DonutBreakdownChart
                segments={[
                  {
                    label: t("host_analytics_revpan_seg_booked", "Booked"),
                    amount: data.revpan.bookedNights,
                    percentage: data.revpan.occupancyRatePercentage,
                    color: "#F5D061",
                  },
                  {
                    label: t("host_analytics_revpan_seg_unbooked", "Unbooked Available"),
                    amount: data.revpan.availableNights,
                    percentage: Math.max(0, 100 - data.revpan.occupancyRatePercentage),
                    color: "#F4F4F5",
                  },
                ]}
                centerLabel={`${data.revpan.occupancyRatePercentage}%`}
                centerSubtitle={t("host_analytics_revpan_occupied", "Occupied")}
                size={110}
                strokeWidth={9}
              />
            </div>

            <div className="mt-6 space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-600 font-normal">
                  {t("host_analytics_revpan_row_elig_rev", "Eligible accommodation revenue")}
                </span>
                <span className="font-medium text-zinc-950">
                  {fmt(data.revenue.eligibleAccommodationRevenueCents, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-600 font-normal">
                  {t("host_analytics_revpan_row_booked", "Booked nights")}
                </span>
                <span className="font-medium text-zinc-950">{data.revpan.bookedNights}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-zinc-100">
                <span className="text-zinc-600 font-normal">
                  {t("host_analytics_revpan_row_unbooked", "Unbooked available nights")}
                </span>
                <span className="font-medium text-zinc-950">{data.revpan.availableNights}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-zinc-600 font-normal">
                  {t("host_analytics_revpan_row_total", "Total bookable inventory")}
                </span>
                <span className="font-medium text-zinc-950">{data.revpan.bookableNights}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-zinc-100 text-xs text-zinc-400 font-normal">
            {t("host_analytics_revpan_denom_note", "Denominator excludes host-blocked dates")}
          </div>
        </div>
      </div>

      {/* ── 4. Property Breakdown: RevPAN by Listing Table ── */}
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-7 shadow-xs">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-100 pb-5">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-amber-800">
              {t("host_analytics_revpan_table_eyebrow", "Property Performance")}
            </span>
            <h2 className="mt-1 text-base sm:text-lg font-medium text-zinc-950">
              {t("host_analytics_revpan_table_title", "RevPAN by listing")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 font-normal">
              {t("host_analytics_revpan_table_desc", "Compare revenue per available night across your portfolio.")}
            </p>
          </div>
          <span className="text-xs text-zinc-500 font-normal">
            {data.properties.length === 1
              ? t("host_analytics_listing_count_singular", { count: 1 }, "1 listing")
              : t("host_analytics_listing_count_plural", { count: data.properties.length }, "{count} listings")}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-zinc-200">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
              <tr>
                <th className="py-3 px-4 font-medium">{t("host_nav_listing", "Listing")}</th>
                <th className="py-3 px-4 font-medium">{t("host_dash_fee_accommodation", "Accommodation")}</th>
                <th className="py-3 px-4 font-medium">{t("host_analytics_revpan_th_bookable", "Bookable Nights")}</th>
                <th className="py-3 px-4 font-medium">{t("host_analytics_revpan_booked_nights", "Booked Nights")}</th>
                <th className="py-3 px-4 font-medium">{t("host_dash_kpi_occupancy", "Occupancy")}</th>
                <th className="py-3 px-4 font-medium">{t("host_analytics_revpan_th_adr", "ADR")}</th>
                <th className="py-3 px-4 font-medium">{t("host_analytics_col_revpan", "RevPAN")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.properties.map((p) => {
                const revpanPct = Math.min(
                  100,
                  Math.max(4, ((p.revpanCents || 0) / maxPropertyRevpan) * 100),
                );

                return (
                  <tr key={p.listingId} className="hover:bg-zinc-50/60 transition">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="relative size-9 rounded-xl overflow-hidden bg-zinc-100 shrink-0 border border-zinc-200/80">
                          {p.coverPhotoUrl ? (
                            <Image
                              src={p.coverPhotoUrl}
                              alt={p.title}
                              fill
                              className="object-cover"
                              sizes="36px"
                            />
                          ) : (
                            <div className="size-full flex items-center justify-center text-zinc-400 bg-zinc-100">
                              🏠
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 max-w-xs">
                          <span className="font-medium text-zinc-950 truncate block leading-tight">
                            {p.title}
                          </span>
                          {p.location && (
                            <span className="text-[11px] text-zinc-500 font-normal truncate block mt-0.5">
                              {p.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap font-medium text-zinc-900">
                      {fmt(p.eligibleAccommodationRevenueCents, currency)}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap text-zinc-600 font-normal">
                      {p.bookableNights}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap text-zinc-600 font-normal">
                      {p.bookedNights}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap font-medium text-zinc-900">
                      {p.occupancyRatePercentage}%
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap font-medium text-zinc-900">
                      {fmt(p.averageRealizedNightlyRateCents, currency)}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-amber-800 w-14">
                          {fmt(p.revpanCents, currency)}
                        </span>
                        <div className="w-12 h-1.5 rounded-full bg-zinc-100 overflow-hidden shrink-0">
                          <div
                            style={{ width: `${revpanPct}%` }}
                            className="h-full rounded-full bg-amber-400"
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
