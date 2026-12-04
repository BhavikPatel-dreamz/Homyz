"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DatePeriodPicker, type DatePeriodPickerState } from "@/components/host/reporting/date-period-picker";
import { PeriodComparisonModal, type ComparisonPeriodConfig } from "@/components/host/reporting/period-comparison-modal";
import type { TimeframeGranularity } from "@/lib/dashboard/reporting-filter";
import type { HostBookingAnalyticsData } from "@/services/host-booking-analytics.service";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import { formatPercentage, formatStayNights } from "@/lib/dashboard/formatters";

type Section = "overview" | "occupancy" | "booking-times" | "lead-time" | "stay-length" | "pricing-history" | "property-comparison";
const NAV: Array<[Section, string, string]> = [
  ["overview", "host_insights_ba_nav_overview", "Overview"],
  ["occupancy", "host_dash_kpi_occupancy", "Occupancy"],
  ["booking-times", "host_insights_ba_nav_patterns", "Booking Patterns"],
  ["stay-length", "host_insights_ba_nav_stay_length", "Stay Length"],
  ["property-comparison", "host_insights_ba_nav_prop_comp", "Property Comparison"],
];
const money = (value: number | null, currency: string) => value === null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value / 100);
const iso = (date: Date) => date.toISOString().slice(0, 10);

function rangeFor(value: DatePeriodPickerState) {
  const now = new Date(); const year = value.year || now.getUTCFullYear(); const month = value.month || now.getUTCMonth() + 1;
  if (value.timeframe === "daily" && value.date) return { startDate: value.date, endDate: value.date };
  if (value.timeframe === "weekly") { const startDate = value.weekStart || value.date || iso(now); const end = new Date(`${startDate}T00:00:00.000Z`); end.setUTCDate(end.getUTCDate() + 6); return { startDate, endDate: iso(end) }; }
  if (value.timeframe === "quarterly") { const q = ((value.quarter || 1) - 1) * 3; return { startDate: iso(new Date(Date.UTC(year, q, 1))), endDate: iso(new Date(Date.UTC(year, q + 3, 0))) }; }
  if (value.timeframe === "yearly") return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
  if (value.timeframe === "custom" && value.startDate && value.endDate) return { startDate: value.startDate, endDate: value.endDate };
  return { startDate: iso(new Date(Date.UTC(year, month - 1, 1))), endDate: iso(new Date(Date.UTC(year, month, 0))) };
}

