"use client";

import React from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { useLanguage } from "@/lib/i18n/language-context";
import type { HouseRuleIconKey, HouseRulesSummary } from "@/lib/listings/house-rules";
import type { GuestSafetyItem, GuestSafetySummary, SafetyStatus } from "@/lib/listings/safety-details";
import type { CancellationDeadlineWindow, CancellationPolicySchedule } from "@/lib/refund/cancellation-schedule";
import type { ThingsToKnowCardKey } from "./things-to-know-section";

interface ThingsToKnowModalProps {
  openCard: ThingsToKnowCardKey | null;
  onClose: () => void;
  houseRules: HouseRulesSummary;
  safety: GuestSafetySummary;
  cancellation: CancellationPolicySchedule;
  isCancellationUpdating?: boolean;
}

function ModalRuleIcon({ name }: { name: HouseRuleIconKey }) {
  const props = {
    className: "size-5 shrink-0 text-[#1f1f1f]",
    fill: "none",
    viewBox: "0 0 24 24",
    stroke: "currentColor",
    strokeWidth: 1.65,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "checkin":
    case "checkout":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
        </svg>
      );
    case "timezone":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "guests":
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
          <circle cx="9.5" cy="7.5" r="3" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 19v-1a3.5 3.5 0 0 0-2.5-3.35M16.5 4.7a3 3 0 0 1 0 5.6" />
        </svg>
      );
    case "pets":
      return (
        <svg {...props}>
          <circle cx="7.5" cy="9.5" r="1.4" />
          <circle cx="11" cy="7" r="1.4" />
          <circle cx="15" cy="7.5" r="1.4" />
          <circle cx="17.5" cy="10.5" r="1.4" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 12c-2.6 0-4.5 2.1-4.5 4.3 0 1.4 1 2.4 2.4 2.4.8 0 1.4-.3 2.1-.3s1.3.3 2.1.3c1.4 0 2.4-1 2.4-2.4C16.5 14.1 14.6 12 12 12Z" />
        </svg>
      );
    case "smoking":
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 15h11v3H4zM18 15h2v3h-2zM17 11c0-1.5 1.5-2 1.5-3.5 0-1-.7-1.7-1.5-2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m4 5 16 14" />
        </svg>
      );
    case "quiet":
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 14.5A8.5 8.5 0 0 1 9.5 4 7.5 7.5 0 1 0 20 14.5Z" />
        </svg>
      );
    case "events":
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5v14M7 7l10 10M17 7 7 17" />
        </svg>
      );
    case "photography":
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 8a2 2 0 0 1 2-2h2.5l1.2-1.8h4.6L15.5 6H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
          <circle cx="12" cy="12.5" r="3" />
        </svg>
      );
    case "deposit":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 14h4" />
        </svg>
      );
    case "rule":
    default:
      return (
        <svg {...props}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4.5 4.5L19 7" />
        </svg>
      );
  }
}

function SafetyItemIcon({ status, category }: { status: SafetyStatus; category: GuestSafetyItem["category"] }) {
  const props = {
    className: "size-5 shrink-0 text-[#1f1f1f] mt-0.5",
    fill: "none",
    viewBox: "0 0 24 24",
    stroke: "currentColor",
    strokeWidth: 1.65,
    "aria-hidden": true as const,
  };

  if (status === "installed" || status === "ok") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m8.75 12.25 2.25 2.25 4.25-4.5" />
      </svg>
    );
  }

  if (status === "not_installed" || status === "warning") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4 3.5 19h17L12 4Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v4m0 2.5h.01" />
      </svg>
    );
  }

  if (category === "devices") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.25v4.5m0 3h.01" />
    </svg>
  );
}

function safetyBadgeClass(status: SafetyStatus): string {
  switch (status) {
    case "installed":
    case "ok":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "not_installed":
    case "warning":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "present":
      return "bg-[#FEF3D7] text-[#1f1f1f] border-[#FCDF9C]";
    default:
      return "bg-zinc-100 text-[#727272] border-zinc-200";
  }
}

