"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ListingPerformanceData } from "@/services/host-listing-performance.service";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";

export function HostListingPerformanceEmpty() {
  const { t } = useLanguage();
  return (
    <p className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
      {t("host_insights_lp_empty", "Add a listing to view listing performance.")}
    </p>
  );
}

export function HostListingPerformanceClient({ initialData }: { initialData: ListingPerformanceData }) {
  const { t } = useLanguage();
  const [data, setData] = useState(initialData);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const statsHref = (() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "stats");
    return `/host/insights?${params.toString()}`;
  })();

  const formatMoney = (value: number | null) =>
    value === null
      ? "—"
      : new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: data.priceComparison.currency,
          maximumFractionDigits: 0,
        }).format(value / 100);

  const refresh = (changes: Record<string, string>) => {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => next.set(key, value));
    startTransition(async () => {
      setError(null);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      try {
        const response = await fetch(`/api/v1/host/insights/listing-performance?${next.toString()}`, {
          cache: "no-store",
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error?.message || t("host_insights_lp_err_refresh", "Could not refresh listing performance."));
        setData(payload.data);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t("host_insights_lp_err_refresh", "Could not refresh listing performance."));
      }
    });
  };

  const rankingLabel =
    data.searchRanking.status === "OBSERVED"
      ? `#${data.searchRanking.position}`
      : data.searchRanking.status === "NOT_FOUND"
        ? t("host_insights_lp_not_found", "Not found")
        : t("host_dash_status_unavailable", "Unavailable");

  const difference =
    data.priceComparison.differenceCents === null
      ? "—"
      : `${data.priceComparison.differenceCents > 0 ? "+" : ""}${formatMoney(data.priceComparison.differenceCents)}`;

  const stayAvail = data.pricingObservations.selectedStayAvailability;

  return (
    <div className={`space-y-8 transition-opacity ${isPending ? "opacity-60" : "opacity-100"}`}>
      {/* Navigation & Context Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href={statsHref}
          className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
        >
          <ReportingNavigationArrow direction="left" />
          <span>{withoutNavigationArrow(t("host_insights_lp_back_stats", "Insights · Stats"))}</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {data.availableListings && data.availableListings.length > 1 && (
            <select
              aria-label={t("host_insights_lp_select_property_aria", "Select property")}
              value={data.listing.id}
              onChange={(event) => refresh({ propertyId: event.target.value })}
              className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-hidden"
            >
              {data.availableListings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} {item.city ? `(${item.city})` : ""}
                </option>
              ))}
            </select>
          )}
          <input
            aria-label={t("host_insights_lp_checkin_aria", "Search check-in date")}
            type="date"
            defaultValue={data.context.checkIn}
            onBlur={(event) => event.target.value && refresh({ checkIn: event.target.value })}
            className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-hidden"
          />
          <input
            aria-label={t("host_insights_lp_checkout_aria", "Search check-out date")}
            type="date"
            defaultValue={data.context.checkOut}
            onBlur={(event) => event.target.value && refresh({ checkOut: event.target.value })}
            className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-hidden"
          />
          <input
            aria-label={t("host_insights_lp_guests_aria", "Guest count")}
            type="number"
            min="1"
            defaultValue={data.context.guests}
            onBlur={(event) => event.target.value && refresh({ guests: event.target.value })}
            className="w-20 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs focus:outline-hidden"
          />
        </div>
      </div>
      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-normal text-rose-800">
          {error}
        </div>
      )}

      {/* Hero Header */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_eyebrow", "Listing Performance")}</p>
        <div className="mt-2 flex items-center gap-4">
          {data.listing.photo && (
            <Image
              src={data.listing.photo}
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 rounded-2xl object-cover"
            />
          )}
          <div>
            <h1 className="text-2xl font-medium text-zinc-950">{data.listing.title}</h1>
            <p className="mt-1 text-xs font-normal text-zinc-500">
              {t(
                "host_insights_lp_context_summary",
                {
                  location: data.listing.city || t("host_insights_lp_loc_unavailable", "Location unavailable"),
                  checkIn: data.context.checkIn,
                  checkOut: data.context.checkOut,
                  guests: data.context.guests,
                  guestWord:
                    data.context.guests === 1
                      ? t("host_dash_guest_singular", "guest")
                      : t("host_dash_guest_plural", "guests"),
                },
                "{location} · Context stay: {checkIn} to {checkOut} · {guests} {guestWord}",
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Availability Observations & Forward Horizon */}
      <section className="grid gap-5 lg:grid-cols-3">
        {/* Selected Stay Availability */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_stay_eval_eyebrow", "Selected Stay Evaluation")}</p>
          <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_stay_avail_title", "Stay Availability")}</h2>
          {stayAvail ? (
            <>
              <div className="mt-4 flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    stayAvail.available
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {stayAvail.available
                    ? t("host_insights_lp_open_for_booking", "Open for Booking")
                    : t("host_dash_status_unavailable", "Unavailable")}
                </span>
                <span className="text-xs text-zinc-500">
                  {stayAvail.nights}{" "}
                  {stayAvail.nights === 1
                    ? t("host_dash_night_singular", "night")
                    : t("host_dash_night_plural", "nights")}
                </span>
              </div>
              <p className="mt-2 text-sm font-normal text-zinc-600">{stayAvail.reason}</p>
              <p className="mt-4 text-[11px] text-zinc-500">
                {t(
                  "host_insights_lp_evaluated_for",
                  {
                    guests: data.context.guests,
                    guestWord:
                      data.context.guests === 1
                        ? t("host_dash_guest_singular", "guest")
                        : t("host_dash_guest_plural", "guests"),
                    checkIn: data.context.checkIn,
                    checkOut: data.context.checkOut,
                  },
                  "Evaluated for {guests} {guestWord} from {checkIn} to {checkOut}.",
                )}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm font-normal text-zinc-600">
              {t("host_insights_lp_select_valid_dates", "Select valid stay dates to evaluate availability.")}
            </p>
          )}
        </div>

        {/* 90-Day Calendar Horizon */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_horizon_eyebrow", "90-Day Forward Horizon")}</p>
          <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_open_inv_title", "Open Inventory")}</h2>
          {data.pricingObservations.extendedEmptyNights ? (
            <>
              <p className="mt-4 text-3xl font-medium text-zinc-950">
                {t("host_insights_stats_nights_val", { count: data.pricingObservations.extendedEmptyNights.consecutiveNights }, "{count} nights")}
              </p>
              <p className="mt-2 text-sm font-normal text-zinc-600">
                {t(
                  "host_insights_lp_longest_open_run",
                  {
                    startDate: data.pricingObservations.extendedEmptyNights.startDate,
                    endDate: data.pricingObservations.extendedEmptyNights.endDate,
                  },
                  "Longest continuous open run: {startDate} to {endDate}.",
                )}
              </p>
              <Link
                href={`/host/calendar?listingId=${data.listing.id}`}
                className="mt-4 inline-block text-xs font-medium underline underline-offset-4"
              >
                {t("host_insights_lp_review_calendar", "Review calendar")}
              </Link>
            </>
          ) : (
            <p className="mt-4 text-sm font-normal text-zinc-600">
              {t("host_insights_lp_no_7_nights", "No run of seven or more consecutive available nights was observed in the next 90 days.")}
            </p>
          )}
          {data.pricingObservations.approachingAvailableWeekend && (
            <p className="mt-4 rounded-xl bg-amber-50 p-2.5 text-xs font-normal text-amber-900 border border-amber-200">
              {t(
                "host_insights_lp_next_weekend",
                {
                  startDate: data.pricingObservations.approachingAvailableWeekend.startDate,
                  endDate: data.pricingObservations.approachingAvailableWeekend.endDate,
                },
                "Next available weekend: {startDate} to {endDate}.",
              )}
            </p>
          )}
        </div>

        {/* Lead-Time Observation */}
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_lead_eyebrow", "Lead-Time Observation")}</p>
          <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_when_guests_book", "When Guests Book")}</h2>
          {data.pricingObservations.leadTime.typicalRange ? (
            <>
              <p className="mt-4 text-3xl font-medium text-zinc-950">
                {data.pricingObservations.leadTime.typicalRange}
              </p>
              <p className="mt-2 text-sm font-normal text-zinc-600">
                {t(
                  "host_insights_lp_median_lead",
                  {
                    medianDays: data.pricingObservations.leadTime.medianDays ?? 0,
                    sampleSize: data.pricingObservations.leadTime.sampleSize ?? 0,
                  },
                  "Median {medianDays} days across {sampleSize} confirmed bookings.",
                )}
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm font-normal text-zinc-600">{data.pricingObservations.leadTime.message}</p>
          )}
        </div>
      </section>

      {/* Observed Traffic & Search Performance Funnel */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="border-b border-zinc-100 pb-5">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_traffic_eyebrow", "Observed traffic · Last 30 Days")}</p>
          <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_funnel_title", "Search Performance & Funnel")}</h2>
          <p className="mt-1 text-xs font-normal text-zinc-500">{data.searchPerformance.message}</p>
        </div>
        {data.searchPerformance.status === "ACTIVE" ? (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-6">
              <Metric label={t("host_insights_lp_m_impressions", "Search impressions")} value={String(data.searchPerformance.impressions)} />
              <Metric label={t("host_insights_stats_listing_views", "Listing views")} value={String(data.searchPerformance.listingViews)} />
              <Metric label={t("host_insights_lp_m_inquiries", "Guest inquiries")} value={String(data.searchPerformance.inquiries)} />
              <Metric label={t("host_insights_lp_m_inq_to_book", "Inquiry to booking")} value={String(data.searchPerformance.attributedInquiryToBookingCount)} />
              <Metric
                label={t("host_insights_lp_m_view_to_inq", "View to inquiry")}
                value={
                  data.searchPerformance.viewToInquiryRatePercentage === null
                    ? "—"
                    : `${data.searchPerformance.viewToInquiryRatePercentage}%`
                }
              />
              <Metric
                label={t("host_insights_lp_m_attr_conv", "Attributed conversion")}
                value={
                  data.searchPerformance.attributedBookingConversionPercentage === null
                    ? "—"
                    : `${data.searchPerformance.attributedBookingConversionPercentage}%`
                }
              />
            </div>
            <p className="mt-4 text-[11px] font-normal text-zinc-500">
              {data.searchPerformance.trackingStartedAt
                ? t("host_insights_lp_tracking_begins", { date: new Date(data.searchPerformance.trackingStartedAt).toLocaleDateString() }, "Tracking coverage begins {date}. ")
                : t("host_insights_lp_data_after_events", "Data appears after eligible first-party events are recorded. ")}
              {data.searchPerformance.attributedConfirmedBookingsCount !== undefined &&
              data.searchPerformance.convertedSessionsCount !== undefined
                ? t(
                    "host_insights_lp_session_cohort_note",
                    {
                      converted: data.searchPerformance.convertedSessionsCount,
                      sessionWord:
                        data.searchPerformance.convertedSessionsCount === 1
                          ? t("host_insights_lp_session_single", "session")
                          : t("host_insights_lp_session_plural", "sessions"),
                      bookings: data.searchPerformance.attributedConfirmedBookingsCount,
                      resWord:
                        data.searchPerformance.attributedConfirmedBookingsCount === 1
                          ? t("host_dash_reservation_singular", "reservation")
                          : t("host_dash_reservation_plural", "reservations"),
                      total: data.searchPerformance.uniqueViewingSessionsCount || data.searchPerformance.listingViews,
                      totalSessionWord:
                        (data.searchPerformance.uniqueViewingSessionsCount || data.searchPerformance.listingViews) === 1
                          ? t("host_insights_lp_session_single", "session")
                          : t("host_insights_lp_session_plural", "sessions"),
                    },
                    "Attributed conversion reflects a true session cohort conversion rate: {converted} converted visitor {sessionWord} generated {bookings} confirmed {resWord} out of {total} total viewing {totalSessionWord}. ",
                  )
                : t("host_insights_lp_session_attr", "Booking conversion is session-attributed. ")}
              {t("host_insights_lp_inq_to_book_note", "Inquiry-to-booking is tracked when a pre-booking conversation leads to a confirmed reservation.")}
            </p>
          </>
        ) : (
          <p className="mt-5 text-sm font-normal text-zinc-600">{t("host_insights_lp_telemetry_unavailable", "Search telemetry storage is unavailable in this deployment.")}</p>
        )}
      </section>

      {/* Search Ranking Section */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_visibility_eyebrow", "Search Visibility")}</p>
            <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_ranking_title", "Search Ranking")}</h2>
            <p className="mt-1 text-xs font-normal text-zinc-500">
              {t("host_insights_lp_ranking_desc", "Ordered placement in public search results for this stay context.")}
            </p>
          </div>
          <span className="text-3xl font-medium text-zinc-950">{rankingLabel}</span>
        </div>
        <p className="mt-4 text-sm font-normal text-zinc-700">{data.searchRanking.message}</p>
        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
          <Metric label={t("host_dash_cat_location", "Location")} value={data.listing.city || "—"} />
          <Metric label={t("host_insights_lp_m_sort", "Sort")} value={t("host_insights_lp_sort_recommended", "Recommended")} />
          <Metric
            label={t("host_insights_lp_m_observed", "Observed")}
            value={data.searchRanking.observedAt ? new Date(data.searchRanking.observedAt).toLocaleString() : "—"}
          />
        </div>
        {data.searchRanking.history.length > 1 && (
          <div className="mt-6">
            <p className="text-xs font-medium text-zinc-700">{t("host_insights_lp_ranking_history", "Observed ranking history")}</p>
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {data.searchRanking.history.map((item) => (
                <div key={item.observedAt} className="min-w-20 rounded-xl bg-zinc-50 p-2 text-center text-xs">
                  <span className="font-medium text-zinc-950">{item.position ? `#${item.position}` : "—"}</span>
                  <p className="mt-1 text-[10px] font-normal text-zinc-500">
                    {new Date(item.observedAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Price Comparison */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_similar_eyebrow", "Similar Homyz Listings")}</p>
        <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_price_comp_title", "Price Comparison")}</h2>
        <p className="mt-1 text-xs font-normal text-zinc-500">{data.priceComparison.message}</p>
        {data.priceComparison.status === "AVAILABLE" ? (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <Metric label={t("host_insights_lp_your_nightly", "Your nightly price")} value={formatMoney(data.priceComparison.yourNightlyPriceCents)} />
              <Metric
                label={t("host_insights_lp_similar_avg", "Similar listings average")}
                value={formatMoney(data.priceComparison.comparableAverageNightlyPriceCents)}
              />
              <Metric label={t("host_insights_lp_difference", "Difference")} value={difference} />
            </div>
            <div className="mt-6">
              <div className="flex h-5 overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="bg-zinc-950"
                  style={{
                    width: `${Math.min(
                      100,
                      ((data.priceComparison.yourNightlyPriceCents || 0) /
                        Math.max(
                          data.priceComparison.yourNightlyPriceCents || 0,
                          data.priceComparison.comparableAverageNightlyPriceCents || 0,
                        )) *
                        100,
                    )}%`,
                  }}
                />
                <div
                  className="bg-amber-400"
                  style={{
                    width: `${Math.min(
                      100,
                      ((data.priceComparison.comparableAverageNightlyPriceCents || 0) /
                        Math.max(
                          data.priceComparison.yourNightlyPriceCents || 0,
                          data.priceComparison.comparableAverageNightlyPriceCents || 0,
                        )) *
                        100,
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] font-normal text-zinc-500">
                {t(
                  "host_insights_lp_comp_summary",
                  {
                    count: data.priceComparison.comparableCount,
                    listingWord:
                      data.priceComparison.comparableCount === 1
                        ? t("host_listings_count_single", "listing")
                        : t("host_listings_count_multiple", "listings"),
                    median: formatMoney(data.priceComparison.comparableMedianNightlyPriceCents),
                    low: formatMoney(data.priceComparison.comparableLowestNightlyPriceCents),
                    high: formatMoney(data.priceComparison.comparableHighestNightlyPriceCents),
                  },
                  "{count} comparable {listingWord} · Median {median} · Range {low}–{high}",
                )}
              </p>
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-2xl bg-zinc-50 p-5 text-sm font-normal text-zinc-600">
            {t("host_insights_lp_not_enough_comp", "Not enough comparable listings available in this market for the selected stay dates.")}
          </div>
        )}
        <p className="mt-5 text-[11px] font-normal text-zinc-500">
          {t("host_insights_lp_criteria_label", { criteria: data.priceComparison.criteria.join(" · ") }, "Criteria: {criteria}")}
        </p>
      </section>

      {/* Similar Listings & Cancellation Policy */}
      <section className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-2 border-b border-zinc-100 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">{t("host_insights_lp_comp_coverage_eyebrow", "Comparable Coverage")}</p>
            <h2 className="mt-1 text-xl font-medium text-zinc-950">{t("host_insights_lp_similar_listings_title", "Similar Listings")}</h2>
            <p className="mt-1 text-xs font-normal text-zinc-500">
              {t("host_insights_lp_similar_listings_desc", "Qualifying published Homyz listings for this exact stay context.")}
            </p>
          </div>
          <Link href={`/host/listings/${data.listing.id}/pricing`} className="text-xs font-medium underline underline-offset-4">
            {t("host_insights_lp_review_pricing", "Review pricing")}
          </Link>
        </div>
        {data.comparableListings.length ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {data.comparableListings.map((listing) => (
              <article key={listing.id} className="flex items-center gap-3 rounded-2xl border border-zinc-100 p-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-zinc-100">
                  {listing.photo && (
                    <Image src={listing.photo} alt="" width={48} height={48} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-zinc-950">{listing.title}</p>
                  <p className="mt-1 text-[11px] font-normal text-zinc-500">
                    {t(
                      "host_insights_lp_listing_meta",
                      {
                        count: listing.amenities.length,
                        policy: listing.cancellationPolicy || t("host_insights_lp_policy_unspecified", "Policy not specified"),
                      },
                      "{count} amenities · {policy}",
                    )}
                  </p>
                </div>
                <p className="text-sm font-medium text-zinc-950">{formatMoney(listing.nightlyPriceCents)}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-5 text-sm font-normal text-zinc-600">
            {data.advancedComparison.status === "LOCKED"
              ? data.advancedComparison.message
              : t("host_insights_lp_no_comp_observed", "No eligible comparable listings were observed for this stay.")}
          </p>
        )}
        <div className="mt-5 rounded-2xl bg-zinc-50 p-4">
          <p className="text-xs font-medium text-zinc-900">{t("host_insights_lp_cancel_terms", "Cancellation terms")}</p>
          <p className="mt-1 text-xs font-normal text-zinc-600">
            {t(
              "host_insights_lp_your_policy_line",
              {
                policy: data.cancellationComparison.yourPolicy || t("host_insights_lp_not_specified", "Not specified"),
                message: data.cancellationComparison.message,
              },
              "Your policy: {policy}. {message}",
            )}
          </p>
          {data.cancellationComparison.comparablePolicies.length > 0 && (
            <p className="mt-2 text-xs font-normal text-zinc-600">
              {t("host_insights_lp_similar_policies_prefix", "Similar listings:")}{" "}
              {data.cancellationComparison.comparablePolicies.map((item) => `${item.policy} (${item.count})`).join(" · ")}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-zinc-100 bg-zinc-50 p-4">
      <p className="text-[11px] font-normal text-zinc-500">{label}</p>
      <p className="mt-1 text-lg font-medium text-zinc-950">{value}</p>
    </div>
  );
}