export function HostBookingAnalyticsClient({ initialData, focus }: { initialData: HostBookingAnalyticsData; focus?: string }) {
  const { t } = useLanguage();
  const router = useRouter(); const pathname = usePathname(); const searchParams = useSearchParams();
  const [data, setData] = useState(initialData); const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null); const [compareOpen, setCompareOpen] = useState(false);
  const [section, setSection] = useState<Section>((focus as Section) || "overview"); const [date, setDate] = useState<string | null>(null); const [bookingCell, setBookingCell] = useState<{ weekday: string; hour: number } | null>(null); const [bar, setBar] = useState<string | null>(null);
  const queryKey = searchParams.toString(); const params = useMemo(() => new URLSearchParams(queryKey), [queryKey]); const controller = useRef<AbortController | null>(null); const loaded = useRef(queryKey);
  const startKey = params.get("startDate") || data.reportingPeriod.startDateKey; const start = new Date(`${startKey}T00:00:00.000Z`); const timeframe = (params.get("analyticsTimeframe") as TimeframeGranularity) || "monthly";
  const update = useCallback((changes: Record<string, string | null>) => { const next = new URLSearchParams(params); for (const [key, value] of Object.entries(changes)) { if (value) next.set(key, value); else next.delete(key); } router.replace(`${pathname}?${next}`, { scroll: false }); }, [params, pathname, router]);
  useEffect(() => { if (loaded.current === queryKey) return; loaded.current = queryKey; controller.current?.abort(); const request = new AbortController(); controller.current = request; const next = new URLSearchParams(queryKey); setLoading(true); setError(null); void (async () => { try { const response = await fetch(`/api/v1/host/insights/booking-analytics?${next}`, { signal: request.signal, cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body?.error?.message || t("host_insights_ba_err_load", "Unable to load booking analytics.")); setData(body.data ?? body); } catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : t("host_insights_ba_err_load", "Unable to load booking analytics.")); } finally { if (controller.current === request) setLoading(false); } })(); return () => request.abort(); }, [queryKey, t]);
  const changePeriod = (value: DatePeriodPickerState) => { const next = rangeFor(value); update({ period: "custom", startDate: next.startDate, endDate: next.endDate, analyticsTimeframe: value.timeframe }); };
  const changeComparison = (value: ComparisonPeriodConfig | null) => { if (!value?.enabled) return update({ comparisonStartDate: null, comparisonEndDate: null }); update({ comparisonStartDate: value.startDate, comparisonEndDate: value.endDate }); };
  const scoped = (href: string) => `${href}${params.size ? `${href.includes("?") ? "&" : "?"}${params}` : ""}`;
  const statsHref = scoped("/host/insights?tab=stats");
  const overviewHref = scoped("/host/insights/stats/booking-analytics");
  const selectedDate = data.occupancy.heatmap.find((item) => item.dateKey === date) || null;
  return <div className="space-y-6" aria-busy={loading}>
    <HostReportingNav activeSection="insights" listingId={data.selectedListingId} startDate={data.reportingPeriod.startDateKey} endDate={data.reportingPeriod.endDateKey} currency={data.currency} />
    <header className="rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-5 sm:px-7 sm:py-6"><nav aria-label={t("host_insights_ba_breadcrumb_aria", "Breadcrumb")} className="mb-3 flex items-center gap-2 text-xs font-medium text-zinc-500"><Link href={statsHref} className="hover:text-[#1F1F1F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{t("host_insights_ba_eyebrow", "Insights · Stats")}</Link><span aria-hidden="true">/</span><span className="text-[#1F1F1F]">{t("host_insights_ba_title", "Booking & Occupancy Analytics")}</span></nav><div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-xs font-medium text-zinc-500">{t("host_insights_ba_eyebrow", "Insights · Stats")}</p><h1 className="mt-1 text-2xl font-medium tracking-tight text-[#1F1F1F] sm:text-3xl">{t("host_insights_ba_title", "Booking & Occupancy Analytics")}</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600">{t("host_insights_ba_subtitle", "Understand when guests book, how your listings are occupied, and how patterns change over time. All time-of-day heatmaps use UTC timestamps.")}</p></div><Link href={focus ? overviewHref : statsHref} className="text-xs font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{focus ? t("host_insights_ba_back_overview", "Back to overview") : t("host_insights_stat_back_stats", "Back to Stats")}</Link></div><div className="mt-5 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-2.5 lg:flex-row lg:items-center"><select aria-label={t("host_insights_ba_filter_prop_aria", "Filter booking analytics by property")} value={data.selectedListingId || ""} onChange={(event) => update({ propertyId: event.target.value || null })} disabled={loading} className="min-w-44 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-zinc-950"><option value="">{t("host_insights_ba_all_listings", "All listings")}</option>{data.listings.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><DatePeriodPicker value={{ timeframe, date: timeframe === "daily" ? startKey : undefined, weekStart: timeframe === "weekly" ? startKey : undefined, month: start.getUTCMonth() + 1, year: start.getUTCFullYear(), quarter: Math.floor(start.getUTCMonth() / 3) + 1, startDate: params.get("startDate") || undefined, endDate: params.get("endDate") || undefined }} onChange={changePeriod} displayLabel={data.reportingPeriod.label} disabled={loading} /><div className="flex items-center gap-3"><button type="button" onClick={() => setCompareOpen(true)} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium hover:bg-zinc-100 focus:outline-hidden focus:ring-2 focus:ring-zinc-950">{t("host_insights_ba_compare_periods", "Compare periods")}</button>{params.get("comparisonStartDate") && <button type="button" onClick={() => changeComparison(null)} className="text-xs font-medium underline underline-offset-4">{t("host_insights_ba_clear", "Clear")}</button>}</div></div></header>
    {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error} <button type="button" onClick={() => router.refresh()} className="ml-2 font-medium underline">{t("host_dash_retry", "Retry")}</button></div>}
    <nav aria-label={t("host_insights_ba_sections_aria", "Booking analytics sections")} className="overflow-x-auto border-b border-zinc-200"><div className="flex min-w-max gap-5">{NAV.map(([id, key, fallback]) => <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? "page" : undefined} className={`border-b-2 px-1 pb-3 text-sm font-medium transition ${section === id ? "border-zinc-950 text-zinc-950" : "border-transparent text-zinc-500 hover:text-zinc-950"}`}>{t(key, fallback)}</button>)}</div></nav>
    {section === "overview" && <Overview data={data} currency={data.currency} onNavigate={setSection} />}
    {section === "occupancy" && <Occupancy data={data} selected={selectedDate} onSelect={setDate} href={selectedDate ? scoped(`/host/calendar?month=${selectedDate.dateKey.slice(0, 7)}${data.selectedListingId ? `&listingId=${data.selectedListingId}` : ""}`) : null} />}
    {section === "booking-times" && <BookingTimes data={data} selected={bookingCell} onSelect={setBookingCell} />}
    {section === "lead-time" && <LeadTime data={data} selected={bar} onSelect={setBar} />}
    {section === "stay-length" && <StayLength data={data} selected={bar} onSelect={setBar} />}
    {section === "pricing-history" && <Pricing data={data} currency={data.currency} />}
    {section === "property-comparison" && <Properties data={data} currency={data.currency} full={focus === "property-comparison"} href={scoped("/host/insights/stats/booking-analytics/property-comparison")} onUpdate={update} propertySort={params.get("propertySort") || "bookings"} />}
    <PeriodComparisonModal
      isOpen={compareOpen}
      onClose={() => setCompareOpen(false)}
      currentPeriodLabel={data.reportingPeriod.label}
      currentStartDate={data.reportingPeriod.startDateKey}
      currentEndDate={data.reportingPeriod.endDateKey}
      currentTimeframe={timeframe}
      activeComparison={params.get("comparisonStartDate") ? {
        enabled: true,
        timeframe,
        startDate: params.get("comparisonStartDate") || "",
        endDate: params.get("comparisonEndDate") || "",
        label: data.reportingPeriod.comparisonLabel,
        preset: "custom_range",
      } : null}
      onApplyComparison={changeComparison}
    />
  </div>;
}

