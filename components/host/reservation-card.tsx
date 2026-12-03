"use client";

import Link from "next/link";
import { PropertyPhoto } from "./host-workspace-shared";
import type { OperationalEvent } from "@/lib/booking/host-reservation-events";
import type { ListingDTO } from "@/services/mappers";
import { useLanguage } from "@/lib/i18n/language-context";
import { useCurrency } from "@/lib/currency-context";

export function ReservationCard({
  event,
  selected,
  isActive,
  priorityLabel,
  onSelect,
  onAccept,
  onDecline,
  actionLoading = false,
}: {
  event: OperationalEvent;
  selected: boolean;
  isActive: boolean;
  priorityLabel?: string;
  onSelect: () => void;
  onAccept?: () => void;
  onDecline?: () => void;
  actionLoading?: boolean;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const { booking, listing } = event;
  const guestName = booking.guestName || t("host_cal_res_guest_default", "Guest");
  const badgeLetter = booking.guestName && booking.guestName !== "(Name)"
    ? booking.guestName.charAt(0).toUpperCase()
    : "G";
  const guestCount = booking.guests || 1;
  const reviewStatus = booking.hostReviewStatus?.toUpperCase();
  const hasSubmittedReview = Boolean(reviewStatus);
  const canReviewGuest = event.eventType === "completed" && !hasSubmittedReview;
  const reviewAvailabilityMessage =
    event.eventType === "cancelled"
      ? t("host_today_review_unavail_cancelled", "Reviews are unavailable for cancelled reservations")
      : event.eventType === "pending"
        ? t("host_today_review_after_stay", "Review the guest after their stay is complete")
        : t("host_today_review_after_checkout", "Guest review available after checkout");
  const submittedReviewMessage =
    reviewStatus === "PUBLISHED"
      ? t("host_today_review_submitted", "Review submitted")
      : reviewStatus === "PRIVATE"
        ? t("host_today_review_submitted_awaiting", "Review submitted · awaiting guest")
        : t("host_today_review_submitted", "Review submitted");

  const localizedTimeDisplay =
    event.timeDisplay === "Completed"
      ? t("host_today_priority_past", "Past")
      : event.timeDisplay === "Pending approval"
      ? t("host_booking_approvals_pending", "Pending approval")
      : event.timeDisplay === "Pending"
      ? t("host_today_priority_pending", "Pending")
      : event.timeDisplay === "Cancelled"
      ? t("host_today_priority_cancelled", "Cancelled")
      : event.timeDisplay;

  const localizedSubtitle =
    event.eventType === "checkout"
      ? t("host_today_checks_out", { guest: guestName }, `${guestName} checks out`)
      : event.eventType === "checkin" || event.eventType === "upcoming"
      ? t("host_today_checks_in", { guest: guestName }, `${guestName} checks in`)
      : event.eventType === "staying"
      ? t("host_today_currently_hosting", { guest: guestName }, `Currently hosting ${guestName}`)
      : event.eventType === "completed"
      ? t("host_today_completed_stay", { guest: guestName }, `${guestName} completed stay`)
      : event.eventType === "pending"
      ? t("host_today_requested_stay", { guest: guestName }, `${guestName} requested stay`)
      : event.eventType === "cancelled"
      ? t("host_today_cancelled_stay", { guest: guestName }, `${guestName}'s reservation cancelled`)
      : event.subtitleDisplay;

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-label={t("host_today_open_res_aria", { guest: guestName, property: listing.title }, `Open reservation for ${guestName} at ${listing.title}`)}
      onKeyDown={(keyboardEvent) => {
        if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
          keyboardEvent.preventDefault();
          onSelect();
        }
      }}
      aria-current={isActive ? "true" : undefined}
      className={`group relative flex min-h-[386px] w-full min-w-0 cursor-pointer select-none flex-col items-center justify-center rounded-[12px] border border-zinc-100 px-4 py-7 font-sans transition-colors duration-300 ease-in-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1F1F1F] sm:min-h-[416px] sm:rounded-[20px] ${
        isActive
          ? "bg-[#FCDF9C]"
          : selected
            ? "bg-white ring-2 ring-[#1F1F1F] hover:bg-[#FCDF9C]"
            : "bg-white hover:bg-[#FCDF9C]"
      }`}
      style={{ boxShadow: "0 1px 5px rgba(0, 0, 0, 0.20)" }}
    >
      {isActive && (
        <span className="absolute top-3.5 right-3.5 z-10 rounded-full bg-[#1F1F1F] px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-white uppercase shadow-xs sm:text-[11px]">
          {priorityLabel}
        </span>
      )}

      <div className="relative flex w-[min(100%,190px)] flex-col items-center gap-5 sm:gap-6">
        <div className="flex flex-col items-center justify-center text-center gap-1.5">
          <span className="font-sans text-[16px] leading-[24px] font-medium text-[#1F1F1F]">
            {localizedTimeDisplay}
          </span>
          <span
            className={`font-sans text-[14px] leading-[21px] font-normal transition-colors duration-300 ease-in-out ${
              isActive || selected ? "text-[#1F1F1F]" : "text-[#727272] group-hover:text-[#1F1F1F]"
            }`}
          >
            {localizedSubtitle}
          </span>
          {event.dateDisplay && (
            <span
              className={`mt-0.5 font-sans text-[12px] leading-[18px] ${
                isActive ? "text-[#1F1F1F]" : "text-[#727272]"
              }`}
            >
              {event.dateDisplay}
            </span>
          )}
        </div>

        <div className="flex w-full flex-col items-center gap-[10px] sm:gap-[12px]">
          <div className="relative flex flex-col items-center">
            <div className="h-[110px] w-[149.79px] overflow-hidden rounded-[23px] border border-[#1F1F1F] transition-all duration-300 ease-in-out">
              <PropertyPhoto
                listing={listing as unknown as ListingDTO}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="absolute -top-[20px] left-1/2 z-10 flex h-[40px] w-[40px] -translate-x-1/2 items-center justify-center overflow-hidden rounded-full border border-black bg-white shadow-xs">
              {booking.guestImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={booking.guestImage}
                  alt={guestName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-sans text-[16px] leading-[24px] font-medium text-[#1F1F1F]">
                  {badgeLetter}
                </span>
              )}
            </div>
          </div>

          <div
            className={`flex min-h-[36px] w-full min-w-0 flex-col items-center justify-center text-center font-sans text-[12px] leading-[18px] font-normal transition-colors duration-300 ease-in-out ${
              isActive || selected ? "text-[#1F1F1F]" : "text-[#727272] group-hover:text-[#1F1F1F]"
            }`}
          >
            <span className="line-clamp-1 max-w-full break-words font-medium">{listing.title},</span>
            <span className="line-clamp-1 max-w-full break-words">
              {[listing.district, listing.city].filter(Boolean).join(", ") || t("host_location_label", "Location")}
            </span>
          </div>

          {event.eventType === "pending" && (
            <div className="w-full border-t border-black/10 pt-3" onClick={(clickEvent) => clickEvent.stopPropagation()}>
              <p className="mb-2 text-center text-xs text-[#727272]">
                {t(
                  "host_today_requested_at",
                  { date: new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(booking.createdAt)) },
                  `Requested ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(booking.createdAt))}`,
                )}
                {booking.totalPrice != null ? ` · ${formatPrice(booking.totalPrice, booking.currency || "SAR", 2)}` : ""}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={actionLoading} onClick={onDecline} className="min-h-10 rounded-full border border-[#1F1F1F] px-3 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50">{t("messages_action_decline", "Decline")}</button>
                <button type="button" disabled={actionLoading} onClick={onAccept} className="min-h-10 rounded-full bg-[#1F1F1F] px-3 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50">{actionLoading ? t("host_location_saving_button", "Saving…") : t("host_today_accept", "Accept")}</button>
              </div>
              <button type="button" onClick={onSelect} className="mt-2 w-full text-xs font-medium underline underline-offset-2 hover:text-zinc-600">{t("profile_notif_view_details", "View details")}</button>
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 font-sans text-[12px] leading-[18px] font-normal transition-colors duration-300 ease-in-out ${
              isActive || selected ? "text-[#1F1F1F]" : "text-[#727272] group-hover:text-[#1F1F1F]"
            }`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
              aria-hidden="true"
            >
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>{guestCount} {guestCount === 1 ? t("host_dash_guest_singular", "guest") : t("host_dash_guest_plural", "guests")}</span>
          </div>

          <div
            className={`flex h-[32px] w-[32px] items-center justify-center rounded-full border border-[#1F1F1F] transition-colors duration-300 ease-in-out ${
              isActive || selected ? "bg-white" : "bg-[#FCDF9C] group-hover:bg-white"
            }`}
            aria-hidden="true"
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className={`origin-center transition-transform duration-300 ease-in-out ${
                isActive ? "rotate-45" : "rotate-0 group-hover:rotate-45"
              }`}
            >
              <path
                d="M2 2H8V8"
                stroke="#1F1F1F"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* <div className="mt-1 w-full border-t border-black/10 pt-3">
            {hasSubmittedReview ? (
              <div className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-center text-sm font-medium leading-4 text-emerald-800">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                  <path d="m5 12 4 4L19 6" />
                </svg>
                {submittedReviewMessage}
              </div>
            ) : canReviewGuest ? (
              <Link
                href={`/host/reviews/${booking.id}`}
                onClick={(clickEvent) => clickEvent.stopPropagation()}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#1F1F1F] px-3 text-center text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1F1F]"
                aria-label={`Review ${booking.guestName || "guest"}`}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
                Review guest
              </Link>
            ) : (
                  <div className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white/55 px-3 text-center text-sm font-medium leading-4 text-[#5E5E5E]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                  <path d="M12 8v4l2.5 2.5" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
                {reviewAvailabilityMessage}
              </div>
            )}
          </div> */}
        </div>
      </div>
    </div>
  );
}
