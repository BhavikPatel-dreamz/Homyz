"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingBreadcrumbs, ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import type { HostEarningsTransactionDetails } from "@/services/payout.service";

interface TransactionDetailClientProps {
  details: HostEarningsTransactionDetails;
  returnTo: string;
}

export function TransactionDetailClient({
  details,
  returnTo,
}: TransactionDetailClientProps) {
  const { t, language } = useLanguage();

  const money = (value: number, currency: string) =>
    new Intl.NumberFormat(language, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(value / 100);

  const date = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat(language, {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(new Date(value))
      : t("host_tx_not_available", "Not available");

  const formatEnum = (value: string) =>
    value.replaceAll("_", " ").replace(/\bw/g, (letter) => letter.toUpperCase());

  const statusText = (status: string) => {
    switch (status) {
      case "SCHEDULED":
        return t("host_tx_status_scheduled", "Scheduled");
      case "ELIGIBLE_SETTLEMENT":
        return t("host_tx_status_ready_settlement", "Ready for settlement");
      case "PROCESSING":
        return t("host_tx_status_processing", "Processing");
      case "PAID":
        return t("host_tx_status_paid", "Paid");
      case "ON_HOLD":
        return t("host_tx_status_on_hold", "On hold");
      case "FAILED":
        return t("host_tx_status_failed", "Failed");
      case "SUCCEEDED":
        return t("host_tx_status_succeeded", "Succeeded");
      case "PENDING":
        return t("messages_badge_pending", "Pending");
      default:
        return formatEnum(status);
    }
  };

  const currency = details.breakdown.currency;
  const rows = [
    [
      t("host_tx_nightly_accommodation", "Nightly accommodation"),
      details.breakdown.accommodationSubtotal,
    ],
    [t("host_tax_cleaning_fee", "Cleaning fee"), details.breakdown.cleaningFee],
    [
      t("host_report_field_extra_guest", "Additional guest fee"),
      details.breakdown.extraGuestFee,
    ],
    [t("host_tax_pet_fee", "Pet fee"), details.breakdown.petFee],
  ] as const;

  return (
    <div className="space-y-6">
      <HostReportingNav activeSection="transactions" currency={currency} />
      <ReportingBreadcrumbs
        items={[
          { label: t("host_nav_earnings", "Earnings"), href: "/host/earnings" },
          { label: t("host_nav_transactions", "Transactions"), href: returnTo },
          { label: details.reservation.listingTitle },
        ]}
      />
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 sm:p-7">
      <Link
        href={returnTo}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#727272] hover:text-[#1F1F1F]"
      >
        <ReportingNavigationArrow direction="left" />
        <span>{withoutNavigationArrow(t("host_tx_back_to_transactions", "Back to transactions"))}</span>
      </Link>
      <header className="mt-6 border-b border-zinc-200 pb-6">
        <p className="text-sm text-zinc-600">
          {t("host_tx_details_eyebrow", "Transaction details")}
        </p>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h1 className="text-3xl font-medium">
              {money(details.transaction.netPayout, currency)}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">
              {statusText(details.payout.status)} ·{" "}
              {details.payout.reference ||
                t("host_tx_no_settlement_ref", "No settlement reference recorded")}
            </p>
          </div>
          <span className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium">
            {statusText(details.payout.status)}
          </span>
        </div>
      </header>

      {!details.breakdown.snapshotAvailable && (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {t(
            "host_tx_legacy_snapshot_warning",
            "This legacy reservation has no immutable payout snapshot. Unsupported breakdown values are unavailable.",
          )}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-8">
          <section>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-xl font-medium">
                {t("host_earnings_th_reservation", "Reservation")}
              </h2>
              <Link
                href={"/host/bookings/" + details.reservation.id}
                className="text-sm font-medium underline underline-offset-4 hover:text-[#727272] text-[#1f1f1f]"
              >
                {t("host_tx_view_reservation", "View reservation")}
              </Link>
            </div>
            <div className="mt-4 rounded-2xl border border-zinc-200 p-5">
              <p className="font-medium">{details.reservation.listingTitle}</p>
              <p className="mt-1 text-sm text-zinc-600">
                {t(
                  "host_tx_confirmation_guest",
                  {
                    code: details.reservation.confirmationCode.slice(0, 12),
                    guest: details.reservation.guestName,
                  },
                  "Confirmation {code} · {guest}",
                )}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                <p>
                  <span className="block text-zinc-500">
                    {t("host_tx_checkin", "Check-in")}
                  </span>
                  {date(details.reservation.startDate)}
                </p>
                <p>
                  <span className="block text-zinc-500">
                    {t("host_tx_checkout", "Check-out")}
                  </span>
                  {date(details.reservation.endDate)}
                </p>
                <p>
                  <span className="block text-zinc-500">
                    {t("host_tx_stay", "Stay")}
                  </span>
                  {details.reservation.nights}{" "}
                  {details.reservation.nights === 1
                    ? t("host_dash_night_singular", "night")
                    : t("host_dash_night_plural", "nights")}{" "}
                  · {details.reservation.guests}{" "}
                  {details.reservation.guests === 1
                    ? t("host_dash_guest_singular", "guest")
                    : t("host_dash_guest_plural", "guests")}
                </p>
                <p>
                  <span className="block text-zinc-500">
                    {t("host_tx_reservation_total", "Reservation total")}
                  </span>
                  {details.reservation.reservationTotal === null
                    ? t("host_dash_status_unavailable", "Unavailable")
                    : money(details.reservation.reservationTotal, currency)}
                </p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-xl font-medium">
              {t("host_tx_earnings_breakdown", "Earnings breakdown")}
            </h2>
            <div className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200 text-sm">
              {rows.map(([name, value]) => (
                <div key={name} className="flex justify-between py-3">
                  <span className="text-zinc-600">{name}</span>
                  <span>
                    {value === null
                      ? t("host_dash_status_unavailable", "Unavailable")
                      : money(value, currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between py-3 font-medium">
                <span>
                  {t("host_tx_gross_reservation_earnings", "Gross reservation earnings")}
                </span>
                <span>{money(details.breakdown.grossReservationEarnings, currency)}</span>
              </div>
              <div className="flex justify-between py-3 text-rose-700">
                <span>{t("host_dash_fee_service", "Host service fee")}</span>
                <span>−{money(details.breakdown.hostServiceFee, currency)}</span>
              </div>
              <div className="flex justify-between py-3 text-emerald-700">
                <span>{t("host_earnings_taxes_collected_host", "Host-collected taxes (for remittance)")}</span>
                <span>+{money(details.breakdown.taxesWithheld, currency)}</span>
              </div>
              <div className="flex justify-between py-3">
                <span>{t("host_report_field_adjustments", "Recorded adjustments")}</span>
                <span>
                  {details.breakdown.recordedAdjustments < 0 ? "−" : ""}
                  {money(Math.abs(details.breakdown.recordedAdjustments), currency)}
                </span>
              </div>
              <div className="flex justify-between py-4 text-base font-medium">
                <span>{t("host_tx_net_host_earnings", "Net host earnings")}</span>
                <span>{money(details.breakdown.netHostEarnings, currency)}</span>
              </div>
            </div>
          </section>

          {(details.refunds.length > 0 || details.adjustments.length > 0) && (
            <section>
              <h2 className="text-xl font-medium">
                {t("host_tx_refunds_adjustments", "Refunds and adjustments")}
              </h2>
              <div className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200">
                {details.refunds.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {t(
                          "host_tx_refund_status",
                          { status: statusText(item.status) },
                          "Refund · {status}",
                        )}
                      </p>
                      <p className="mt-1 text-zinc-600">
                        {item.reason ||
                          t("host_tx_no_reason_recorded", "No reason recorded")}{" "}
                        · {date(item.succeededAt || item.processedAt || item.createdAt)}
                      </p>
                    </div>
                    <span>{money(item.amount, item.currency)}</span>
                  </div>
                ))}
                {details.adjustments.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{formatEnum(item.type)}</p>
                      <p className="mt-1 text-zinc-600">
                        {item.reason} · {date(item.deductedAt || item.createdAt)}
                      </p>
                    </div>
                    <span>
                      {item.amount < 0 ? "−" : ""}
                      {money(Math.abs(item.amount), item.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-xl font-medium">
              {t("host_tx_payout_history", "Payout history")}
            </h2>
            <ol className="mt-4 border-l border-zinc-200 pl-5">
              {details.timeline.map((event) => (
                <li
                  key={event.id}
                  className="relative pb-5 text-sm last:pb-0"
                >
                  <span
                    className={
                      "absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full " +
                      (event.state === "attention"
                        ? "bg-amber-500"
                        : event.state === "pending"
                          ? "bg-zinc-300"
                          : "bg-zinc-900")
                    }
                  />
                  <p className="font-medium">{event.label}</p>
                  <p className="mt-1 text-zinc-600">
                    {date(event.at)}
                    {event.detail ? " · " + event.detail : ""}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="h-fit rounded-2xl border border-zinc-200 p-5">
          <h2 className="text-lg font-medium">
            {t("host_tx_payout_information", "Payout information")}
          </h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div>
              <dt className="text-zinc-500">
                {t("host_report_field_payout_amount", "Payout amount")}
              </dt>
              <dd className="mt-1 font-medium">
                {money(details.breakdown.payoutAmount, currency)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">
                {t("host_tx_expected_payout_date", "Expected payout date")}
              </dt>
              <dd className="mt-1">{date(details.payout.scheduledFor)}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">
                {t("host_tx_paid_date", "Paid date")}
              </dt>
              <dd className="mt-1">{date(details.payout.executedAt)}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">
                {t("host_dash_payment_method", "Payout method")}
              </dt>
              <dd className="mt-1">
                {details.payout.methodMasked ||
                  t("host_tx_no_payout_method", "No payout method recorded")}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">
                {t("host_tx_reference", "Reference")}
              </dt>
              <dd className="mt-1 break-all">
                {details.payout.reference ||
                  t("host_tx_not_available", "Not available")}
              </dd>
            </div>
            {details.payout.holdReason && (
              <div>
                <dt className="text-zinc-500">
                  {t("host_tx_hold_reason", "Hold reason")}
                </dt>
                <dd className="mt-1 text-amber-800">{details.payout.holdReason}</dd>
              </div>
            )}
            {details.payout.failureReason && (
              <div>
                <dt className="text-zinc-500">
                  {t("host_tx_failure_reason", "Failure reason")}
                </dt>
                <dd className="mt-1 text-rose-800">
                  {details.payout.failureReason}
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </div>
      </div>
    </div>
  );
}