function Overview({ data, currency, onNavigate }: { data: HostBookingAnalyticsData; currency: string; onNavigate: (section: Section) => void }) {
  const { t } = useLanguage();
  const s = data.summary;
  return <>
    <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 text-[#1F1F1F] sm:p-7">
        <p className="text-xs font-medium text-[#727272]">{t("host_insights_ba_occ_signal", "Occupancy signal")}</p>
        <div className="mt-3 flex items-end justify-between gap-4">
          <div>
            <p className="text-4xl font-medium tracking-tight sm:text-5xl">{s.occupancyRatePercentage === null ? "—" : formatPercentage(s.occupancyRatePercentage)}</p>
            <p className="mt-2 text-sm text-[#727272]">{t("host_insights_stats_booked_of", { booked: s.bookedNights, total: s.bookableNights }, "{booked} booked of {total} bookable nights")}</p>
          </div>
          <button type="button" onClick={() => onNavigate("occupancy")} className="inline-flex items-center gap-1 rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white cursor-pointer"><span>{withoutNavigationArrow(t("host_insights_ba_explore", "Explore"))}</span><ReportingNavigationArrow className="size-3" /></button>
        </div>
        <div className="mt-7 flex h-20 items-end gap-1">{data.occupancy.heatmap.slice(-28).map((item) => <i key={item.dateKey} title={`${item.dateKey}: ${item.occupancyRatePercentage ?? "—"}%`} className={`min-w-1 flex-1 rounded-t ${item.occupancyRatePercentage === null ? "bg-zinc-200" : item.occupancyRatePercentage >= 75 ? "bg-[#1F1F1F]" : item.occupancyRatePercentage >= 40 ? "bg-[#D97706]" : item.occupancyRatePercentage > 0 ? "bg-[#FCDF9C]" : "bg-zinc-100"}`} style={{ height: `${Math.max(8, item.occupancyRatePercentage ?? 8)}%` }} />)}</div>
      </div>
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7">
        <p className="text-xs font-medium text-zinc-500">{t("host_insights_ba_patterns_eyebrow", "Booking patterns")}</p>
        <p className="mt-3 text-2xl font-medium">{data.bookingTimes.peakWeekday || t("host_insights_ba_no_peak", "No peak yet")}</p>
        <p className="mt-1 text-sm text-zinc-600">{data.bookingTimes.peakHour === null ? t("host_insights_ba_no_events", "No qualifying booking events") : t("host_insights_ba_peak_hour_val", { hour: String(data.bookingTimes.peakHour).padStart(2, "0") }, "Peak creation hour: {hour}:00 UTC")}</p>
        <button type="button" onClick={() => onNavigate("booking-times")} className="mt-6 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4 cursor-pointer"><span>{withoutNavigationArrow(t("host_insights_ba_view_heatmap", "View heatmap"))}</span><ReportingNavigationArrow className="size-3" /></button>
      </div>
    </section>
    <div className="grid grid-cols-2 divide-x divide-y divide-zinc-200 border-y border-zinc-200 sm:grid-cols-4 bg-white rounded-3xl border overflow-hidden">
      <Metric label={t("host_insights_ba_m_confirmed", "Confirmed bookings")} value={String(s.confirmedBookingsCount)} detail={t("host_insights_ba_m_created_in_period", "Created in period")} />
      <Metric label={t("host_insights_ba_m_avg_lead", "Average lead time")} value={s.averageLeadTimeDays === null ? "—" : t("host_insights_ba_days_val", { count: s.averageLeadTimeDays }, "{count} days")} detail={t("host_insights_ba_m_creation_to_checkin", "Creation to check-in")} />
      <Metric label={t("host_insights_stats_avg_stay", "Average stay")} value={s.averageStayNights === null ? "—" : formatStayNights(s.averageStayNights)} detail={t("host_insights_ba_m_confirmed_len", "Confirmed stay length")} />
      <Metric label={t("host_insights_ba_m_realized_rate", "Realized nightly rate")} value={money(s.realizedNightlyRateCents, currency)} detail={t("host_insights_ba_m_eligible_completed", "Eligible completed stays")} />
    </div>
    <section className="grid gap-5 lg:grid-cols-2">
      <ActionCard title={t("host_insights_ba_booking_window", "Booking window")} value={s.lastMinuteBookingsPercentage === null ? "—" : `${s.lastMinuteBookingsPercentage}%`} detail={t("host_insights_ba_last_minute_detail", { days: data.definitions.lastMinuteThresholdDays, amount: money(s.lastMinuteRecordedNetHostPayoutCents, currency) }, "Last-minute: within {days} calendar days · {amount} from eligible payout snapshots")} action={t("host_insights_ba_lead_time_action", "Lead time")} onClick={() => onNavigate("lead-time")} />
      <ActionCard title={t("host_insights_ba_prop_comp_title", "Property comparison")} value={t("host_insights_ba_listings_count", { count: data.propertiesTotal }, "{count} listings")} detail={t("host_insights_ba_prop_comp_detail", "Overview shows the top listings; full portfolio loads on demand.")} action={t("host_insights_ba_compare_listings", "Compare listings")} onClick={() => onNavigate("property-comparison")} />
    </section>
  </>;
}

function Occupancy({ data, selected, onSelect, href }: { data: HostBookingAnalyticsData; selected: HostBookingAnalyticsData["occupancy"]["heatmap"][number] | null; onSelect: (value: string) => void; href: string | null }) {
  const { t } = useLanguage();
  const s = data.summary;
  const weekdays = [
    t("host_insights_ba_day_sun", "Sun"),
    t("host_insights_ba_day_mon", "Mon"),
    t("host_insights_ba_day_tue", "Tue"),
    t("host_insights_ba_day_wed", "Wed"),
    t("host_insights_ba_day_thu", "Thu"),
    t("host_insights_ba_day_fri", "Fri"),
    t("host_insights_ba_day_sat", "Sat"),
  ];
  return <section>
    <Title eyebrow={t("host_dash_kpi_occupancy", "Occupancy")} title={t("host_insights_ba_cal_occ_title", "Calendar occupancy")} detail={data.definitions.occupancy} />
    <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_290px]">
      <div className="rounded-3xl border border-zinc-200 bg-white p-4 sm:p-6">
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-zinc-500">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="mt-2 grid grid-cols-7 gap-1.5">{data.occupancy.heatmap.map((item) => <button type="button" key={item.dateKey} onClick={() => onSelect(item.dateKey)} aria-pressed={selected?.dateKey === item.dateKey} title={t("host_insights_ba_heatmap_cell_title", { date: item.dateKey, booked: item.bookedNights, available: item.availableNights, rate: item.occupancyRatePercentage ?? t("host_insights_ba_no_word", "no") }, "{date}: {booked} booked, {available} available, {rate}% occupancy")} className={`aspect-square min-h-10 rounded-lg border p-1 text-left text-[11px] font-medium focus:outline-hidden focus:ring-2 focus:ring-zinc-950 ${selected?.dateKey === item.dateKey ? "ring-2 ring-zinc-950" : ""} ${item.occupancyRatePercentage === null ? "border-zinc-200 bg-zinc-100 text-zinc-500" : item.occupancyRatePercentage >= 75 ? "border-zinc-900 bg-zinc-900 text-white" : item.occupancyRatePercentage >= 40 ? "border-amber-400 bg-amber-200" : item.occupancyRatePercentage > 0 ? "border-amber-200 bg-amber-50" : "border-zinc-200 bg-white"}`}><span>{Number(item.dateKey.slice(-2))}</span><span className="sr-only"> {item.dateKey}: {item.occupancyRatePercentage === null ? t("host_insights_ba_no_inventory_lower", "no inventory") : t("host_insights_ba_pct_occ", { rate: item.occupancyRatePercentage }, "{rate}% occupancy")}</span></button>)}</div>
        <div className="mt-5 flex flex-wrap gap-4 text-xs text-zinc-600"><span>{t("host_insights_ba_legend_avail", "□ Available")}</span><span>{t("host_insights_ba_legend_partly", "■ Partly booked")}</span><span>{t("host_insights_ba_legend_high", "■ High occupancy")}</span><span>{t("host_insights_ba_legend_none", "■ No inventory")}</span></div>
      </div>
      <aside className="rounded-3xl border border-zinc-200 bg-zinc-50 p-5">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">{t("host_calendar_selected_date", "Selected date")}</p>
        {selected ? <>
          <h3 className="mt-2 text-lg font-medium">{selected.dateKey}</h3>
          <dl className="mt-5 space-y-3 text-sm">
            <Row label={t("host_dash_kpi_occupancy", "Occupancy")} value={selected.occupancyRatePercentage === null ? t("host_insights_ba_no_inventory", "No inventory") : `${selected.occupancyRatePercentage}%`} />
            <Row label={t("host_insights_ba_booked_nights", "Booked nights")} value={String(selected.bookedNights)} />
            <Row label={t("host_insights_ba_available_nights", "Available nights")} value={String(selected.availableNights)} />
            <Row label={t("host_insights_ba_reservations", "Reservations")} value={String(selected.reservationCount)} />
          </dl>
          {href && <Link href={href} className="mt-6 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4"><span>{withoutNavigationArrow(t("host_insights_ba_open_calendar", "Open Calendar →"))}</span><ReportingNavigationArrow className="size-3" /></Link>}
        </> : <p className="mt-3 text-sm text-zinc-600">{t("host_insights_ba_select_date_hint", "Select a date for inventory details.")}</p>}
      </aside>
    </div>
    {data.occupancy.message && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-xs text-amber-900">{data.occupancy.message}</p>}
    <div className="mt-6 grid grid-cols-2 divide-x divide-y divide-zinc-200 border-y border-zinc-200 sm:grid-cols-4">
      <Metric label={t("host_dash_kpi_occupancy", "Occupancy")} value={s.occupancyRatePercentage === null ? "—" : `${s.occupancyRatePercentage}%`} detail={`${data.reportingPeriod.comparisonLabel}: ${s.previousOccupancyRatePercentage === null ? "—" : `${s.previousOccupancyRatePercentage}%`}`} />
      <Metric label={t("host_insights_ba_booked_nights", "Booked nights")} value={String(s.bookedNights)} detail={t("host_insights_ba_confirmed_stay_nights", "Confirmed stay nights")} />
      <Metric label={t("host_insights_ba_available_nights", "Available nights")} value={String(s.availableNights)} detail={t("host_insights_ba_bookable_unreserved", "Bookable, unreserved")} />
      <Metric label={t("host_insights_ba_blocked_nights", "Blocked nights")} value={String(s.blockedNights)} detail={t("host_insights_ba_excluded_inventory", "Excluded from inventory")} />
    </div>
  </section>;
}

// Booking time heatmap: weekday × hour based on stored confirmed-booking creation timestamps.
function BookingTimes({ data, selected, onSelect }: { data: HostBookingAnalyticsData; selected: { weekday: string; hour: number } | null; onSelect: (value: { weekday: string; hour: number }) => void }) {
  const { t } = useLanguage();
  const max = Math.max(...data.bookingTimes.cells.map((item) => item.bookingsCount), 1);
  const active = selected ? data.bookingTimes.cells.find((item) => item.weekday === selected.weekday && item.hour === selected.hour) : null;
  return <section>
    <Title eyebrow={t("host_insights_ba_patterns_eyebrow", "Booking patterns")} title={t("host_insights_ba_when_create_title", "When guests create confirmed bookings")} detail={data.definitions.bookingTime} />
    <div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-4 sm:p-6">
      <div className="overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-[70px_repeat(24,minmax(24px,1fr))] gap-1.5">{["", ...Array.from({ length: 24 }, (_, hour) => hour % 3 === 0 ? String(hour).padStart(2, "0") : "")].map((label, index) => <span key={`${label}-${index}`} className="text-center text-[10px] font-medium text-zinc-500">{label}</span>)}{Array.from({ length: 7 }, (_, day) => <React.Fragment key={day}><span className="self-center text-xs font-medium">{data.bookingTimes.cells[day * 24].weekday.slice(0, 3)}</span>{data.bookingTimes.cells.slice(day * 24, day * 24 + 24).map((item) => <button type="button" key={`${item.weekday}-${item.hour}`} onClick={() => onSelect({ weekday: item.weekday, hour: item.hour })} title={t("host_insights_ba_cell_title", { weekday: item.weekday, hour: item.hour, count: item.bookingsCount, share: item.sharePercentage }, "{weekday} {hour}:00 UTC: {count} bookings ({share}%)")} className={`h-7 rounded-md focus:outline-hidden focus:ring-2 focus:ring-amber-400 ${item.bookingsCount ? "bg-zinc-950" : "bg-zinc-100"} ${active?.weekday === item.weekday && active.hour === item.hour ? "ring-2 ring-zinc-950" : ""}`} style={item.bookingsCount ? { opacity: Math.max(0.2, item.bookingsCount / max) } : undefined}><span className="sr-only">{item.weekday} {item.hour}:00 UTC: {item.bookingsCount}</span></button>)}</React.Fragment>)}</div>
      </div>
      <div className="mt-5 flex items-center gap-2 text-xs text-zinc-600"><span>{t("host_insights_ba_fewer", "Fewer")}</span>{[.2, .45, .7, 1].map((opacity) => <i key={opacity} className="size-3 rounded-sm bg-zinc-950" style={{ opacity }} />)}<span>{t("host_insights_ba_more", "More")}</span></div>
    </div>
    <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_270px]">
      <div className="grid grid-cols-3 divide-x divide-zinc-200 border-y border-zinc-200">
        <Metric label={t("host_insights_ba_peak_weekday", "Peak weekday")} value={data.bookingTimes.peakWeekday || "—"} detail={t("host_insights_ba_observed_creation", "Observed creation")} />
        <Metric label={t("host_insights_ba_peak_hour", "Peak hour")} value={data.bookingTimes.peakHour === null ? "—" : `${String(data.bookingTimes.peakHour).padStart(2, "0")}:00 UTC`} detail={t("host_insights_ba_observed_creation", "Observed creation")} />
        <Metric label={t("profile_notif_filter_bookings", "Bookings")} value={String(data.bookingTimes.totalQualifyingBookings)} detail={t("host_insights_ba_selected_period", "Selected period")} />
      </div>
      <div className="rounded-2xl bg-zinc-50 p-4 text-sm">{active ? <><span className="font-medium">{active.weekday}, {String(active.hour).padStart(2, "0")}:00 UTC</span><p className="mt-2 text-zinc-600">{active.bookingsCount === 1 ? t("host_insights_ba_qualifying_single", { count: active.bookingsCount, share: active.sharePercentage }, "{count} qualifying booking · {share}% of observed activity.") : t("host_insights_ba_qualifying_plural", { count: active.bookingsCount, share: active.sharePercentage }, "{count} qualifying bookings · {share}% of observed activity.")}</p></> : <p className="text-zinc-600">{t("host_insights_ba_select_cell", "Select a cell for its observed-period breakdown.")}</p>}</div>
    </div>
  </section>;
}