function SafetyCategoryBlock({
  title,
  items,
}: {
  title: string;
  items: GuestSafetyItem[];
}) {
  if (items.length === 0) return null;

  return (
    <section className="space-y-1">
      <h4 className="pb-2 text-[15px] font-medium text-[#1f1f1f]">{title}</h4>
      <div className="divide-y divide-zinc-200 border-t border-zinc-200">
        {items.map((item) => (
          <div key={item.id} className="flex items-start gap-3.5 py-4">
            <SafetyItemIcon status={item.status} category={item.category} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] font-medium text-[#1f1f1f]">{item.title}</span>
                {item.status !== "not_reported" && item.statusLabel && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${safetyBadgeClass(item.status)}`}
                  >
                    {item.statusLabel}
                  </span>
                )}
              </div>
              <p className="text-[14px] font-normal leading-5 text-[#727272]">
                {item.description}
              </p>
              {item.details && (
                <p className="whitespace-pre-line break-words text-[14px] font-normal leading-5 text-[#1f1f1f]">
                  {item.details}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CancellationTimelineRow({
  windowItem,
  badgeText,
  tone,
}: {
  windowItem: CancellationDeadlineWindow;
  badgeText: string;
  tone: "full" | "partial" | "none";
}) {
  const { t } = useLanguage();
  const toneClass =
    tone === "full"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : tone === "partial"
        ? "bg-[#FEF3D7] text-[#1f1f1f] border-[#FCDF9C]"
        : "bg-zinc-100 text-[#1f1f1f] border-zinc-200";

  const refundableLabel = t("listing_detail_full_refundable", "100% refundable");
  const nonRefundableLabel = t("listing_detail_non_refundable", "Non-refundable");

  return (
    <div className="py-4 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-[15px] font-medium text-[#1f1f1f]">
            {windowItem.deadlineDateLabel
              ? windowItem.endDateLabel
                ? `${windowItem.deadlineDateLabel} – ${windowItem.endDateLabel}`
                : `${windowItem.deadlineDateLabel}${windowItem.deadlineTimeLabel ? ` · ${windowItem.deadlineTimeLabel}` : ""}`
              : windowItem.label}
          </p>
          {windowItem.isPassed && (
            <p className="text-xs font-medium text-amber-800">
              {t("listing_detail_deadline_passed", "Deadline has already passed for this booking window")}
            </p>
          )}
        </div>
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClass}`}>
          {badgeText}
        </span>
      </div>
      <p className="text-[14px] font-normal leading-5 text-[#727272]">
        {windowItem.summary}
      </p>
      <p className="text-xs font-normal text-[#727272]">
        {t(
          "listing_detail_refund_breakdown_line",
          {
            accommodationPct: windowItem.accommodationRefundPercent,
            cleaningStatus: windowItem.cleaningFeeRefund === "FULL" ? refundableLabel : nonRefundableLabel,
            serviceStatus: windowItem.serviceFeeRefund === "FULL" ? refundableLabel : nonRefundableLabel,
          },
          "Accommodation: {accommodationPct}% refundable · Cleaning fee: {cleaningStatus} · Service fee: {serviceStatus}",
        )}
      </p>
    </div>
  );
}

export function ThingsToKnowModal({
  openCard,
  onClose,
  houseRules,
  safety,
  cancellation,
  isCancellationUpdating = false,
}: ThingsToKnowModalProps) {
  const { t } = useLanguage();

  if (!openCard) return null;

  const modalTitle =
    openCard === "rules"
      ? t("listing_detail_house_rules", "House rules")
      : openCard === "safety"
        ? t("listing_detail_safety_property", "Safety & property")
        : t("listing_detail_cancellation_policy", "Cancellation policy");

  return (
    <ModalOverlay
      isOpen
      onClose={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="things-to-know-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-[20px] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-5 sm:px-8">
          <h3
            id="things-to-know-modal-title"
            className="text-xl font-medium text-[#1f1f1f] md:text-2xl"
          >
            {modalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("listing_detail_close_details", "Close details")}
            className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-[#1f1f1f] transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f] cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="visible-scrollbar overflow-y-auto px-6 py-6 sm:px-8 sm:py-7">
          {/* 1. HOUSE RULES MODAL */}
          {openCard === "rules" && (
            <div className="space-y-7">
              <p className="text-[15px] font-normal leading-6 text-[#727272]">
                {t(
                  "listing_detail_house_rules_modal_desc",
                  "You’ll be staying in someone’s home, so please treat it with care and respect.",
                )}
              </p>

              {/* Checking in and out */}
              <section className="space-y-1">
                <h4 className="pb-2 text-[15px] font-medium text-[#1f1f1f]">
                  {t("listing_detail_checking_in_out", "Checking in and out")}
                </h4>
                <div className="divide-y divide-zinc-200 border-t border-zinc-200">
                  {houseRules.checkInOutEntries.map((item) => (
                    <div key={item.id} className="flex items-center gap-3.5 py-4 text-[15px] font-normal text-[#1f1f1f]">
                      <ModalRuleIcon name={item.icon} />
                      <span className="break-words">{item.label}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* During your stay */}
              {houseRules.standardRules.length > 0 && (
                <section className="space-y-1">
                  <h4 className="pb-2 text-[15px] font-medium text-[#1f1f1f]">
                    {t("listing_detail_during_stay", "During your stay")}
                  </h4>
                  <div className="divide-y divide-zinc-200 border-t border-zinc-200">
                    {houseRules.standardRules.map((item) => (
                      <div key={item.id} className="flex items-start gap-3.5 py-4 text-[15px] font-normal text-[#1f1f1f]">
                        <span className="mt-0.5"><ModalRuleIcon name={item.icon} /></span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="break-words">{item.label}</p>
                          {item.detail && (
                            <p className="text-[14px] font-normal text-[#727272]">{item.detail}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Additional rules & charges/penalties */}
              {(houseRules.additionalRulesText || houseRules.chargesAndRestrictions.length > 0) && (
                <section className="space-y-3 border-t border-zinc-200 pt-6">
                  <h4 className="text-[15px] font-medium text-[#1f1f1f]">
                    {t("listing_detail_additional_rules", "Additional rules")}
                  </h4>

                  {houseRules.additionalRulesText && (
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                      <p className="whitespace-pre-line break-words text-[14px] font-normal leading-6 text-[#1f1f1f]">
                        {houseRules.additionalRulesText}
                      </p>
                    </div>
                  )}

                  {houseRules.chargesAndRestrictions.length > 0 && (
                    <div className="divide-y divide-zinc-200 border-t border-zinc-200">
                      {houseRules.chargesAndRestrictions.map((item) => (
                        <div key={item.id} className="flex items-start gap-3.5 py-4">
                          <span className="mt-0.5"><ModalRuleIcon name={item.icon} /></span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[15px] font-medium text-[#1f1f1f]">{item.label}</p>
                            {item.detail && (
                              <p className="whitespace-pre-line break-words text-[14px] font-normal text-[#727272]">
                                {item.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* 2. SAFETY & PROPERTY MODAL */}
          {openCard === "safety" && (
            <div className="space-y-7">
              <p className="text-[15px] font-normal leading-6 text-[#727272]">
                {t(
                  "listing_detail_safety_modal_desc",
                  "Avoid surprises by looking over these important details about your host’s property.",
                )}
              </p>

              <SafetyCategoryBlock
                title={t("host_safety_considerations_modal_title", "Safety considerations")}
                items={safety.considerations}
              />

              <SafetyCategoryBlock
                title={t("host_safety_devices_modal_title", "Safety devices")}
                items={safety.devices}
              />

              <SafetyCategoryBlock
                title={t("listing_detail_property_information", "Property information")}
                items={safety.propertyInfo}
              />

              {!safety.hasAnyConfiguredItem && (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-[14px] font-normal leading-5 text-[#727272]">
                  {t(
                    "listing_detail_safety_unconfigured_note",
                    "The host has not added extra property hazards or safety notes yet. Check the alarm status above before booking.",
                  )}
                </p>
              )}
            </div>
          )}

          {/* 3. CANCELLATION POLICY MODAL */}
          {openCard === "cancellation" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3.5">
                <div className="space-y-0.5">
                  <p className="text-[15px] font-medium text-[#1f1f1f]">
                    {cancellation.activePolicyLabel}
                    {cancellation.hasDates && cancellation.nights
                      ? ` · ${cancellation.nights} ${cancellation.nights === 1 ? t("listing_detail_night_singular", "night") : t("listing_detail_night_plural", "nights")}`
                      : ""}
                  </p>
                  <p className="text-xs font-normal text-[#727272]">
                    {cancellation.hasDates && cancellation.checkInKey && cancellation.checkOutKey
                      ? t(
                          "listing_detail_policy_dates_line",
                          {
                            checkIn: cancellation.checkInKey,
                            checkOut: cancellation.checkOutKey,
                            checkInTime: cancellation.checkInTimeLabel,
                          },
                          "Dates: {checkIn} to {checkOut} · Check-in {checkInTime}",
                        )
                      : t(
                          "listing_detail_policy_general_line",
                          { checkInTime: cancellation.checkInTimeLabel },
                          "General host policy · Standard check-in {checkInTime}",
                        )}
                  </p>
                </div>
                <span className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-[#1f1f1f]">
                  {cancellation.timeZoneDisplay}
                </span>
              </div>

              {isCancellationUpdating && (
                <p className="text-xs font-medium text-[#727272]">
                  {t("listing_detail_refreshing_policy", "Refreshing policy schedule for your selected dates…")}
                </p>
              )}

              {cancellation.hasDates ? (
                <section className="space-y-1">
                  <h4 className="pb-2 text-[15px] font-medium text-[#1f1f1f]">
                    {t("listing_detail_refund_timeline", "Refund deadlines for your stay")}
                  </h4>
                  <div className="divide-y divide-zinc-200 border-y border-zinc-200">
                    {cancellation.fullRefundDeadline && (
                      <CancellationTimelineRow
                        windowItem={cancellation.fullRefundDeadline}
                        badgeText={t("listing_detail_full_refund_badge", "Full refund (100%)")}
                        tone="full"
                      />
                    )}
                    {cancellation.partialRefundWindow && (
                      <CancellationTimelineRow
                        windowItem={cancellation.partialRefundWindow}
                        badgeText={t(
                          "listing_detail_partial_refund_badge",
                          { percent: cancellation.partialRefundWindow.accommodationRefundPercent },
                          "Partial refund ({percent}%)",
                        )}
                        tone="partial"
                      />
                    )}
                    {cancellation.nonRefundablePeriod && (
                      <CancellationTimelineRow
                        windowItem={cancellation.nonRefundablePeriod}
                        badgeText={t("listing_detail_no_accommodation_refund_badge", "No accommodation refund")}
                        tone="none"
                      />
                    )}
                    <div className="py-4 space-y-1">
                      <p className="text-[15px] font-medium text-[#1f1f1f]">
                        {t("listing_detail_after_checkin_heading", { date: cancellation.checkInKey ?? "" }, "After check-in ({date})")}
                      </p>
                      <p className="text-[14px] font-normal leading-5 text-[#727272]">
                        {cancellation.afterCheckInSummary}
                      </p>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="space-y-3 border-y border-zinc-200 py-5">
                  <div className="space-y-1">
                    <h4 className="text-[15px] font-medium text-[#1f1f1f]">
                      {t(
                        "listing_detail_short_term_stays_label",
                        { policy: cancellation.shortTermPolicyLabel },
                        "Short-term stays (under 28 nights): {policy}",
                      )}
                    </h4>
                    {cancellation.fullRefundDeadline && (
                      <p className="text-[14px] font-normal leading-5 text-[#727272]">
                        • {cancellation.fullRefundDeadline.summary}
                      </p>
                    )}
                    {cancellation.partialRefundWindow && (
                      <p className="text-[14px] font-normal leading-5 text-[#727272]">
                        • {cancellation.partialRefundWindow.summary}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1 pt-2">
                    <h4 className="text-[15px] font-medium text-[#1f1f1f]">
                      {t(
                        "listing_detail_long_term_stays_label",
                        { policy: cancellation.longTermPolicyLabel },
                        "Long-term stays (28 nights or more): {policy}",
                      )}
                    </h4>
                    <p className="text-[14px] font-normal leading-5 text-[#727272]">
                      {cancellation.longTermNote}
                    </p>
                  </div>
                  {cancellation.nonRefundableOptionEnabled && (
                    <p className="rounded-lg bg-zinc-50 px-3.5 py-2.5 text-[13px] font-normal text-[#727272]">
                      {t(
                        "listing_detail_non_refundable_checkout_note",
                        "This host also offers a non-refundable discounted option at checkout where eligible.",
                      )}
                    </p>
                  )}
                  <p className="text-xs font-medium text-[#1f1f1f]">
                    {t(
                      "listing_detail_select_dates_policy_note",
                      { timezone: cancellation.timeZoneDisplay },
                      "Select check-in and check-out dates to view exact refund cutoff dates and times in {timezone}.",
                    )}
                  </p>
                </section>
              )}

              {/* Eligibility details: first night, service fee, cleaning fee, scheduled payments */}
              <section className="space-y-3">
                <h4 className="text-[15px] font-medium text-[#1f1f1f]">
                  {t("listing_detail_refund_eligibility_details", "Refund & payment details")}
                </h4>
                <div className="space-y-3 text-[14px] font-normal leading-5 text-[#727272]">
                  <div>
                    <p className="font-medium text-[#1f1f1f]">{t("listing_detail_nightly_first_night_rules", "Nightly & first-night rules")}</p>
                    <p>{cancellation.firstNightRestriction}</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#1f1f1f]">{t("host_cleaning_fee_title", "Cleaning fee")}</p>
                    <p>{cancellation.cleaningFeeRefundRule}</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#1f1f1f]">{t("listing_detail_service_fee_refund_eligibility", "Service fee refund eligibility")}</p>
                    <p>{cancellation.serviceFeeRefundRule}</p>
                  </div>
                  <div>
                    <p className="font-medium text-[#1f1f1f]">{t("listing_detail_scheduled_payments", "Scheduled payments")}</p>
                    <p>{cancellation.scheduledPaymentRule}</p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
}

