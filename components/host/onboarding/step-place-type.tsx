"use client";

import React from "react";
import { PlaceTypeOption } from "./types";
import { StepProgressFooter } from "./step-progress-footer";
import { OnboardingPlaceTypeOption } from "./onboarding-place-type-option";
import { OnboardingStepHeading } from "./onboarding-step-heading";
import { OnboardingStepLayout } from "./onboarding-step-layout";
import { useLanguage } from "@/lib/i18n/language-context";
import { TOTAL_PROPERTY_ROOM_RANGES } from "@/lib/constants/property-classification";

interface StepPlaceTypeProps {
  placeTypes: PlaceTypeOption[];
  selectedPlaceType: string;
  onSelectPlaceType: (id: string) => void;
  showTotalRooms?: boolean;
  requireTotalRooms?: boolean;
  totalPropertyRoomsRange?: string;
  onChangeTotalPropertyRoomsRange?: (range: string) => void;
  onBack: () => void;
  onNext: () => void;
  isLoading?: boolean;
}

export function StepPlaceType({
  placeTypes,
  selectedPlaceType,
  onSelectPlaceType,
  showTotalRooms = false,
  requireTotalRooms = false,
  totalPropertyRoomsRange = "",
  onChangeTotalPropertyRoomsRange,
  onBack,
  onNext,
  isLoading = false,
}: StepPlaceTypeProps) {
  const { t } = useLanguage();

  const getPlaceTypeOption = (pt: PlaceTypeOption): PlaceTypeOption => {
    if (pt.id === "Entire place" || pt.id === "ENTIRE_PLACE") {
      return {
        ...pt,
        title: t("host_place_type_entire_title"),
        description: t("host_place_type_entire_desc"),
      };
    }
    if (pt.id === "Private room" || pt.id === "ROOM") {
      return {
        ...pt,
        title: t("host_place_type_room_title"),
        description: t("host_place_type_room_desc"),
      };
    }
    if (pt.id === "Shared room" || pt.id === "SHARED_ROOM") {
      return {
        ...pt,
        title: t("host_place_type_shared_title"),
        description: t("host_place_type_shared_desc"),
      };
    }
    return pt;
  };

  return (
    <OnboardingStepLayout
      isLoading={isLoading}
      mainClassName="step-photos min-h-dvh bg-white pb-8 sm:py-12 lg:pt-25 lg:pb-16"
      wrapperClassName="wrapper flex-1 w-full flex flex-col sm:justify-center animate-in fade-in duration-200 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-6rem)] lg:min-h-[calc(100dvh-10.25rem)]"
    >
          <div className="max-w-187 mx-auto w-full flex flex-col items-start sm:my-auto text-left">
            <OnboardingStepHeading title={t("host_place_type_title")} titleClassName="mb-10" />

            <div data-aos="fade-up" data-aos-delay="100" className="flex flex-col sm:gap-3.25 gap-3 w-full">
              {placeTypes.map((pt) => {
                const translatedOption = getPlaceTypeOption(pt);
                return (
                  <OnboardingPlaceTypeOption
                    key={pt.id}
                    option={translatedOption}
                    isSelected={selectedPlaceType === pt.id}
                    onSelect={onSelectPlaceType}
                  />
                );
              })}
            </div>

            {showTotalRooms && (
              <div className="mt-6 w-full space-y-2">
                <label htmlFor="wizard-total-rooms" className="block text-base font-medium text-[#1F1F1F]">
                  {t("host_how_many_total_rooms", "How many rooms does your property have in total?")}
                  {requireTotalRooms ? " *" : ""}
                </label>
                <div className="relative">
                  <select
                    id="wizard-total-rooms"
                    value={totalPropertyRoomsRange}
                    onChange={(e) => onChangeTotalPropertyRoomsRange?.(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-[#727272] bg-white px-4 py-3.5 pr-10 text-base text-[#1F1F1F] outline-none focus:border-[#1F1F1F] transition-colors min-h-[56px]"
                  >
                    <option value="" disabled>
                      {t("host_classification_select_room_range", "Select room count range")}
                    </option>
                    {TOTAL_PROPERTY_ROOM_RANGES.map((range) => (
                      <option key={range.code} value={range.code}>
                        {range.label}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-xs text-[#727272] font-normal">
                  {t("host_onboarding_total_rooms_desc", "Describes the total number of rooms across your property. This does not change individual listing bedrooms, beds, or availability.")}
                </p>
              </div>
            )}
          </div>

          <StepProgressFooter currentStep={2} onBack={onBack} onNext={onNext} isLoading={isLoading} />
    </OnboardingStepLayout>
  );
}