function LeadTime({ data, selected, onSelect }: { data: HostBookingAnalyticsData; selected: string | null; onSelect: (value: string) => void }) {
  const { t } = useLanguage();
  return <section>
    <Title eyebrow={t("host_insights_ba_booking_window", "Booking window")} title={t("host_insights_ba_lead_title", "How far ahead guests book")} detail={data.definitions.leadTime} />
    <Bars items={data.leadTime.distribution} selected={selected} onSelect={onSelect} />
    <div className="mt-6 grid grid-cols-2 divide-x divide-y divide-zinc-200 border-y border-zinc-200 sm:grid-cols-5">
      <Metric label={t("host_insights_ba_m_average", "Average")} value={data.summary.averageLeadTimeDays === null ? "—" : t("host_insights_ba_days_val", { count: data.summary.averageLeadTimeDays }, "{count} days")} detail={t("host_insights_ba_cal_day_avg", "Calendar-day average")} />
      <Metric label={t("host_insights_ba_m_median", "Median")} value={data.summary.medianLeadTimeDays === null ? "—" : t("host_insights_ba_days_val", { count: data.summary.medianLeadTimeDays }, "{count} days")} detail={t("host_insights_ba_middle_booking", "Middle booking")} />
      <Metric label={t("host_insights_ba_m_range", "Range")} value={data.leadTime.shortestDays === null ? "—" : `${data.leadTime.shortestDays}–${data.leadTime.longestDays} ${t("host_insights_ba_days_unit", "days")}`} detail={t("host_insights_ba_supported_bookings", "Supported bookings")} />
      <Metric label={t("host_insights_ba_m_last_minute", "Last-minute")} value={data.summary.lastMinuteBookingsPercentage === null ? "—" : `${data.summary.lastMinuteBookingsPercentage}%`} detail={t("host_insights_ba_within_days", { days: data.definitions.lastMinuteThresholdDays }, "Within {days} days")} />
      <Metric label={t("host_insights_ba_m_recorded_payout", "Recorded payout")} value={money(data.summary.lastMinuteRecordedNetHostPayoutCents, data.currency)} detail={t("host_insights_ba_eligible_snapshots", "Eligible immutable snapshots")} />
    </div>
  </section>;
}

