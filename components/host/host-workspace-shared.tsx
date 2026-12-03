"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { CloseButton } from "@/components/ui/close-button";
import { ReceiptModal } from "@/components/dashboard/trip-modals";
import type { ListingDTO } from "@/services/mappers";
import { resolvePropertyCurrency } from "@/lib/currency";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  bookingDateKey,
  differenceInBookingNights,
  formatBookingDate,
} from "@/lib/booking/booking-date";
import { getAuthoritativePriceBreakdown } from "@/lib/booking/booking-price";
import { formatTime12h } from "@/lib/booking/booking-time";

type HostPriceBreakdown = {
  nightlySubtotal?: number;
  discountAmount?: number;
  extraGuestFee?: number;
  petFee?: number;
  cleaningFee?: number;
  hostServiceFeePercentage?: number;
  hostServiceFee?: number;
  taxTotal?: number;
  guestTotal?: number;
  rateType?: string;
  paymentMode?: string;
  paymentStatus?: string;
  cancellationPolicySnapshot?: string;
  cancellation?: {
    cancelledBy?: string;
    reason?: string | null;
    guestRefundAmount?: number;
  };
  breakdown?: Array<{ price?: number }>;
  taxes?: Array<{
    taxName?: string;
    taxAmount?: number;
    exemptionApplied?: boolean;
    exemptionReason?: string;
  }>;
  automaticDiscount?: { label?: string } | null;
  selectedDiscount?: { label?: string } | null;
  appliedDiscount?: { name?: string } | null;
  nonRefundable?: { amount?: number } | null;
  nonRefundableDiscount?: { amount?: number } | null;
  campaignFinancial?: {
    fundingSource?: "HOMYZ" | "HOST" | "SHARED";
    campaignDiscountAmount?: number;
    hostContributionAmount?: number;
    homyzContributionAmount?: number;
  } | null;
  payoutBreakdown?: {
    accommodationSubtotal?: number;
    extraGuestFee?: number;
    petFee?: number;
    cleaningFee?: number;
    taxesCollectedForHost?: number;
    taxesRemittedByPlatform?: number;
    platformServiceFee?: number;
    hostServiceFee?: number;
    netHostPayout?: number;
  };
};

export type ReservationReviewSummary = {
  direction: "GUEST_TO_PROPERTY" | "HOST_TO_GUEST";
  status: string;
  rating: number;
  cleanlinessRating: number | null;
  accuracyRating: number | null;
  checkInRating: number | null;
  communicationRating: number | null;
  locationRating: number | null;
  valueRating: number | null;
  houseRulesRating: number | null;
  comment: string;
  recommendGuest: boolean | null;
};

export type HostReservation = {
  id: string;
  listingId: string;
  status: string;
  startDate: string;
  endDate: string;
  propertyTimeZone?: string;
  checkInTime?: string;
  checkInEndTime?: string;
  checkOutTime?: string;
  createdAt: string;
  guestName: string;
  guestId?: string;
  guestImage: string | null;
  guestEmail?: string | null;
  guestCreatedAt?: string | null;
  conversationId?: string | null;
  guests?: number;
  totalPrice?: number | null;
  nightlyPrice?: number | null;
  cleaningFee?: number | null;
  currency?: string;
  priceBreakdown?: HostPriceBreakdown;
  cancellationPolicy?: string | null;
  isNonRefundable?: boolean;
  hostReviewStatus?: string | null;
  hostReview?: ReservationReviewSummary | null;
  guestReview?: ReservationReviewSummary | null;
  listing?: {
    id: string;
    title: string;
    city: string;
    district: string | null;
    country: string;
    photos: string[];
    checkInStart?: string | null;
    checkInEnd?: string | null;
    checkOutTime?: string | null;
    price?: number;
  };
};
export type HostWorkspaceProps = {
  listings: ListingDTO[];
  bookings: HostReservation[];
  total?: number;
  totalCount?: number;
  pendingRequestCount?: number;
  page?: number;
  totalPages?: number;
};
export const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const shortDate = (date: string) =>
  formatBookingDate(date, { locale: "en-GB" });

export function PropertyPhoto({
  listing,
  className = "",
}: {
  listing: ListingDTO;
  className?: string;
}) {
  const { t } = useLanguage();
  // Uploaded property images may come from any configured storage provider.
  return listing.photos[0] ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={listing.photos[0]}
      alt={listing.title}
      className={`object-cover ${className}`}
    />
  ) : (
    <span
      className={`flex items-center justify-center bg-zinc-100 text-[#727272] ${className}`}
      aria-label={t("listing_gallery_no_photos", "No property photo")}
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
      >
        <path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-8h6v8" />
      </svg>
    </span>
  );
}

