"use client";

import React from "react";
import type { HouseRulesSummary } from "@/lib/listings/house-rules";
import type { GuestSafetySummary } from "@/lib/listings/safety-details";
import type { CancellationPolicySchedule } from "@/lib/refund/cancellation-schedule";
import { useLanguage } from "@/lib/i18n/language-context";

export type ThingsToKnowCardKey = "rules" | "safety" | "cancellation";

interface ThingsToKnowSectionProps {
  houseRules: HouseRulesSummary;
  safety: GuestSafetySummary;
  cancellation: CancellationPolicySchedule;
  isCancellationUpdating?: boolean;
  onOpenModal: (card: ThingsToKnowCardKey) => void;
}

function GridItemIcon({
  name,
}: {
  name: "instant" | "request" | "clock" | "rules" | "safety" | "cancellation";
}) {
  const commonProps = {
    className: "size-6 shrink-0 text-[#1f1f1f]",
    fill: "none",
    viewBox: "0 0 24 24",
    stroke: "currentColor",
    strokeWidth: 1.65,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "instant":
      return (
        <svg {...commonProps}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m13 2-8 12h6l-1 8 9-13h-6V2Z" />
        </svg>
      );
    case "request":
      return (
        <svg {...commonProps}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m9.5 15.5 1.75 1.75 3.5-3.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
        </svg>
      );
    case "rules":
      return (
        <svg {...commonProps}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6M9 16h4" />
        </svg>
      );
    case "safety":
      return (
        <svg {...commonProps}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 4 6.5v5.25c0 4.7 3.4 8.95 8 9.95 4.6-1 8-5.25 8-9.95V6.5L12 3Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.75v4.25m0 3.25h.01" />
        </svg>
      );
    case "cancellation":
      return (
        <svg {...commonProps}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 3v4M8 3v4M3 10h18" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m10 15 1.5 1.5 3-3" />
        </svg>
      );
  }
}

export const ThingsToKnowSection = React.memo(function ThingsToKnowSection({
  houseRules,
  safety,
  cancellation,
  isCancellationUpdating = false,
  onOpenModal,
}: ThingsToKnowSectionProps) {
  const { t } = useLanguage();

  const isInstant = houseRules.bookingMethod.mode === "INSTANT_BOOK";

  return (
    <section
      className="border-t border-zinc-200 py-10 sm:py-12"
      aria-labelledby="things-to-know-heading"
    >
      <h2
        id="things-to-know-heading"
        className="mb-7 text-[22px] font-medium leading-7 tracking-[-0.01em] text-[#1f1f1f]"
      >
        {t("listing_detail_things_to_know", "Things to know")}
      </h2>

      <div className="grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Request to book / Instant booking (mutually exclusive) */}
        <article
          aria-labelledby="things-booking-method-heading"
          className="flex min-w-0 flex-col items-start gap-3"
        >
          <GridItemIcon name={isInstant ? "instant" : "request"} />
          <div className="space-y-1.5">
            <h3
              id="things-booking-method-heading"
              className="text-[16px] font-medium leading-5 text-[#1f1f1f]"
            >
              {isInstant
                ? t("listing_detail_instant_booking", houseRules.bookingMethod.title)
                : t("listing_detail_request_to_book", houseRules.bookingMethod.title)}
            </h3>
            <p className="text-[14px] font-normal leading-5 text-[#727272]">
              {houseRules.bookingMethod.description}
            </p>
          </div>
        </article>

        {/* 2. Check-in and check-out timings */}
        <article
          aria-labelledby="things-checkin-out-heading"
          className="flex min-w-0 flex-col items-start gap-3"
        >
          <GridItemIcon name="clock" />
          <div className="space-y-1.5">
            <h3
              id="things-checkin-out-heading"
              className="text-[16px] font-medium leading-5 text-[#1f1f1f]"
            >
              {t("listing_detail_checkin_checkout", "Check-in & checkout")}
            </h3>
            <div className="space-y-1 text-[14px] font-normal leading-5 text-[#727272]">
              {houseRules.checkInOutPreview.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          </div>
        </article>

        {/* 3. House rules */}
        <article
          aria-labelledby="things-house-rules-heading"
          className="flex min-w-0 flex-col items-start gap-3"
        >
          <GridItemIcon name="rules" />
          <div className="space-y-1.5">
            <h3
              id="things-house-rules-heading"
              className="text-[16px] font-medium leading-5 text-[#1f1f1f]"
            >
              {t("listing_detail_house_rules", "House rules")}
            </h3>
            <div className="space-y-1 text-[14px] font-normal leading-5 text-[#727272]">
              {houseRules.houseRulesPreview.length > 0 ? (
                houseRules.houseRulesPreview.map((line, index) => (
                  <p key={index} className="break-words">{line}</p>
                ))
              ) : (
                <p>{t("listing_detail_house_rules_fallback", "Review guest requirements and host rules before booking.")}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenModal("rules")}
              className="pt-1 text-[14px] font-medium text-[#1f1f1f] underline underline-offset-4 transition-colors hover:text-[#727272] cursor-pointer"
            >
              {t("listing_detail_show_more", "Show more")}
            </button>
          </div>
        </article>

        {/* 4. Safety & property */}
        <article
          aria-labelledby="things-safety-property-heading"
          className="flex min-w-0 flex-col items-start gap-3"
        >
          <GridItemIcon name="safety" />
          <div className="space-y-1.5">
            <h3
              id="things-safety-property-heading"
              className="text-[16px] font-medium leading-5 text-[#1f1f1f]"
            >
              {t("listing_detail_safety_property", "Safety & property")}
            </h3>
            <div className="space-y-1 text-[14px] font-normal leading-5 text-[#727272]">
              {safety.previewLines.length > 0 ? (
                safety.previewLines.map((line, index) => (
                  <p key={index} className="break-words">{line}</p>
                ))
              ) : (
                <p>{t("listing_detail_no_safety_reported", "No specific safety hazards reported. View alarm status and property details.")}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenModal("safety")}
              className="pt-1 text-[14px] font-medium text-[#1f1f1f] underline underline-offset-4 transition-colors hover:text-[#727272] cursor-pointer"
            >
              {t("listing_detail_show_more", "Show more")}
            </button>
          </div>
        </article>

        {/* 5. Cancellation policy (dynamic & date-reactive) */}
        <article
          aria-labelledby="things-cancellation-heading"
          className="flex min-w-0 flex-col items-start gap-3"
        >
          <GridItemIcon name="cancellation" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h3
                id="things-cancellation-heading"
                className="text-[16px] font-medium leading-5 text-[#1f1f1f]"
              >
                {t("listing_detail_cancellation_policy", "Cancellation policy")}
              </h3>
              {isCancellationUpdating && (
                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border border-zinc-300 border-t-[#1f1f1f]" aria-label={t("listing_detail_updating_cancellation_aria", "Updating cancellation policy")} />
              )}
            </div>
            <div className="space-y-1 text-[14px] font-normal leading-5 text-[#727272]">
              {cancellation.summaryLines.map((line, index) => (
                <p key={index} className="break-words">{line}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenModal("cancellation")}
              className="pt-1 text-[14px] font-medium text-[#1f1f1f] underline underline-offset-4 transition-colors hover:text-[#727272] cursor-pointer"
            >
              {t("listing_detail_show_more", "Show more")}
            </button>
          </div>
        </article>
      </div>
    </section>
  );
});