function StayLength({ data, selected, onSelect }: { data: HostBookingAnalyticsData; selected: string | null; onSelect: (value: string) => void }) {
  const { t } = useLanguage();
  return <section>
    <Title eyebrow={t("host_insights_ba_nav_stay_length", "Stay Length")} title={t("host_insights_ba_stay_len_title", "Confirmed reservation duration")} detail={t("host_insights_ba_stay_len_detail", "Authoritative check-in and check-out dates; the checkout night is excluded.")} />
    <Bars items={data.stayLength.distribution} selected={selected} onSelect={onSelect} />
    <div className="mt-6 grid grid-cols-3 divide-x divide-zinc-200 border-y border-zinc-200">
      <Metric label={t("host_insights_stats_avg_stay", "Average stay")} value={data.summary.averageStayNights === null ? "—" : t("host_insights_stats_nights_val", { count: data.summary.averageStayNights }, "{count} nights")} detail={t("host_insights_ba_confirmed_events", "Confirmed events")} />
      <Metric label={t("host_dash_kpi_completed_stays", "Completed stays")} value={String(data.summary.completedStaysCount)} detail={t("host_insights_ba_checked_out_period", "Checked out in period")} />
      <Metric label={t("host_insights_ba_booked_nights", "Booked nights")} value={String(data.summary.bookedNights)} detail={t("host_insights_ba_occupancy_basis", "Occupancy basis")} />
    </div>
  </section>;
}

