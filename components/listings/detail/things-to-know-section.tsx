"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";

export type ThingsToKnowCardKey = "rules" | "cancellation" | "safety";

type HouseRulePreviewItem = {
  id: string;
  text: string;
  icon?: React.ReactNode;
};

type ThingsToKnowSectionProps = {
  houseRuleItems: HouseRulePreviewItem[];
  safetyItems: string[];
  cancellationItems: string[];
  hasCancellationSection: boolean;
  onOpenModal: (card: ThingsToKnowCardKey) => void;
};

export const ThingsToKnowSection = React.memo(function ThingsToKnowSection({
  houseRuleItems,
  safetyItems,
  cancellationItems,
  hasCancellationSection,
  onOpenModal,
}: ThingsToKnowSectionProps) {
  const { t } = useLanguage();

  return (
    <section className="py-10 sm:py-12" aria-labelledby="things-to-know-heading">
      <h2 id="things-to-know-heading" className="mb-7 text-[22px] font-medium leading-7 text-[#1f1f1f]">
        {t("listing_detail_things_to_know", "Things to know")}
      </h2>

      <div className="grid gap-8 md:grid-cols-3 md:gap-x-10">
        {/* Card 1: House Rules */}
        <div
          aria-labelledby="house-rules-heading"
          className="flex min-w-0 flex-col"
        >
          <h3 id="house-rules-heading" className="text-base font-medium text-[#1f1f1f]">
            {t("listing_detail_house_rules", "House rules")}
          </h3>
          <div className="mt-4 space-y-3 text-sm leading-5 text-[#1f1f1f]">
            {houseRuleItems.slice(0, 4).map((item) => (
              <div key={item.id} className="flex shrink-0 items-center gap-3">
                {item.icon}
                <span className="whitespace-pre-line break-words">{item.text}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onOpenModal("rules")}
            className="mt-5 w-max text-left text-sm text-[#727272] underline underline-offset-2 hover:text-[#1f1f1f] cursor-pointer"
          >
            {t("listing_detail_show_more", "Show more")}
          </button>
        </div>

        {/* Card 2: Safety & Property */}
        <div className="flex min-w-0 flex-col">
          <h3 className="text-base font-medium text-[#1f1f1f]">
            {t("listing_detail_safety_property", "Safety & property")}
          </h3>
          <div className="mt-4 space-y-3 text-sm leading-5 text-[#1f1f1f]">
            {safetyItems.slice(0, 4).map((item, index) => (
              <p key={`${item}-${index}`} className="break-words">{item}</p>
            ))}
            {safetyItems.length === 0 && (
              <p>{t("listing_detail_no_safety_reported", "No safety equipment or property hazards have been reported.")}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenModal("safety")}
            className="mt-5 w-max text-left text-sm text-[#727272] underline underline-offset-2 hover:text-[#1f1f1f] cursor-pointer"
          >
            {t("listing_detail_show_more", "Show more")}
          </button>
        </div>

        {/* Card 3: Cancellation Policy */}
        {hasCancellationSection && (
          <div
            aria-labelledby="cancellation-heading"
            className="flex min-w-0 flex-col"
          >
            <h3 id="cancellation-heading" className="text-base font-medium text-[#1f1f1f]">
              {t("listing_detail_cancellation_policy", "Cancellation policy")}
            </h3>
            <div className="mt-4 space-y-3">
              {cancellationItems.slice(0, 4).map((item, index) => (
                <p key={`${item}-${index}`} className="text-sm leading-5 text-[#1f1f1f] break-words">{item}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenModal("cancellation")}
              className="mt-5 w-max text-left text-sm text-[#727272] underline underline-offset-2 hover:text-[#1f1f1f] cursor-pointer"
            >
              {t("listing_detail_show_more", "Show more")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