export function WorkspaceDialog({
  title,
  children,
  onClose,
  dark = false,
  maxWidth = "max-w-md",
  variant = "default",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  dark?: boolean;
  maxWidth?: string;
  variant?: "default" | "listing-filter" | "reservation-details" | "calendar-management";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    node?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key !== "Tab" || !node) return;
      const elements = Array.from(
        node.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length);
      const first = elements[0],
        last = elements.at(-1);
      if (!first) {
        event.preventDefault();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === node)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === node)
      ) {
        event.preventDefault();
        first.focus();
      }
    }
    node?.addEventListener("keydown", handleKey);
    return () => {
      node?.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, []);
  return (
    <ModalOverlay
      className={`fixed inset-0 z-[100] flex ${dark || variant === "calendar-management" ? "items-end sm:items-center" : variant === "listing-filter" || variant === "reservation-details" ? "items-stretch sm:items-center" : "items-center"} justify-center ${variant === "listing-filter" ? "bg-black/30 p-0 sm:p-6 backdrop-blur-xs" : variant === "reservation-details" ? "bg-black/30 p-0 backdrop-blur-xs sm:p-4" : variant === "calendar-management" ? "bg-black/40 p-0 backdrop-blur-xs sm:p-4" : "bg-black/30 p-4 backdrop-blur-xs"}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${variant === "listing-filter" ? "h-dvh max-h-dvh rounded-none p-5 shadow-[0_2px_6px_rgba(0,0,0,0.25)] sm:h-auto sm:max-h-[calc(100dvh-48px)] sm:rounded-[20px] sm:p-6" : variant === "reservation-details" ? "flex h-dvh max-h-dvh flex-col overflow-hidden shadow-2xl sm:h-auto sm:max-h-[88dvh] sm:rounded-[20px]" : variant === "calendar-management" ? "flex h-auto min-h-[min(320px,calc(100dvh-120px))] max-h-[calc(100dvh-env(safe-area-inset-top))] flex-col overflow-hidden rounded-t-[22px] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-h-[88dvh] sm:rounded-[20px] sm:p-6" : "max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl p-6 shadow-2xl"} w-full min-w-0 ${maxWidth} outline-none ${dark ? "bg-[#1F1F1F] text-white" : "bg-white text-[#1F1F1F]"}`}
      >
        <div
          className={`flex items-center justify-between gap-3 border-b ${variant === "calendar-management" ? "mb-3 shrink-0 border-white/15 pb-3" : "border-zinc-300"} ${variant === "listing-filter" ? "mb-3 pb-2 sm:mb-5 sm:pb-2" : variant === "reservation-details" ? "z-10 shrink-0 bg-white px-5 py-2.5 sm:px-6 sm:py-3 dark:bg-[#1F1F1F]" : variant === "calendar-management" ? "" : "mb-2 pb-1"}`}
        >
          <h2
            id={titleId}
            className={
              variant === "listing-filter"
                ? "text-xl font-medium leading-7 sm:font-medium"
                : "text-xl font-medium tracking-tight"
            }
          >
            {title}
          </h2>
          <CloseButton
            onClick={onClose}
            className={dark ? "text-white hover:bg-white/10" : ""}
          />
        </div>
        {variant === "reservation-details" ? (
          <div className="visible-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6">
            {children}
          </div>
        ) : variant === "calendar-management" ? (
          <div className="visible-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </ModalOverlay>
  );
}

export function ReservationDetails({
  booking,
  listing,
  onClose,
  onMoney,
}: {
  booking: HostReservation;
  listing: ListingDTO;
  onClose: () => void;
  onMoney?: () => void;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [showInvoice, setShowInvoice] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const sourceCurrency =
    booking.currency || resolvePropertyCurrency(listing);
  const pb = booking.priceBreakdown;
  const pricing = getAuthoritativePriceBreakdown({
    startDate: booking.startDate,
    endDate: booking.endDate,
    totalPrice: booking.totalPrice,
    nightlyPrice: booking.nightlyPrice,
    cleaningFee: booking.cleaningFee,
    currency: sourceCurrency,
    priceBreakdown: pb,
    cancellationPolicy: booking.cancellationPolicy,
    isNonRefundable: booking.isNonRefundable,
  });
  const nights = pricing.nights;
  const guestCount = booking.guests || 1;
  const hasVaryingRates =
    new Set(pricing.nightlyBreakdown?.map((night) => night.rate) ?? []).size >
    1;
  const hasNonRefundableDiscount =
    booking.isNonRefundable || pb?.rateType === "NON_REFUNDABLE";
  const discountLabel =
    pricing.automaticDiscount?.label ??
    (hasNonRefundableDiscount
      ? t("host_cal_res_discount_non_ref", "Non-refundable discount")
      : t("host_cal_res_discount_auto", "Discount"));
  const cancellationPolicyLabel = hasNonRefundableDiscount
    ? t("booking_details_non_refundable", "Non-refundable")
    : pricing.cancellationPolicySnapshot ||
      booking.cancellationPolicy ||
      listing.cancellationPolicy ||
      t("host_cancellation_policy_flexible", "Flexible");
  const taxItemsMatchTotal =
    pricing.taxes.reduce((sum, tax) => sum + tax.amountMinorUnits, 0) ===
    pricing.taxTotal;
  const status = booking.status.toUpperCase();
  const reviewStatus = booking.hostReviewStatus?.toUpperCase();
  const hasSubmittedReview = Boolean(reviewStatus);
  const canReviewGuest =
    status === "CONFIRMED" &&
    booking.endDate <= bookingDateKey(new Date()) &&
    !hasSubmittedReview;
  const submittedReviewLabel =
    reviewStatus === "PUBLISHED"
      ? t("host_today_review_submitted", "Review submitted")
      : t("host_today_review_submitted_awaiting", "Review submitted · awaiting guest");
  const statusClasses =
    status === "CONFIRMED"
      ? {
          dot: "bg-emerald-500",
          text: "text-emerald-700 dark:text-emerald-400",
        }
      : status === "PENDING"
        ? { dot: "bg-amber-500", text: "text-amber-800 dark:text-amber-300" }
        : status === "CANCELLED"
          ? { dot: "bg-rose-500", text: "text-rose-700 dark:text-rose-400" }
          : { dot: "bg-zinc-500", text: "text-zinc-700 dark:text-zinc-300" };
  const payout = pb?.payoutBreakdown;
  const campaignFinancial = pb?.campaignFinancial;
  const payoutAccommodation = payout?.accommodationSubtotal ?? 0;
  const payoutPetFee = payout?.petFee ?? 0;
  const payoutCleaningFee = payout?.cleaningFee ?? pricing.cleaningFee;
  const payoutHostTax = payout?.taxesCollectedForHost ?? 0;
  const payoutServiceFee =
    payout?.platformServiceFee ?? payout?.hostServiceFee ?? 0;
  const payoutTotal = payout?.netHostPayout;
  const payoutKnownTotal =
    payoutAccommodation +
    payoutPetFee +
    payoutCleaningFee +
    pricing.extraGuestFee +
    payoutHostTax -
    payoutServiceFee;
  const payoutAdjustment =
    typeof payoutTotal === "number" ? payoutTotal - payoutKnownTotal : 0;

  const hostServiceFeeAmount =
    pb?.hostServiceFee ??
    pb?.payoutBreakdown?.platformServiceFee ??
    pb?.payoutBreakdown?.hostServiceFee ??
    0;
  const isPlatformServiceFee =
    pricing.otherCharges > 0 &&
    (hostServiceFeeAmount === pricing.otherCharges ||
      Math.abs(hostServiceFeeAmount - pricing.otherCharges) <= 1);
  const otherChargeLabel = isPlatformServiceFee
    ? typeof pb?.hostServiceFeePercentage === "number"
      ? `${t("host_cal_res_platform_fee", "Platform service fee")} (${pb.hostServiceFeePercentage}%)`
      : t("host_cal_res_platform_fee", "Platform service fee")
    : pricing.otherCharges > 0
      ? t("host_cal_res_service_fee", "Service fee")
      : t("host_cal_res_price_adjustment", "Pricing adjustment");

  const confirmationCode = booking.id.slice(-8).toUpperCase();
  const handleCopyCode = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(confirmationCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    }
  };

  const messageHref = booking.conversationId
    ? `/host/messages?id=${encodeURIComponent(booking.conversationId)}`
    : "/host/messages";

  return (
    <>
      {!showInvoice && (
        <WorkspaceDialog
          title={t("host_cal_res_modal_title", "Reservation details")}
          onClose={onClose}
          maxWidth="max-w-[580px]"
          variant="reservation-details"
        >
          <div className="space-y-6 text-sm">
            {/* 1. Reservation Summary Card with Distinct Property & Guest Identity */}
            <section
              aria-labelledby="reservation-summary-heading"
              className="rounded-lg bg-[#F3F4F5] shadow-[0px_2px_4px_0px_#00000040] border border-white p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-800/80"
            >
              <h3 id="reservation-summary-heading" className="sr-only">
                {t("host_cal_res_sr_summary", "Reservation summary")}
              </h3>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`size-2 rounded-full ${statusClasses.dot}`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-xs font-medium uppercase tracking-wider ${statusClasses.text}`}
                  >
                    {status.replaceAll("_", " ")}
                  </span>
                </div>
                <span className="text-xs text-[#727272] font-mono">
                  #{confirmationCode}
                </span>
              </div>

              {/* Cancellation Notice Banner */}
              {(booking.status === "CANCELLED" || pb?.cancellation) && (
                <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                  <p className="font-medium text-rose-900 dark:text-rose-100 flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-rose-600 inline-block" />
                    {t("host_cal_res_cancelled_banner", "Reservation Cancelled")}
                  </p>
                  <div className="mt-2 space-y-1 text-xs text-rose-900/90 dark:text-rose-200/90">
                    <p>
                      {t("host_cal_res_cancelled_by", "Cancelled by:")}{" "}
                      <span className="font-medium capitalize">
                        {String(pb?.cancellation?.cancelledBy || t("host_cal_res_guest_default", "Guest")).toLowerCase()}
                      </span>
                    </p>
                    {pb?.cancellation?.reason && (
                      <p>{t("host_cal_res_reason", "Reason:")} {String(pb.cancellation.reason)}</p>
                    )}
                    {typeof pb?.cancellation?.guestRefundAmount === "number" && (
                      <p>
                        {t("host_cal_res_guest_refund", "Guest refund:")} {formatPrice(pb.cancellation.guestRefundAmount, sourceCurrency, 2)}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Property Details */}
              <div className="flex items-start gap-3.5 sm:gap-4">
                <PropertyPhoto
                  listing={listing}
                  className="size-20 shrink-0 rounded-xl border border-zinc-200 object-cover dark:border-zinc-700"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#727272]">
                    {t("host_cal_res_property_label", "Property")}
                  </p>
                  <Link
                    href={`/host/listings/${listing.id}`}
                    className="mt-0.5 block truncate text-base font-medium text-[#1F1F1F] underline-offset-2 hover:underline dark:text-zinc-100"
                  >
                    {listing.title}
                  </Link>
                  <p className="mt-0.5 truncate text-sm text-[#727272]">
                    {[listing.district, listing.city, listing.country]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              </div>

              {/* Explicit Guest & Dates Context */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-200/80 pt-3 text-xs dark:border-zinc-700/80">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#727272]">
                    {t("host_cal_res_guest_label", "Guest")}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {booking.guestName}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#727272]">
                    {t("host_cal_res_dates_label", "Dates")}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#1f1f1f] dark:text-zinc-200">
                    {shortDate(booking.startDate)} – {shortDate(booking.endDate)}
                  </p>
                  <p className="text-xs text-[#727272]">
                    {nights} {nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")} · {guestCount}{" "}
                    {guestCount === 1 ? t("host_dash_guest_singular", "guest") : t("host_dash_guest_plural", "guests")}
                  </p>
                </div>
              </div>
            </section>

            {/* 2. Guest Information Section */}
            <section aria-labelledby="guest-heading">
              <h3
                id="guest-heading"
                className="mb-3 text-base font-medium text-[#1F1F1F] dark:text-zinc-100"
              >
                {t("host_cal_res_guest_label", "Guest")}
              </h3>
              <div className="flex items-center gap-3 rounded-lg shadow-[0px_2px_4px_0px_#00000040] bg-[#F3F4F5] border border-white p-4 dark:border-zinc-700">
                {booking.guestImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={booking.guestImage}
                    alt={booking.guestName}
                    className="size-12 shrink-0 rounded-full border border-zinc-200 object-cover dark:border-zinc-700 text-xs"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-12 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    {booking.guestName[0]?.toUpperCase() || "G"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">
                    {booking.guestName}
                  </p>
                  {booking.guestEmail && (
                    <p className="truncate text-sm text-[#727272] font-normal">
                      {booking.guestEmail}
                    </p>
                  )}
                  {booking.guestCreatedAt && (
                    <p className="mt-1 text-sm text-[#727272]">
                      {t("host_cal_res_member_since", "Member since")}{" "}
                      {new Date(booking.guestCreatedAt).getUTCFullYear()}
                    </p>
                  )}
                </div>
                {booking.guestId && (
                  <Link
                    href={`/users/profile/${booking.guestId}`}
                    className="shrink-0 text-sm font-normal text-[#727272] underline underline-offset-2 hover:text-[#1f1f1f] dark:text-zinc-100"
                  >
                    {t("host_cal_res_view_profile", "View profile")}
                  </Link>
                )}
              </div>
            </section>

            {/* 3. Primary & Secondary Actions */}
            <section aria-label={t("host_cal_res_aria_actions", "Reservation actions")} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href={`/host/bookings/${booking.id}`}
                  className="flex min-h-11 min-w-0 items-center justify-center rounded-full bg-[#FCDF9C] px-3 py-3 text-center text-sm font-medium text-[#1f1f1f] transition-colors duration-300 hover:bg-black hover:text-white dark:bg-zinc-100 dark:text-[#1F1F1F] dark:hover:bg-white"
                >
                  {t("host_cal_res_btn_view_booking", "View booking")}
                </Link>
                <Link
                  href={messageHref}
                  className="flex min-h-11 min-w-0 items-center justify-center rounded-full bg-[#FCDF9C] px-3 py-3 text-center text-sm font-medium text-[#1f1f1f] transition-colors duration-300 hover:bg-black hover:text-white dark:bg-zinc-100 dark:text-[#1F1F1F] dark:hover:bg-white"
                >
                  {t("host_cal_res_btn_message", "Message guest")}
                </Link>
              </div>

              {hasSubmittedReview ? (
                <div className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 text-center text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                  {submittedReviewLabel}
                </div>
              ) : canReviewGuest ? (
                <Link
                  href={`/host/reviews/${booking.id}`}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-4 py-3 text-center text-sm font-medium text-white transition-colors hover:bg-[#FCDF9C] hover:text-[#1f1f1f] dark:bg-white dark:text-[#1F1F1F] dark:hover:bg-zinc-200"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                  {t("host_cal_res_btn_review_guest", "Review guest")}
                </Link>
              ) : null}

              {onMoney && status === "CONFIRMED" && (
                <button
                  type="button"
                  onClick={onMoney}
                  className="min-h-11 w-full rounded-xl border border-[#1F1F1F] px-4 py-3 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#1F1F1F] hover:text-white dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  {t("host_cal_res_btn_money", "Send or request money")}
                </button>
              )}
            </section>

            {(booking.hostReview || booking.guestReview) && (
              <section aria-labelledby="reservation-reviews-heading">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 id="reservation-reviews-heading" className="text-base font-medium text-[#1F1F1F] dark:text-zinc-100">
                      {t("host_about_stat_reviews", "Reviews")}
                    </h3>
                    <p className="mt-0.5 text-sm text-[#727272]">
                      {t("host_cal_res_reviews_desc", "Ratings shared for this reservation")}
                    </p>
                  </div>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[10px] font-medium  text-[#727272] dark:bg-zinc-800 dark:text-zinc-300">
                    {t(
                      "host_cal_res_reviews_count_of",
                      { count: [booking.hostReview, booking.guestReview].filter(Boolean).length },
                      `${[booking.hostReview, booking.guestReview].filter(Boolean).length} of 2`,
                    )}
                  </span>
                </div>
                <div className="space-y-3">
                  {booking.hostReview && (
                    <ReviewRatingSummary
                      review={booking.hostReview}
                      title={t("host_cal_res_your_review_title", "Your review of this guest")}
                      detail={
                        booking.hostReview.status === "PRIVATE"
                          ? t("host_cal_res_review_private_detail", "Private until the guest also submits a review")
                          : t("host_cal_res_review_published_detail", "Published review")
                      }
                    />
                  )}
                  {booking.guestReview && (
                    <ReviewRatingSummary
                      review={booking.guestReview}
                      title={t("host_cal_res_guest_review_title", "Guest’s review of your property")}
                      detail={t("host_cal_res_review_published_detail", "Published review")}
                    />
                  )}
                </div>
              </section>
            )}

            {/* 5. Stay Details */}
            <section aria-labelledby="stay-details-heading">
              <h3
                id="stay-details-heading"
                className="mb-3 text-base font-medium text-[#1F1F1F] dark:text-zinc-100"
              >
                {t("host_cal_res_heading_stay", "Stay details")}
              </h3>
              <dl className="divide-y divide-[#d7d7d7] text-sm dark:divide-zinc-800">
                <DetailRow
                  label={t("host_cal_res_label_guests", "Guests")}
                  value={`${guestCount} ${guestCount === 1 ? t("host_dash_guest_singular", "guest") : t("host_dash_guest_plural", "guests")}`}
                />
                <DetailRow
                  label={t("host_cal_res_label_checkin", "Check-in")}
                  value={`${shortDate(booking.startDate)} · ${formatTime12h(booking.checkInTime ?? listing.checkInStart, "3:00 PM")}`}
                />
                <DetailRow
                  label={t("host_cal_res_label_checkout", "Check-out")}
                  value={`${shortDate(booking.endDate)} · ${formatTime12h(booking.checkOutTime ?? listing.checkOutTime, "11:00 AM")}`}
                />
                <DetailRow
                  label={t("host_cal_res_label_length", "Length of stay")}
                  value={`${nights} ${nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")}`}
                />
                <DetailRow
                  label={t("host_cal_res_label_booking_date", "Booking date")}
                  value={shortDate(booking.createdAt)}
                />
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-[#727272]">{t("host_cal_res_label_code", "Confirmation code")}</dt>
                  <dd className="flex items-center gap-2">
                    <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                      {confirmationCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 cursor-pointer"
                      title={t("host_cal_res_copy_code", "Copy confirmation code")}
                      aria-label={t("host_cal_res_copy_code", "Copy confirmation code")}
                    >
                      {codeCopied ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {t("host_cal_res_copied", "Copied!")}
                        </span>
                      ) : (
                        <span>{t("host_cal_res_copy_btn", "Copy")}</span>
                      )}
                    </button>
                  </dd>
                </div>
                {cancellationPolicyLabel && (
                  <DetailRow
                    label={t("host_cal_res_label_cancellation", "Cancellation policy")}
                    value={cancellationPolicyLabel
                      .replaceAll("_", " ")
                      .toLowerCase()}
                    capitalize
                  />
                )}
              </dl>
              <Link
                href="/host/calendar"
                className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[#1F1F1F] hover:text-[#727272] dark:text-zinc-100"
              >
                <span className="underline underline-offset-2">
                  {t("host_cal_res_view_in_cal", "View in calendar →")}
                </span>
              </Link>
            </section>

            {/* 6. Guest Paid (Authoritative Pricing Breakdown) */}
            <section
              aria-labelledby="guest-paid-heading"
              className="border-t border-zinc-200 pt-5 dark:border-zinc-800"
            >
              <h3
                id="guest-paid-heading"
                className="mb-3 text-base font-medium text-[#1F1F1F] dark:text-zinc-100"
              >
                {t("host_cal_res_heading_guest_paid", "Guest paid")}
              </h3>
              <dl className="space-y-2 text-sm">
                <PriceRow
                  label={
                    hasVaryingRates
                      ? `${nights} ${nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")} · ${t("host_cal_res_varying_rates", "varying rates")}`
                      : `${formatPrice(pricing.nightlyPrice, sourceCurrency, 2)} × ${nights} ${nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")}`
                  }
                  value={formatPrice(
                    pricing.nightlySubtotal,
                    sourceCurrency,
                    2,
                  )}
                />
                {pricing.discountAmount > 0 && (
                  <PriceRow
                    label={discountLabel}
                    value={`− ${formatPrice(pricing.discountAmount, sourceCurrency, 2)}`}
                    tone="discount"
                  />
                )}
                {pricing.extraGuestFee > 0 && (
                  <PriceRow
                    label={t("host_cal_res_extra_guest_fee", "Extra guest fee")}
                    value={formatPrice(
                      pricing.extraGuestFee,
                      sourceCurrency,
                      2,
                    )}
                  />
                )}
                {pricing.petFee > 0 && (
                  <PriceRow
                    label={t("host_cal_res_pet_fee", "Pet fee")}
                    value={formatPrice(pricing.petFee, sourceCurrency, 2)}
                  />
                )}
                {pricing.cleaningFee > 0 && (
                  <PriceRow
                    label={t("host_cal_res_cleaning_fee", "Cleaning fee")}
                    value={formatPrice(pricing.cleaningFee, sourceCurrency, 2)}
                  />
                )}
                {pricing.taxTotal > 0 && taxItemsMatchTotal ? (
                  pricing.taxes.map((tax, index) => (
                    <PriceRow
                      key={`${tax.name}-${index}`}
                      label={`${tax.name}${tax.exemptionApplied && tax.exemptionReason ? ` · ${tax.exemptionReason}` : ""}`}
                      value={formatPrice(
                        tax.amountMinorUnits,
                        sourceCurrency,
                        2,
                      )}
                    />
                  ))
                ) : pricing.taxTotal > 0 ? (
                  <PriceRow
                    label={t("host_cal_res_taxes", "Taxes")}
                    value={formatPrice(pricing.taxTotal, sourceCurrency, 2)}
                  />
                ) : null}
                {pricing.otherCharges !== 0 && (
                  <PriceRow
                    label={otherChargeLabel}
                    value={
                      pricing.otherCharges > 0
                        ? formatPrice(pricing.otherCharges, sourceCurrency, 2)
                        : `− ${formatPrice(Math.abs(pricing.otherCharges), sourceCurrency, 2)}`
                    }
                  />
                )}
                <div className="flex justify-between gap-4 border-t border-zinc-100 pt-2 text-sm font-medium dark:border-zinc-800">
                  <dt>{t("host_cal_res_total_paid_guest", "Total paid by guest")} ({sourceCurrency})</dt>
                  <dd>{formatPrice(pricing.totalPrice, sourceCurrency, 2)}</dd>
                </div>
              </dl>
            </section>

            {/* 6. Host Payout */}
            {payout && typeof payoutTotal === "number" && (
              <section
                aria-labelledby="host-payout-heading"
                className="border-t border-[#d7d7d7] pt-5 dark:border-zinc-800"
              >
                <h3
                  id="host-payout-heading"
                  className="mb-3 text-base font-medium text-[#1F1F1F] dark:text-zinc-100"
                >
                  {t("host_cal_res_heading_payout", "Your payout")}
                </h3>
                <dl className="space-y-2 text-sm">
                  <PriceRow
                    label={t("host_cal_res_accommodation_amt", "Accommodation amount")}
                    value={formatPrice(payoutAccommodation, sourceCurrency, 2)}
                  />
                  {pricing.extraGuestFee > 0 && (
                    <PriceRow
                      label={t("host_cal_res_extra_guest_fee", "Extra guest fee")}
                      value={formatPrice(
                        pricing.extraGuestFee,
                        sourceCurrency,
                        2,
                      )}
                    />
                  )}
                {payoutPetFee > 0 && (
                    <PriceRow
                      label={t("host_cal_res_pet_fee", "Pet fee")}
                      value={formatPrice(payoutPetFee, sourceCurrency, 2)}
                    />
                )}
                {payoutCleaningFee > 0 && (
                  <PriceRow
                    label={t("host_cal_res_cleaning_fee", "Cleaning fee")}
                    value={formatPrice(payoutCleaningFee, sourceCurrency, 2)}
                  />
                )}
                  {payoutHostTax > 0 && (
                    <PriceRow
                      label={t("host_cal_res_taxes_host", "Taxes collected for host")}
                      value={formatPrice(payoutHostTax, sourceCurrency, 2)}
                    />
                  )}
                  {payoutServiceFee > 0 && (
                    <PriceRow
                      label={
                        typeof pb?.hostServiceFeePercentage === "number"
                          ? `${t("host_cal_res_platform_fee", "Platform service fee")} (${pb.hostServiceFeePercentage}%)`
                          : t("host_cal_res_platform_fee", "Platform service fee")
                      }
                      value={`− ${formatPrice(payoutServiceFee, sourceCurrency, 2)}`}
                      tone="fee"
                    />
                  )}
                  {payoutAdjustment !== 0 && (
                    <PriceRow
                      label={t("host_cal_res_payout_adj", "Payout adjustment")}
                      value={
                        payoutAdjustment > 0
                          ? formatPrice(payoutAdjustment, sourceCurrency, 2)
                          : `− ${formatPrice(Math.abs(payoutAdjustment), sourceCurrency, 2)}`
                      }
                    />
                  )}
                  <div className="flex justify-between gap-4 border-t border-zinc-100 pt-2 text-sm font-medium dark:border-zinc-800">
                    <dt>{t("host_cal_res_total_host_payout", "Total host payout")} ({sourceCurrency})</dt>
                    <dd className="text-emerald-700 dark:text-emerald-400 font-medium">
                      {formatPrice(payoutTotal, sourceCurrency, 2)}
                    </dd>
                  </div>
                </dl>
                {(campaignFinancial?.campaignDiscountAmount ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
                    <p>{t("host_cal_res_campaign_discount", "Campaign discount")}: {formatPrice(campaignFinancial!.campaignDiscountAmount!, sourceCurrency, 2)}</p>
                    {(campaignFinancial?.hostContributionAmount ?? 0) > 0 && <p className="mt-1">{t("host_cal_res_campaign_host_funded", "Your campaign contribution")}: {formatPrice(campaignFinancial!.hostContributionAmount!, sourceCurrency, 2)}</p>}
                    {(campaignFinancial?.homyzContributionAmount ?? 0) > 0 && <p className="mt-1">{t("host_cal_res_campaign_homyz_funded", "Homyz campaign subsidy")}: {formatPrice(campaignFinancial!.homyzContributionAmount!, sourceCurrency, 2)}</p>}
                  </div>
                )}
              </section>
            )}

            {/* 7. Documents & Payment Records */}
            <section
              aria-label={t("host_cal_res_aria_docs_payment", "Documents and payment details")}
              className="border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800 space-y-2.5"
            >
              {pricing.taxTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setShowInvoice(true)}
                  className="flex min-h-11 w-full items-center justify-between rounded-full border border-[#1f1f1f] py-3 px-4 text-white bg-[#1f1f1f] hover:bg-[#FCDF9C] hover:text-[#1f1f1f] duration-300 transition-colors group"
                >
                  <span className="text-base font-medium">{t("host_cal_res_view_vat_invoice", "View VAT invoice")}</span>
                  <svg aria-hidden="true" className="size-6 shrink-0" viewBox="0 0 24 24" fill="none">
                    <path d="m9 18 6-6-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}

              {/* Payment Details Summary */}
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/50 text-xs">
                <p className="text-base font-medium text-[#1f1f1f] dark:text-zinc-200 mb-2">
                  {t("host_cal_res_payment_record", "Payment record")}
                </p>
                <div className="space-y-1.5 text-[#1f1f1f] dark:text-zinc-400 text-sm">
                  <div className="flex justify-between">
                    <span>{t("host_cal_res_payment_mode", "Payment mode")}</span>
                    <span className="font-medium text-zinc-800 dark:text-zinc-200 capitalize">
                      {pb?.paymentMode?.toLowerCase() || t("host_cal_res_standard_mode", "Standard")}
                    </span>
                  </div>
                  {pb?.paymentStatus && (
                    <div className="flex justify-between">
                      <span>{t("host_cal_res_payment_status", "Payment status")}</span>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 capitalize">
                        {pb.paymentStatus.replaceAll("_", " ").toLowerCase()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{t("host_cal_res_booking_ref", "Booking reference")}</span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">
                      {confirmationCode}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </WorkspaceDialog>
      )}
      <ReceiptModal
        bookingId={booking.id}
        isOpen={showInvoice}
        onClose={() => setShowInvoice(false)}
      />
    </>
  );
}

function ReviewRatingSummary({
  review,
  title,
  detail,
}: {
  review: ReservationReviewSummary;
  title: string;
  detail: string;
}) {
  const { t } = useLanguage();
  const categoryRatings = [
    [t("host_dash_cat_cleanliness", "Cleanliness"), review.cleanlinessRating],
    [t("host_dash_cat_accuracy", "Accuracy"), review.accuracyRating],
    [t("host_dash_cat_check_in", "Check-in"), review.checkInRating],
    [t("host_dash_cat_communication", "Communication"), review.communicationRating],
    [t("host_dash_cat_location", "Location"), review.locationRating],
    [t("host_dash_cat_value", "Value"), review.valueRating],
    [t("host_house_rules", "House rules"), review.houseRulesRating],
  ].filter(([, value]) => typeof value === "number") as Array<[string, number]>;

  return (
    <article className="rounded-xl border border-zinc-200 bg-[#F3F4F5] p-3.5 dark:border-zinc-700 dark:bg-zinc-800/50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-[#1F1F1F] dark:text-zinc-100">{title}</h4>
          <p className="mt-0.5 text-sm text-[#727272]">{detail}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300" aria-label={t("public_host_review_rating_aria", { rating: review.rating }, `${review.rating} out of 5 stars`)}>
          <span aria-hidden="true">★</span>
          {review.rating}/5
        </span>
      </div>

      {categoryRatings.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {categoryRatings.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-white bg-white px-2.5 py-2 dark:border-zinc-700 dark:bg-zinc-900/60">
              <dt className="text-sm font-medium leading-3 text-[#727272]">{label}</dt>
              <dd className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {value}/5
              </dd>
            </div>
          ))}
        </dl>
      )}

      {review.recommendGuest !== null && (
        <p className={`mt-3 text-sm font-medium ${review.recommendGuest ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
          {review.recommendGuest
            ? t("host_cal_res_recommends_guest", "Recommends this guest")
            : t("host_cal_res_does_not_recommend_guest", "Does not recommend this guest")}
        </p>
      )}

      {review.comment && (
        <p className="mt-3 border-t border-zinc-200 pt-3 text-sm leading-5 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
          {review.comment}
        </p>
      )}
    </article>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
  capitalize = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  capitalize?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-[#727272]">{label}</dt>
      <dd
        className={`text-right font-medium text-zinc-800 dark:text-zinc-200 ${mono ? "font-mono" : ""} ${capitalize ? "capitalize" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

function PriceRow({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "discount" | "fee";
}) {
  const toneClass =
    tone === "discount"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "fee"
        ? "text-rose-600 dark:text-rose-400"
        : "text-zinc-800 dark:text-zinc-200";
  return (
    <div className="flex justify-between gap-4">
      <dt className={tone === "default" ? "text-[#727272]" : toneClass}>
        {label}
      </dt>
      <dd className={`shrink-0 ${toneClass}`}>{value}</dd>
    </div>
  );
}

export function MoneyDialog({
  booking,
  onClose,
}: {
  booking: HostReservation;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const nights = Math.max(
    1,
    differenceInBookingNights(booking.startDate, booking.endDate),
  );

  return (
    <WorkspaceDialog
      title={t("host_cal_money_title", "Send or request money")}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <div className="space-y-5 text-sm">
        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/80 p-4 border border-zinc-100 dark:border-zinc-700">
          <p className="text-xs font-medium uppercase tracking-wider text-[#727272]">
            {t("host_cal_money_from", "From")}
          </p>
          <p className="my-1 font-medium text-base text-[#1F1F1F] dark:text-zinc-100">
            {booking.guestName}
          </p>
          <p className="text-xs text-[#727272] dark:text-[#727272]">
            {shortDate(booking.startDate)} – {shortDate(booking.endDate)} (
            {nights} {nights === 1 ? t("host_dash_night_singular", "night") : t("host_dash_night_plural", "nights")}) •{" "}
            {booking.guests || 1}{" "}
            {(booking.guests || 1) === 1 ? t("host_dash_guest_singular", "guest") : t("host_dash_guest_plural", "guests")}
          </p>
        </div>

        <fieldset className="space-y-3">
          <legend className="mb-2 font-medium text-[#1F1F1F] dark:text-zinc-100 text-sm">
            {t("host_cal_money_question", "What would you like to do?")}
          </legend>
          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors">
            <input
              type="radio"
              name="money-action"
              defaultChecked
              className="size-4 accent-[#1F1F1F] dark:accent-amber-400"
            />
            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {t("host_cal_money_send", "Send money")}
            </span>
          </label>
          <label className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer transition-colors">
            <input
              type="radio"
              name="money-action"
              className="size-4 accent-[#1F1F1F] dark:accent-amber-400"
            />
            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {t("host_cal_money_request", "Request money")}
            </span>
          </label>
        </fieldset>

        <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-300 leading-relaxed border border-amber-200/60 dark:border-amber-900/60">
          {t("host_cal_money_disclaimer", "Payments are securely handled via Homyz escrow. You can also contact your guest directly through Messages.")}
        </p>

        <div className="mt-6 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-zinc-600 dark:text-[#727272] hover:text-[#1F1F1F] dark:hover:text-zinc-100 underline"
          >
            {t("host_cal_money_cancel", "Cancel")}
          </button>
          <a
            href="/host/messages"
            className="rounded-full bg-[#1F1F1F] dark:bg-zinc-100 px-6 py-2.5 text-xs font-medium text-white dark:text-[#1F1F1F] hover:bg-black dark:hover:bg-white transition-colors"
          >
            {t("host_cal_money_next", "Next")}
          </a>
        </div>
      </div>
    </WorkspaceDialog>
  );
}