function Pricing({ data, currency }: { data: HostBookingAnalyticsData; currency: string }) {
  const { t } = useLanguage();
  const max = Math.max(...data.pricing.trend.map((item) => item.averageNightlyRateCents || 0), 1);
  return <section>
    <Title eyebrow={t("host_insights_ba_pricing_eyebrow", "Pricing history")} title={t("host_insights_ba_pricing_title", "Historical realized nightly rate")} detail={t("host_insights_ba_pricing_detail", "Eligible immutable completed-stay accommodation revenue divided by booked nights. This is not the advertised listing price.")} />
    {data.pricing.trend.length ? <div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-6"><div className="flex h-56 items-end gap-3 border-b border-zinc-200">{data.pricing.trend.map((item) => <div key={item.monthKey} className="group flex h-full min-w-10 flex-1 flex-col justify-end"><div title={`${item.monthKey}: ${money(item.averageNightlyRateCents, currency)} · ${item.completedStaysCount} ${t("host_dash_stays_count", "stays")}`} className="rounded-t-lg bg-zinc-950 transition group-hover:bg-amber-400" style={{ height: `${Math.max(5, Math.round(((item.averageNightlyRateCents || 0) / max) * 100))}%` }} /><span className="mt-2 text-center text-[10px] text-zinc-500">{item.monthKey.slice(5)}</span></div>)}</div><p className="mt-4 text-xs text-zinc-500">{t("host_insights_ba_hover_bar", "Hover a bar for the actual monthly rate and completed-stay count.")}</p></div> : <div className="mt-5 rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 p-10 text-center"><p className="font-medium">{t("host_insights_ba_rate_unavail", "Historical rate unavailable")}</p><p className="mt-2 text-sm text-zinc-600">{data.pricing.message || t("host_insights_ba_no_snapshots", "No eligible completed-stay snapshots are available for this period.")}</p></div>}
    <div className="mt-6 grid grid-cols-2 divide-x divide-zinc-200 border-y border-zinc-200">
      <Metric label={t("host_insights_ba_m_realized_rate", "Realized nightly rate")} value={money(data.summary.realizedNightlyRateCents, currency)} detail={t("host_insights_ba_m_eligible_completed", "Eligible completed stays")} />
      <Metric label={t("host_insights_ba_snapshot_cov", "Snapshot coverage")} value={String(data.pricing.realizedBookingCount)} detail={t("host_insights_ba_included_stays", "Included completed stays")} />
    </div>
    {data.pricing.message && data.pricing.trend.length > 0 && <p className="mt-4 text-xs text-zinc-500">{data.pricing.message}</p>}
  </section>;
}

function Properties({ data, currency, full, href, onUpdate, propertySort }: { data: HostBookingAnalyticsData; currency: string; full: boolean; href: string; onUpdate: (changes: Record<string, string | null>) => void; propertySort: string }) {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const page = data.propertyPagination.page;
  const submit = (event: React.FormEvent) => { event.preventDefault(); onUpdate({ propertySearch: search || null, propertyPage: "1" }); };
  return <section>
    <Title eyebrow={t("host_insights_ba_nav_prop_comp", "Property Comparison")} title={full ? t("host_insights_ba_all_listings", "All listings") : t("host_insights_ba_top_listings", "Top listings")} detail={full ? t("host_insights_ba_full_prop_detail", "Search, sort, and page through your authorized portfolio. Response rate is tracked host-wide only, so it is intentionally unavailable per listing.") : t("host_insights_ba_top_prop_detail", { shown: Math.min(5, data.properties.length), total: data.propertiesTotal }, "Top {shown} of {total} listings by confirmed bookings.")} />
    {full && <div className="mt-5 flex flex-col gap-3 sm:flex-row"><form onSubmit={submit} className="flex gap-2"><input aria-label={t("host_search_listings_aria", "Search listings")} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("host_search_listings_aria", "Search listings")} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-zinc-950" /><button className="rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium">{t("header_search_btn", "Search")}</button></form><select aria-label={t("host_insights_ba_sort_aria", "Sort listings")} value={propertySort} onChange={(event) => onUpdate({ propertySort: event.target.value, propertyPage: "1" })} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"><option value="bookings">{t("host_insights_ba_sort_bookings", "Sort by bookings")}</option><option value="occupancy">{t("host_insights_ba_sort_occupancy", "Sort by occupancy")}</option><option value="rate">{t("host_insights_ba_sort_rate", "Sort by nightly rate")}</option><option value="revenue">{t("host_insights_ba_sort_revenue", "Sort by eligible revenue")}</option><option value="cancellation">{t("host_insights_ba_sort_cancel", "Sort by cancellation rate")}</option></select></div>}
    <div className="mt-5 overflow-x-auto rounded-3xl border border-zinc-200"><table className="min-w-[1120px] w-full text-left text-sm"><thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500"><tr><th className="p-4">{t("host_nav_listing", "Listing")}</th><th className="p-4">{t("profile_notif_filter_bookings", "Bookings")}</th><th className="p-4">{t("host_dash_kpi_occupancy", "Occupancy")}</th><th className="p-4">{t("host_insights_ba_th_eligible_rev", "Eligible revenue")}</th><th className="p-4">{t("host_dash_kpi_avg_booking_val", "Avg booking value")}</th><th className="p-4">{t("host_dash_kpi_avg_stay", "Avg stay")}</th><th className="p-4">{t("host_insights_ba_th_nightly_rate", "Nightly rate")}</th><th className="p-4">{t("host_insights_ba_th_cancellation", "Cancellation")}</th><th className="p-4">{t("host_dash_kpi_guest_rating", "Guest rating")}</th><th className="p-4">{t("host_insights_stats_response_rate", "Response rate")}</th></tr></thead><tbody>{data.properties.map((item) => <tr key={item.listingId} className="border-t border-zinc-200 hover:bg-zinc-50"><td className="p-4 font-medium"><Link href={`/host/insights/stats/booking-analytics?propertyId=${item.listingId}`}>{item.title}</Link></td><td className="p-4">{item.confirmedBookingsCount}</td><td className="p-4">{item.occupancyRatePercentage === null ? "—" : `${item.occupancyRatePercentage}%`}</td><td className="p-4">{money(item.eligibleAccommodationRevenueCents, currency)}</td><td className="p-4">{money(item.averageBookingValueCents, currency)}</td><td className="p-4">{item.averageStayNights === null ? "—" : t("host_insights_stats_nights_val", { count: item.averageStayNights }, "{count} nights")}</td><td className="p-4">{money(item.realizedNightlyRateCents, currency)}</td><td className="p-4">{item.cancellationRatePercentage === null ? "—" : `${item.cancellationRatePercentage}%`}</td><td className="p-4">{item.guestRating === null ? "—" : `★ ${item.guestRating.toFixed(2)}`}</td><td className="p-4" title={t("host_insights_ba_resp_rate_host_wide", "Response rate is tracked host-wide only")}>—</td></tr>)}</tbody></table></div>
    {!full && data.propertiesTotal > data.properties.length && <Link href={href} className="mt-5 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4"><span>{withoutNavigationArrow(t("host_insights_ba_view_all_props", { total: data.propertiesTotal }, "View all {total} properties →"))}</span><ReportingNavigationArrow className="size-3" /></Link>}
    {full && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600"><span>{data.propertyPagination.total === 1 ? t("host_insights_ba_result_single", { total: data.propertyPagination.total, page, totalPages: data.propertyPagination.totalPages }, "{total} result · Page {page} of {totalPages}") : t("host_insights_ba_result_plural", { total: data.propertyPagination.total, page, totalPages: data.propertyPagination.totalPages }, "{total} results · Page {page} of {totalPages}")}</span><div className="flex items-center gap-2"><select aria-label={t("host_insights_ba_rows_aria", "Rows per page")} value={String(data.propertyPagination.pageSize)} onChange={(event) => onUpdate({ propertyPageSize: event.target.value, propertyPage: "1" })} className="rounded-lg border border-zinc-300 bg-white px-2 py-1"><option value="10">{t("host_insights_ba_rows_10", "10 rows")}</option><option value="25">{t("host_insights_ba_rows_25", "25 rows")}</option><option value="50">{t("host_insights_ba_rows_50", "50 rows")}</option></select><button type="button" disabled={page <= 1} onClick={() => onUpdate({ propertyPage: String(page - 1) })} className="rounded-lg border border-zinc-300 px-2 py-1 disabled:opacity-40">{t("host_res_center_btn_prev", "Previous")}</button><button type="button" disabled={page >= data.propertyPagination.totalPages} onClick={() => onUpdate({ propertyPage: String(page + 1) })} className="rounded-lg border border-zinc-300 px-2 py-1 disabled:opacity-40">{t("host_res_center_btn_next", "Next")}</button></div></div>}
    {full && !data.properties.length && <p className="mt-5 text-sm text-zinc-500">{t("host_insights_ba_no_matching_listings", "No authorized listings match this search.")}</p>}
  </section>;
}

function Bars({ items, selected, onSelect }: { items: Array<{ id: string; label: string; bookingsCount: number; percentage: number }>; selected: string | null; onSelect: (value: string) => void }) {
  const { t } = useLanguage();
  const max = Math.max(...items.map((item) => item.bookingsCount), 1);
  const active = items.find((item) => item.id === selected);
  return <><div className="mt-5 rounded-3xl border border-zinc-200 bg-white p-5 sm:p-7"><div className="flex h-56 items-end gap-3 border-b border-zinc-200">{items.map((item) => <button type="button" key={item.id} onClick={() => onSelect(item.id)} title={`${item.label}: ${item.bookingsCount} ${t("host_insights_ba_bookings_lower", "bookings")} (${item.percentage}%)`} className="group flex h-full flex-1 flex-col justify-end focus:outline-hidden"><span className="mb-2 text-center text-xs font-medium opacity-0 transition group-hover:opacity-100 group-focus:opacity-100">{item.bookingsCount}</span><span className={`rounded-t-lg transition ${active?.id === item.id ? "bg-amber-400" : "bg-zinc-950 group-hover:bg-zinc-700"}`} style={{ height: `${Math.max(4, Math.round((item.bookingsCount / max) * 100))}%` }} /><span className="mt-2 text-center text-[10px] text-zinc-500">{item.label}</span></button>)}</div><p className="mt-4 text-xs text-zinc-500">{t("host_insights_ba_select_bar", "Select a bar for its count and percentage.")}</p></div>{active && <p className="mt-4 rounded-2xl bg-zinc-50 p-4 text-sm"><span className="font-medium">{active.label}</span> · {active.bookingsCount === 1 ? t("host_insights_ba_bar_summary_single", { count: active.bookingsCount, pct: active.percentage }, "{count} qualifying booking · {pct}% of the selected period.") : t("host_insights_ba_bar_summary_plural", { count: active.bookingsCount, pct: active.percentage }, "{count} qualifying bookings · {pct}% of the selected period.")}</p>}</>;
}
function Title({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) { return <div><p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">{eyebrow}</p><h2 className="mt-1 text-2xl font-medium tracking-tight">{title}</h2><p className="mt-1 max-w-3xl text-sm text-zinc-600">{detail}</p></div>; }
function Metric({ label, value, detail }: { label: string; value: string; detail: string }) { return <div className="min-h-32 p-4 sm:p-5"><p className="text-xs text-zinc-600">{label}</p><p className="mt-4 text-2xl font-medium tracking-tight">{value}</p><p className="mt-2 text-[11px] text-zinc-500">{detail}</p></div>; }
function Row({ label, value }: { label: string; value: string }) { return <div className="flex justify-between gap-3"><dt className="text-zinc-600">{label}</dt><dd className="font-medium">{value}</dd></div>; }
function ActionCard({ title, value, detail, action, onClick }: { title: string; value: string; detail: string; action: string; onClick: () => void }) { return <div className="rounded-3xl border border-zinc-200 bg-white p-6"><p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">{title}</p><p className="mt-3 text-3xl font-medium">{value}</p><p className="mt-2 text-sm text-zinc-600">{detail}</p><button type="button" onClick={onClick} className="mt-5 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4"><span>{withoutNavigationArrow(action)}</span><ReportingNavigationArrow className="size-3" /></button></div>; }
