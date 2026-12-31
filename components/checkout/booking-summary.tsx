"use client";

import { memo, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { isNextImageOptimizable } from "@/lib/media/next-image-safety";
import {
  formatCheckoutDateRange,
  formatCheckoutGuests,
  getCheckoutPriceRows,
  type CheckoutPriceRow,
  type CheckoutSummaryQuote,
} from "@/lib/booking/checkout-summary";

type BookingSummaryState = {
  property: {
    title: string;
    imageUrl: string | null;
    fallbackImages?: string[];
    rating: number | null;
    reviewsCount: number;
    isGuestFavorite: boolean;
  };
  stay: {
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    infants: number;
    pets: number;
  };
  pricing: {
    status: "loading" | "success" | "error";
    quote: CheckoutSummaryQuote | null;
    error: string | null;
  };
  displayCurrency: string;
};

type BookingSummaryActions = {
  formatMoney: (amount: number, fractionDigits?: number) => string;
  onChangeDates: () => void;
  onChangeGuests: () => void;
  onRetryPricing: () => void;
  onOpenPolicy: () => void;
};

type BookingSummaryProps = {
  state: BookingSummaryState;
  actions: BookingSummaryActions;
  isBreakdownOpen: boolean;
  onBreakdownOpenChange: (open: boolean) => void;
  cancellationCutoff: string;
  coupon: {
    code: string;
    appliedCode: string | null;
    campaignName?: string | null;
    savingsAmount?: number | null;
    isApplying: boolean;
    error: string | null;
    notice: string | null;
    onCodeChange: (value: string) => void;
    onApply: () => void;
    onRemove: () => void;
  };
};

function SummaryImage({
  src,
  fallbackImages = [],
  title,
}: {
  src: string | null;
  fallbackImages?: string[];
  title: string;
}) {
  const { t } = useLanguage();
  const candidates = [src, ...fallbackImages].filter(
    (url, index, list): url is string => Boolean(url) && list.indexOf(url) === index,
  );
  const [candidateIndex, setCandidateIndex] = useState(0);
  const currentSrc = candidates[candidateIndex] ?? null;

  return (
    <div className="relative h-24 w-28 shrink-0 overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-100 sm:h-28 sm:w-32">
      {currentSrc ? (
        <Image
          key={currentSrc}
          src={currentSrc}
          alt={title}
          fill
          sizes="128px"
          unoptimized={!isNextImageOptimizable(currentSrc)}
          className="object-cover"
          onError={() => setCandidateIndex((idx) => idx + 1)}
        />
      ) : (
        <div
          className="flex size-full flex-col items-center justify-center gap-1 bg-zinc-50 px-2 text-center text-[11px] font-medium text-zinc-400"
          role="img"
          aria-label={t("book_image_unavailable_aria", { title }, "{title} image unavailable")}
        >
          <span aria-hidden="true" className="text-lg">🏡</span>
          <span>{t("book_no_image", "No image")}</span>
        </div>
      )}
    </div>
  );
}

function PriceRows({
  rows,
  formatMoney,
}: {
  rows: CheckoutPriceRow[];
  formatMoney: BookingSummaryActions["formatMoney"];
}) {
  const { currency: displayCurrency } = useCurrency();
  const { t } = useLanguage();
  return (
    <dl className="space-y-2.5">
      {rows.map((row) => {
        const label = row.unitPrice !== undefined && row.units !== undefined
          ? `${formatMoney(row.unitPrice)} × ${row.units} ${row.units === 1 ? t("book_night", "night") : t("book_nights", "nights")}`
          : row.label;
        return (
          <div key={row.id} className="flex items-start justify-between gap-4 text-sm">
            <dt className="text-zinc-600">{label}</dt>
            <dd className={`shrink-0 font-medium tabular-nums ${row.subtract ? "text-emerald-700" : "text-zinc-900"}`}>
              {row.subtract ? "−" : ""}{formatMoney(row.amount, 2)}
            </dd>
          </div>
        );
      })}
      <div className="sr-only">{t("book_price_currency_sr", { currency: displayCurrency }, "Price currency: {currency}")}</div>
    </dl>
  );
}

export const BookingSummary = memo(function BookingSummary({
  state,
  actions,
  isBreakdownOpen,
  onBreakdownOpenChange,
  cancellationCutoff,
  coupon,
}: BookingSummaryProps) {
  const { t } = useLanguage();
  const breakdownTriggerRef = useRef<HTMLButtonElement>(null);
  const breakdownCloseRef = useRef<HTMLButtonElement>(null);
  const { property, stay, pricing, displayCurrency } = state;
  const summaryRows = pricing.quote ? getCheckoutPriceRows(pricing.quote) : [];
  const breakdownRows = pricing.quote ? getCheckoutPriceRows(pricing.quote, { itemizeTaxes: true }) : [];
  const reviewLabel = property.reviewsCount === 1
    ? `1 ${t("book_review", "review")}`
    : `${property.reviewsCount} ${t("book_reviews", "reviews")}`;

  useEffect(() => {
    if (!isBreakdownOpen) return;
    window.requestAnimationFrame(() => breakdownCloseRef.current?.focus());
  }, [isBreakdownOpen]);

  const closeBreakdown = () => {
    onBreakdownOpenChange(false);
    window.requestAnimationFrame(() => breakdownTriggerRef.current?.focus());
  };

  const isNonRefundable = Boolean(
    pricing.quote?.isNonRefundable || pricing.quote?.rateType === "NON_REFUNDABLE",
  );

  return (
    <>
      <aside
        aria-label={t("book_summary_title", "Booking summary")}
        className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-[0_6px_20px_rgba(0,0,0,0.06)] sm:p-6"
      >
        {/* Compact Airbnb-style horizontal property header */}
        <section aria-labelledby="booking-summary-property" className="flex items-start gap-4 border-b border-zinc-200 pb-5">
          <SummaryImage
            src={property.imageUrl}
            fallbackImages={property.fallbackImages}
            title={property.title}
          />
          <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
            {property.isGuestFavorite && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/70 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                <span aria-hidden="true">✦</span> {t("book_guest_favorite", "Guest favorite")}
              </span>
            )}
            <h2 id="booking-summary-property" className="text-base font-medium leading-snug text-[#1f1f1f] line-clamp-2">
              {property.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600">
              {property.rating !== null && property.reviewsCount > 0 ? (
                <span
                  className="inline-flex items-center gap-1 font-medium text-[#1f1f1f]"
                  aria-label={t("book_rating_aria", { rating: property.rating.toFixed(2), reviews: reviewLabel }, "{rating} out of 5, {reviews}")}
                >
                  <Image src="/images/icons/star-fill.svg" alt="" aria-hidden="true" width={13} height={13} />
                  {property.rating.toFixed(2)}
                  <span className="font-normal text-zinc-500">({reviewLabel})</span>
                </span>
              ) : (
                <span className="text-zinc-500">{reviewLabel}</span>
              )}
            </div>
          </div>
        </section>

        {/* Cancellation Policy */}
        <section className="border-b border-zinc-200 py-4" aria-labelledby="booking-summary-cancellation">
          <h3 id="booking-summary-cancellation" className="text-sm font-medium text-[#1f1f1f]">
            {isNonRefundable
              ? t("book_non_refundable_rate", "Non-refundable rate")
              : t("book_free_cancellation", "Free cancellation")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-600">
            {isNonRefundable ? (
              <>
                {t("book_non_refundable_desc", "This booking uses the non-refundable rate. If you cancel, you will not receive a refund.")}{" "}
                <button
                  type="button"
                  onClick={actions.onOpenPolicy}
                  className="font-medium text-[#1f1f1f] underline underline-offset-2 hover:text-zinc-600 cursor-pointer"
                >
                  {t("book_full_policy", "Full policy")}
                </button>
              </>
            ) : (
              <>
                {t("book_free_cancellation_desc", { cutoff: cancellationCutoff }, `Cancel before ${cancellationCutoff} for a full refund.`)}{" "}
                <button
                  type="button"
                  onClick={actions.onOpenPolicy}
                  className="font-medium text-[#1f1f1f] underline underline-offset-2 hover:text-zinc-600 cursor-pointer"
                >
                  {t("book_full_policy", "Full policy")}
                </button>
              </>
            )}
          </p>
        </section>

        {/* Dates */}
        <section className="flex items-center justify-between gap-4 border-b border-zinc-200 py-4" aria-labelledby="booking-summary-dates">
          <div>
            <h3 id="booking-summary-dates" className="text-sm font-medium text-[#1f1f1f]">{t("book_dates", "Dates")}</h3>
            <p className="mt-0.5 text-xs text-zinc-600">{formatCheckoutDateRange(stay.checkIn, stay.checkOut)}</p>
          </div>
          <button
            type="button"
            onClick={actions.onChangeDates}
            aria-label={t("book_change_dates_aria", { dates: formatCheckoutDateRange(stay.checkIn, stay.checkOut) }, "Change dates, currently {dates}")}
            className="motion-press inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-[#1f1f1f] hover:border-[#1f1f1f] hover:bg-[#1f1f1f] hover:text-white cursor-pointer"
          >
            {t("book_change", "Change")}
          </button>
        </section>

        {/* Guests */}
        <section className="flex items-center justify-between gap-4 border-b border-zinc-200 py-4" aria-labelledby="booking-summary-guests">
          <div>
            <h3 id="booking-summary-guests" className="text-sm font-medium text-[#1f1f1f]">{t("book_guests", "Guests")}</h3>
            <p className="mt-0.5 text-xs text-zinc-600">{formatCheckoutGuests(stay)}</p>
          </div>
          <button
            type="button"
            onClick={actions.onChangeGuests}
            aria-label={t("book_change_guests_aria", { guests: formatCheckoutGuests(stay) }, "Change guests, currently {guests}")}
            className="motion-press inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-[#1f1f1f] hover:border-[#1f1f1f] hover:bg-[#1f1f1f] hover:text-white cursor-pointer"
          >
            {t("book_change", "Change")}
          </button>
        </section>

        {/* Coupon Code */}
        <section className="border-b border-zinc-200 py-4" aria-labelledby="booking-summary-coupon">
          <h3 id="booking-summary-coupon" className="text-sm font-medium text-[#1f1f1f]">
            {t("book_coupon_code", "Coupon code")}
          </h3>
          {coupon.appliedCode ? (
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div>
                <span>
                  <span className="font-medium">{coupon.appliedCode}</span>{" "}
                  {t("book_coupon_applied_suffix", "applied successfully")}
                </span>
                {coupon.campaignName && <p className="mt-0.5 text-[11px] text-emerald-800">{coupon.campaignName}</p>}
                {typeof coupon.savingsAmount === "number" && coupon.savingsAmount > 0 && (
                  <p className="mt-0.5 text-[11px] text-emerald-800">
                    {t("book_coupon_saved", { amount: actions.formatMoney(coupon.savingsAmount, 2) }, "You saved {amount}.")}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={coupon.onRemove}
                disabled={coupon.isApplying}
                className="motion-press h-8 rounded-full border border-emerald-700 px-3 text-xs font-medium hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
              >
                {t("book_coupon_remove", "Remove")}
              </button>
            </div>
          ) : (
            <div className="mt-2.5 flex gap-2">
              <input
                id="checkout-coupon-code"
                value={coupon.code}
                onChange={(event) => coupon.onCodeChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    coupon.onApply();
                  }
                }}
                disabled={coupon.isApplying}
                placeholder={t("book_coupon_placeholder", "Enter code")}
                autoCapitalize="characters"
                className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-300 bg-zinc-50/50 px-3 text-xs uppercase text-[#1f1f1f] placeholder:normal-case placeholder:text-zinc-400 focus:border-[#1f1f1f] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1f1f1f]/10 disabled:bg-zinc-50"
              />
              <button
                type="button"
                onClick={coupon.onApply}
                disabled={coupon.isApplying || !coupon.code.trim()}
                className="motion-press h-10 shrink-0 rounded-full border border-[#1f1f1f] bg-white px-4 text-xs font-medium text-[#1f1f1f] hover:bg-[#1f1f1f] hover:text-white disabled:cursor-not-allowed disabled:border-zinc-200 disabled:text-zinc-400 disabled:hover:bg-white cursor-pointer"
              >
                {coupon.isApplying ? t("book_coupon_applying", "Applying…") : t("book_coupon_apply", "Apply")}
              </button>
            </div>
          )}
          {coupon.error && (
            <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
              {coupon.error}
            </p>
          )}
          {!coupon.error && coupon.notice && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700">
              {coupon.notice}
            </p>
          )}
        </section>

        {/* Price Details */}
        <section className="border-b border-zinc-200 py-4" aria-labelledby="booking-summary-price">
          <h3 id="booking-summary-price" className="mb-3 text-sm font-medium text-[#1f1f1f]">
            {t("book_price_details", "Price details")}
          </h3>
          {pricing.status === "error" || (!pricing.quote && pricing.status !== "loading") ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              <p>{pricing.error || t("book_price_error", "We couldn't update your price.")}</p>
              <button
                type="button"
                onClick={actions.onRetryPricing}
                className="mt-2 h-8 rounded-full border border-rose-400 px-3.5 font-medium hover:bg-rose-100 cursor-pointer"
              >
                {t("book_try_again", "Try again")}
              </button>
            </div>
          ) : !pricing.quote ? (
            <div className="space-y-2 animate-pulse" aria-live="polite">
              <div className="h-4 w-3/4 rounded bg-zinc-100" />
              <div className="h-4 w-2/3 rounded bg-zinc-100" />
              <span className="sr-only">{t("book_price_updating", "Updating price…")}</span>
            </div>
          ) : (
            <div className={pricing.status === "loading" ? "opacity-60 transition-opacity" : ""}>
              <PriceRows rows={summaryRows} formatMoney={actions.formatMoney} />
              {pricing.status === "loading" && (
                <p className="mt-2 text-xs text-zinc-500" aria-live="polite">
                  {t("book_price_updating", "Updating price…")}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Total */}
        <div className="flex items-center justify-between pt-4">
          <span className="text-sm font-medium text-[#1f1f1f]">
            {t("book_total", { currency: displayCurrency }, `Total (${displayCurrency})`)}
          </span>
          <span className="text-base font-medium text-[#1f1f1f] tabular-nums" aria-live="polite">
            {pricing.quote ? actions.formatMoney(pricing.quote.guestTotal, 2) : t("book_unavailable", "Unavailable")}
          </span>
        </div>

        <button
          ref={breakdownTriggerRef}
          type="button"
          onClick={() => onBreakdownOpenChange(true)}
          disabled={!pricing.quote || pricing.status !== "success"}
          aria-expanded={isBreakdownOpen}
          aria-controls="checkout-price-breakdown"
          className="mt-2.5 text-start text-xs font-medium text-zinc-700 underline underline-offset-2 transition-colors hover:text-[#1f1f1f] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          {t("book_price_breakdown", "Price breakdown")}
        </button>
      </aside>

      {isBreakdownOpen && pricing.quote && (
        <ModalOverlay
          className="fixed inset-0 z-999 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={closeBreakdown}
        >
          <section
            id="checkout-price-breakdown"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-price-breakdown-title"
            className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeBreakdown();
            }}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
              <h2 id="checkout-price-breakdown-title" className="text-base font-medium text-[#1f1f1f]">
                {t("book_price_breakdown", "Price breakdown")}
              </h2>
              <button
                ref={breakdownCloseRef}
                type="button"
                onClick={closeBreakdown}
                aria-label={t("book_close_price_breakdown", "Close price breakdown")}
                className="flex size-8 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-[#1f1f1f] cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="py-5">
              <PriceRows rows={breakdownRows} formatMoney={actions.formatMoney} />
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 pt-4 text-sm font-medium text-[#1f1f1f]">
              <span>{t("book_total", { currency: displayCurrency }, `Total (${displayCurrency})`)}</span>
              <span className="tabular-nums">{actions.formatMoney(pricing.quote.guestTotal, 2)}</span>
            </div>
          </section>
        </ModalOverlay>
      )}
    </>
  );
});
