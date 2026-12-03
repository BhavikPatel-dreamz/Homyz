"use client";

import React from "react";
import {
  PROPERTY_CATEGORIES,
  TOTAL_PROPERTY_ROOM_RANGES,
  getListingTypeDescription,
  getListingTypeLabel,
  getPropertyCategoryLabel,
  getPropertyTypeDescription,
  getPropertyTypeLabel,
  resolveClassificationFieldRules,
  type TranslationFn,
} from "@/lib/constants/property-classification";

export interface PropertyClassificationFieldsProps {
  placeCategory: string;
  propertyType: string;
  listingType: string;
  totalPropertyRoomsRange: string;
  onChangePlaceCategory: (nextCategory: string) => void;
  onChangePropertyType: (nextPropertyType: string) => void;
  onChangeListingType: (nextListingType: string) => void;
  onChangeTotalPropertyRoomsRange: (nextRange: string) => void;
  t?: TranslationFn;
  compact?: boolean;
  showValidationMessages?: boolean;
  className?: string;
}

function ChevronDown({ compact }: { compact?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[#727272] dark:text-zinc-300">
      <svg
        width={compact ? "14" : "16"}
        height={compact ? "8" : "9"}
        viewBox="0 0 16 9"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M15 1L8 8L1 1"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Shared 3-level dependent Airbnb-style property classification control +
 * conditional hospitality room count field. Consumed identically by Host and
 * Admin property classification editors to prevent divergent rules.
 */
export function PropertyClassificationFields({
  placeCategory,
  propertyType,
  listingType,
  totalPropertyRoomsRange,
  onChangePlaceCategory,
  onChangePropertyType,
  onChangeListingType,
  onChangeTotalPropertyRoomsRange,
  t,
  compact = false,
  showValidationMessages = true,
  className = "",
}: PropertyClassificationFieldsProps) {
  const rules = React.useMemo(
    () =>
      resolveClassificationFieldRules({
        placeCategory,
        propertyType,
        listingType,
      }),
    [placeCategory, propertyType, listingType],
  );

  const selectedTypeCode = rules.selectedPropertyType?.code ?? "";
  const selectedListingCode = rules.selectedListingTypeCode ?? "";
  const description = selectedTypeCode ? getPropertyTypeDescription(selectedTypeCode, t) : "";
  const listingTypeDescription = selectedListingCode ? getListingTypeDescription(selectedListingCode, t) : "";

  const selectClassName = compact
    ? "w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3.5 py-2.5 pr-10 text-xs font-normal text-[#1F1F1F] dark:text-zinc-100 outline-none focus:border-amber-500 transition-colors cursor-pointer min-h-[42px]"
    : "w-full appearance-none rounded-lg border border-[#727272] dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3.5 pr-10 text-base text-[#1F1F1F] dark:text-zinc-100 font-normal outline-none focus:border-[#1F1F1F] dark:focus:border-zinc-500 transition-colors cursor-pointer min-h-[56px]";

  const labelClassName = compact
    ? "block text-xs font-medium text-muted-foreground"
    : "block text-base font-normal text-[#1F1F1F] dark:text-zinc-100";

  return (
    <div className={`space-y-5 ${className}`}>
      {/* 1. Primary Category ("Which is most like your place?") */}
      <div className="space-y-2.5">
        <label htmlFor="classification-category" className={labelClassName}>
          {t ? t("host_which_is_most_like", "Which is most like your place?") : "Which is most like your place?"}
        </label>
        <div className="relative">
          <select
            id="classification-category"
            value={rules.categoryCode ?? ""}
            onChange={(e) => onChangePlaceCategory(e.target.value)}
            className={selectClassName}
          >
            <option value="" disabled>
              {t ? t("host_classification_select_category", "Select a category") : "Select a category"}
            </option>
            {PROPERTY_CATEGORIES.filter((cat) => cat.active).map((cat) => (
              <option key={cat.code} value={cat.code}>
                {getPropertyCategoryLabel(cat.code, t)}
              </option>
            ))}
          </select>
          <ChevronDown compact={compact} />
        </div>
      </div>

      {/* 2. Property type (Filtered strictly by Primary Category) */}
      <div className="space-y-2.5">
        <label htmlFor="classification-property-type" className={labelClassName}>
          {t ? t("host_property_type_heading", "Property type") : "Property type"}
        </label>
        <div className="relative">
          <select
            id="classification-property-type"
            value={selectedTypeCode}
            onChange={(e) => onChangePropertyType(e.target.value)}
            disabled={!rules.categoryCode}
            className={`${selectClassName} disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <option value="" disabled>
              {t ? t("host_classification_select_property_type", "Select a property type") : "Select a property type"}
            </option>
            {rules.availablePropertyTypes.map((pt) => (
              <option key={pt.code} value={pt.code}>
                {getPropertyTypeLabel(pt.code, t)}
              </option>
            ))}
          </select>
          <ChevronDown compact={compact} />
        </div>

        {description ? (
          <p className="text-sm text-[#727272] dark:text-zinc-400 font-normal pt-0.5 leading-relaxed">
            {description}
          </p>
        ) : showValidationMessages ? (
          <p className="text-xs text-rose-600 dark:text-rose-400 font-normal pt-0.5">
            {t
              ? t(
                  "host_classification_select_property_type_hint",
                  {
                    category: rules.categoryCode
                      ? getPropertyCategoryLabel(rules.categoryCode, t)
                      : t("host_classification_this_category", "this category"),
                  },
                  "Select a property type under {category} to continue.",
                )
              : `Select a property type under ${rules.categoryCode ? getPropertyCategoryLabel(rules.categoryCode, t) : "this category"} to continue.`}
          </p>
        ) : null}
      </div>

      {/* 3. Listing type (Filtered strictly by Category + Property type compatibility matrix) */}
      <div className="space-y-2.5">
        <label htmlFor="classification-listing-type" className={labelClassName}>
          {t ? t("host_listing_type_heading", "Listing type") : "Listing type"}
        </label>
        <div className="relative">
          <select
            id="classification-listing-type"
            value={selectedListingCode}
            onChange={(e) => onChangeListingType(e.target.value)}
            disabled={!selectedTypeCode}
            className={`${selectClassName} disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <option value="" disabled>
              {t ? t("host_classification_select_listing_type", "Select a listing type") : "Select a listing type"}
            </option>
            {rules.allowedListingTypes.map((lt) => (
              <option key={lt.code} value={lt.code}>
                {getListingTypeLabel(lt.code, t)}
              </option>
            ))}
          </select>
          <ChevronDown compact={compact} />
        </div>

        {listingTypeDescription ? (
          <p className="text-sm text-[#727272] dark:text-zinc-400 font-normal pt-0.5 leading-relaxed">
            {listingTypeDescription}
          </p>
        ) : showValidationMessages && selectedTypeCode ? (
          <p className="text-xs text-rose-600 dark:text-rose-400 font-normal pt-0.5">
            {t
              ? t(
                  "host_classification_select_listing_type_hint",
                  { propertyType: getPropertyTypeLabel(selectedTypeCode, t) },
                  "Select a supported listing type for {propertyType}.",
                )
              : `Select a supported listing type for ${getPropertyTypeLabel(selectedTypeCode, t)}.`}
          </p>
        ) : null}
      </div>

      {/* 4. Conditional hospitality room count field */}
      {rules.showsTotalPropertyRooms && (
        <div className="space-y-2.5">
          <label htmlFor="classification-total-rooms" className={labelClassName}>
            {t
              ? t("host_how_many_total_rooms", "How many rooms does your property have in total?")
              : "How many rooms does your property have in total?"}
          </label>
          <div className="relative">
            <select
              id="classification-total-rooms"
              value={totalPropertyRoomsRange}
              onChange={(e) => onChangeTotalPropertyRoomsRange(e.target.value)}
              className={selectClassName}
            >
              <option value="" disabled>
                {t ? t("host_classification_select_room_range", "Select room count range") : "Select room count range"}
              </option>
              {TOTAL_PROPERTY_ROOM_RANGES.map((range) => (
                <option key={range.code} value={range.code}>
                  {range.label}
                </option>
              ))}
            </select>
            <ChevronDown compact={compact} />
          </div>
          {rules.requiresTotalPropertyRooms && !totalPropertyRoomsRange && showValidationMessages ? (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-normal pt-0.5">
              {t
                ? t(
                    "host_classification_total_rooms_required",
                    "Select the total number of rooms at this property. This does not change individual listing bedrooms, beds, or bookable inventory.",
                  )
                : "Select the total number of rooms at this property. This does not change individual listing bedrooms, beds, or bookable inventory."}
            </p>
          ) : (
            <p className="text-xs text-[#727272] dark:text-zinc-400 font-normal pt-0.5 leading-relaxed">
              {t
                ? t(
                    "host_classification_total_rooms_hint",
                    "Total guest rooms across the entire property (for example, 41–50 covers up to 50 rooms and 50+ covers 51 or more rooms). Does not alter listing capacity or availability.",
                  )
                : "Total guest rooms across the entire property (for example, 41–50 covers up to 50 rooms and 50+ covers 51 or more rooms). Does not alter listing capacity or availability."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

