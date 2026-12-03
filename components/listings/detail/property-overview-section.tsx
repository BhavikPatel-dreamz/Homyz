"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { getAmenityTranslationKey } from "@/lib/constants/amenities";
import { formatListingClassificationLabel } from "@/lib/constants/listing-enums";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import { trackListingEvent } from "@/lib/analytics/listing-analytics";
import type { RoomItemLike } from "@/lib/listing/photo-tour-view-model";

export type OverviewHighlightItem = {
  icon: "award" | "sparkle" | "calendar" | "pricing" | "self-checkin" | "superhost" | "free-cancellation" | "location";
  title: string;
  description: string;
};

type CategorizedAmenityItem = {
  id: string;
  label: string;
  category?: string;
};

type SleepingRoomCard = {
  id: string;
  title: string;
  bedSummary: string;
};

type TranslateFn = ReturnType<typeof useLanguage>["t"];

function formatRoomBedLabel(type: string, count: number, t?: TranslateFn): string {
  const cleanType = type
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\bbed\b/g, "")
    .trim();
  if (!t) {
    const suffix = count === 1 ? "bed" : "beds";
    return cleanType ? `${count} ${cleanType} ${suffix}` : `${count} ${suffix}`;
  }
  if (!cleanType) {
    return count === 1
      ? t("listing_detail_bed_one", { count }, "{count} bed")
      : t("listing_detail_bed_many", { count }, "{count} beds");
  }
  return count === 1
    ? t("listing_detail_typed_bed_one", { count, type: cleanType }, "{count} {type} bed")
    : t("listing_detail_typed_bed_many", { count, type: cleanType }, "{count} {type} beds");
}

export function extractSleepingRooms(rooms: unknown, t?: TranslateFn): SleepingRoomCard[] {
  if (!Array.isArray(rooms)) return [];
  const cards: SleepingRoomCard[] = [];
  rooms.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") return;
    const room = raw as RoomItemLike;
    const roomType = typeof room.type === "string" ? room.type.toUpperCase() : "";
    const beds = Array.isArray(room.beds)
      ? room.beds.filter(
          (bed): bed is { type: string; count: number } =>
            Boolean(bed && typeof bed === "object" && typeof bed.type === "string" && typeof bed.count === "number" && bed.count > 0),
        )
      : [];
    const isSleepingArea = roomType.includes("BEDROOM") || beds.length > 0;
    if (!isSleepingArea || beds.length === 0) return;

    const title =
      (typeof room.name === "string" && room.name.trim()) ||
      (roomType.includes("PRIMARY")
        ? (t ? t("listing_detail_primary_bedroom", "Primary bedroom") : "Primary bedroom")
        : roomType.includes("BEDROOM")
          ? (t ? t("listing_detail_bedroom_number", { number: cards.length + 1 }, "Bedroom {number}") : `Bedroom ${cards.length + 1}`)
          : roomType
            ? roomType
                .replace(/_/g, " ")
                .toLowerCase()
                .replace(/\b\w/g, (char) => char.toUpperCase())
            : (t ? t("listing_detail_space_number", { number: index + 1 }, "Space {number}") : `Space ${index + 1}`));

    const bedSummary = beds.map((bed) => formatRoomBedLabel(bed.type, bed.count, t)).join(", ");
    cards.push({
      id: typeof room.id === "string" && room.id ? room.id : `room-${index}`,
      title,
      bedSummary,
    });
  });
  return cards;
}

function OverviewHighlightIcon({ name }: { name: OverviewHighlightItem["icon"] }) {
  if (name === "award" || name === "superhost") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6 text-[#1f1f1f]">
        <circle cx="12" cy="8.5" r="4.5" />
        <path d="M9 13v7l3-2 3 2v-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (name === "calendar" || name === "free-cancellation") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6 text-[#1f1f1f]">
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 9.5h17M8 3.5v3M16 3.5v3" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "pricing") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6 text-[#1f1f1f]">
        <path d="M12 3v18M16.5 7.5c0-1.9-2-3-4.5-3s-4.5 1.1-4.5 3 1.7 2.8 4.5 3.3 4.5 1.4 4.5 3.4-2 3.3-4.5 3.3-4.5-1.1-4.5-3" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "sparkle" || name === "self-checkin") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6 text-[#1f1f1f]">
        <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-6 text-[#1f1f1f]">
      <path d="M12 20.5s6-5.6 6-10.5a6 6 0 1 0-12 0c0 4.9 6 10.5 6 10.5Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

type PropertyOverviewSectionProps = {
  listingId: string;
  placeCategory?: string | null;
  listingType?: string | null;
  propertyType?: string | null;
  locationString: string;
  guests?: number | null;
  bedrooms?: number | null;
  beds?: number | null;
  bathrooms?: number | null;
  rooms?: unknown;
  isGuestFavorite?: boolean;
  reviewRating: number | null;
  reviewCount: number;
  onScrollToReviews: () => void;
  host?: {
    id?: string | null;
    name?: string | null;
    image?: string | null;
    isSuperhost?: boolean;
  } | null;
  hostProfileHref?: string | null;
  hostSince: string | null;
  hostImageFailed: boolean;
  onHostImageError: () => void;
  trustHighlights: OverviewHighlightItem[];
  normalizedDescription: string;
  aboutLocationDetailsLength: number;
  onOpenDescriptionModal: () => void;
  categorizedAmenities: CategorizedAmenityItem[];
  onOpenAllAmenitiesModal: () => void;
};

export const PropertyOverviewSection = React.memo(function PropertyOverviewSection({
  listingId,
  placeCategory,
  listingType,
  propertyType,
  locationString,
  guests,
  bedrooms,
  beds,
  bathrooms,
  rooms,
  isGuestFavorite,
  reviewRating,
  reviewCount,
  onScrollToReviews,
  host,
  hostProfileHref,
  hostSince,
  hostImageFailed,
  onHostImageError,
  trustHighlights,
  normalizedDescription,
  aboutLocationDetailsLength,
  onOpenDescriptionModal,
  categorizedAmenities,
  onOpenAllAmenitiesModal,
}: PropertyOverviewSectionProps) {
  const { t } = useLanguage();
  const sleepingRooms = React.useMemo(() => extractSleepingRooms(rooms, t), [rooms, t]);

  const guestCount = guests || 1;
  const bedroomCount = bedrooms || 1;
  const bedCount = beds || 1;
  const bathCount = bathrooms || 1;
  const classificationLabel = formatListingClassificationLabel({
    listingType,
    propertyType,
    placeCategory,
    t,
  });

  return (
    <>
      {/* 1. Property Heading + Key Capacity Specs */}
      <section className="pb-6 border-b border-zinc-200/80">
        <h2 className="text-[20px] font-medium leading-7 text-[#1f1f1f] sm:text-[22px]">
          {locationString
            ? t("listing_detail_place_in_location", { classification: classificationLabel, location: locationString }, "{classification} in {location}")
            : classificationLabel}
        </h2>
        <p className="mt-1 text-sm font-normal text-[#1f1f1f] sm:text-[15px]">
          {guestCount === 1
            ? t("home_guest_one", "{count} guest").replace("{count}", "1")
            : t("home_guest_many", "{count} guests").replace("{count}", String(guestCount))}
          {" · "}
          {bedroomCount === 1
            ? t("listing_detail_bedroom_one", "{count} bedroom").replace("{count}", "1")
            : t("listing_detail_bedroom_many", "{count} bedrooms").replace("{count}", String(bedroomCount))}
          {" · "}
          {bedCount === 1
            ? t("listing_detail_bed_one", "{count} bed").replace("{count}", "1")
            : t("listing_detail_bed_many", "{count} beds").replace("{count}", String(bedCount))}
          {" · "}
          {bathCount === 1
            ? t("listing_detail_bath_one", "{count} bath").replace("{count}", "1")
            : t("listing_detail_bath_many", "{count} baths").replace("{count}", String(bathCount))}
        </p>

        {/* Compact Guest Favourite Rating Summary */}
        {isGuestFavorite === true && reviewRating !== null && reviewCount > 0 && (
          <div
            className="mt-5 grid grid-cols-1 items-center gap-4 rounded-2xl border border-zinc-200 bg-white px-5 py-4 sm:grid-cols-[auto_1fr_auto_auto]"
            aria-label={t("listing_detail_guest_favourite_summary_aria", "Guest favourite rating summary")}
          >
            <div className="flex items-center justify-center gap-1.5 sm:justify-start">
              <Image src="/images/icons/leaves-left.svg" alt="" width={24} height={42} aria-hidden="true" className="h-9 w-5 shrink-0" />
              <span className="text-center text-sm font-medium leading-4 text-[#1f1f1f]">
                {t("listing_detail_guest_favourite", "Guest favourite")}
              </span>
              <Image src="/images/icons/leaves-right.svg" alt="" width={24} height={42} aria-hidden="true" className="h-9 w-5 shrink-0" />
            </div>

            <p className="text-center text-xs leading-5 text-[#727272] sm:border-r sm:border-zinc-200 sm:pr-4 sm:text-left sm:text-sm">
              {t("listing_detail_loved_home", "One of the most loved homes on Homyz, according to guests.")}
            </p>

            <div className="flex items-center justify-around gap-5 sm:justify-end">
              <div className="text-center">
                <p className="text-lg font-medium leading-none text-[#1f1f1f] tabular-nums sm:text-xl">
                  {reviewRating.toFixed(2)}
                </p>
                <p className="mt-1 text-[11px] leading-none tracking-wider text-[#e9a400]" aria-label={t("listing_detail_stars_out_of_5_aria", { rating: reviewRating.toFixed(2) }, "{rating} out of 5 stars")}>
                  ★★★★★
                </p>
              </div>
              <div className="h-7 w-px bg-zinc-200" aria-hidden="true" />
              <button
                type="button"
                onClick={onScrollToReviews}
                className="rounded-md text-center transition-colors hover:text-[#727272] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f] cursor-pointer"
                aria-label={reviewCount === 1
                  ? t("listing_detail_read_review_one_aria", { count: reviewCount }, "Read {count} review")
                  : t("listing_detail_read_review_many_aria", { count: reviewCount }, "Read {count} reviews")}
              >
                <p className="text-lg font-medium leading-none text-[#1f1f1f] tabular-nums sm:text-xl">
                  {reviewCount}
                </p>
                <p className="mt-1 text-xs font-normal text-[#727272] underline underline-offset-2">
                  {reviewCount === 1
                    ? t("listing_detail_review_one", "Review")
                    : t("listing_detail_review_many", "Reviews")}
                </p>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. Compact Hosted By Row */}
      <section className="flex items-center gap-4 border-b border-zinc-200/80 py-6">
        {hostProfileHref ? (
          <Link
            href={hostProfileHref}
            aria-label={t("listing_detail_view_named_host_profile_aria", { name: host?.name || t("listing_detail_host_lower", "host") }, "View {name}'s profile")}
            onClick={() => {
              trackListingEvent({
                eventType: "host_profile_clicked",
                propertyId: listingId,
                metadata: { hostId: host?.id, source: "summary_avatar" },
              });
            }}
            className="shrink-0 cursor-pointer rounded-full transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f]"
          >
            {host?.image && !hostImageFailed ? (
              <img
                src={host.image}
                alt={host.name || t("book_host", "Host")}
                onError={onHostImageError}
                className="size-11 shrink-0 rounded-full border border-zinc-200 object-cover sm:size-12"
              />
            ) : (
              <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-base font-medium text-amber-900 sm:size-12">
                {(host?.name || "H")[0].toUpperCase()}
              </div>
            )}
          </Link>
        ) : host?.image && !hostImageFailed ? (
          <img
            src={host.image}
            alt={host.name || t("book_host", "Host")}
            onError={onHostImageError}
            className="size-11 shrink-0 rounded-full border border-zinc-200 object-cover sm:size-12"
          />
        ) : (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-base font-medium text-amber-900 sm:size-12">
            {(host?.name || "H")[0].toUpperCase()}
          </div>
        )}

        <div className="min-w-0">
          <h3 className="text-base font-medium text-[#1f1f1f]">
            {hostProfileHref ? (
              <Link
                href={hostProfileHref}
                onClick={() => {
                  trackListingEvent({
                    eventType: "host_profile_clicked",
                    propertyId: listingId,
                    metadata: { hostId: host?.id, source: "summary_title" },
                  });
                }}
                className="cursor-pointer underline-offset-2 hover:underline"
              >
                {t("listing_detail_hosted_by", { name: host?.name || t("listing_detail_homyz_host", "Homyz host") }, "Hosted by {name}")}
              </Link>
            ) : (
              t("listing_detail_hosted_by", { name: host?.name || t("listing_detail_homyz_host", "Homyz host") }, "Hosted by {name}")
            )}
          </h3>
          <p className="mt-0.5 text-sm font-normal text-[#727272]">
            {host?.isSuperhost ? t("home_superhost", "Superhost") : t("listing_detail_homyz_host", "Homyz host")}
            {hostSince ? ` · ${t("listing_detail_hosting_since", { date: hostSince }, "Hosting since {date}")}` : ""}
          </p>
        </div>
      </section>

      {/* 3. Property Highlights (Clean borderless icons) */}
      {trustHighlights.length > 0 && (
        <section className="space-y-4 border-b border-zinc-200/80 py-6" aria-label={t("listing_detail_property_highlights_aria", "Property highlights")}>
          {trustHighlights.map((highlight) => (
            <div key={highlight.title} className="flex items-start gap-4">
              <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center">
                <OverviewHighlightIcon name={highlight.icon} />
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium text-[#1f1f1f]">{highlight.title}</h3>
                <p className="mt-0.5 text-sm font-normal leading-5 text-[#727272]">{highlight.description}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 4. About this place */}
      {normalizedDescription && (
        <section className="border-b border-zinc-200/80 py-7">
          <h3 className="text-[22px] font-medium leading-7 text-[#1f1f1f]">
            {t("listing_detail_about_place", "About this place")}
          </h3>
          <p className="mt-3 line-clamp-5 whitespace-pre-line break-words text-[15px] font-normal leading-6 text-[#1f1f1f] sm:text-base">
            {normalizedDescription}
          </p>
          {(normalizedDescription.length > 200 || aboutLocationDetailsLength > 0) && (
            <button
              type="button"
              onClick={onOpenDescriptionModal}
              className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#1f1f1f] underline underline-offset-4 transition-colors hover:text-[#727272] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f] cursor-pointer"
            >
              <span>{t("listing_detail_show_more", "Show more")}</span>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4">
                <path d="m7.5 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </section>
      )}

      {/* 5. Where you'll sleep (from structured listing rooms when bed data exists) */}
      {sleepingRooms.length > 0 && (
        <section className="border-b border-zinc-200/80 py-7" aria-labelledby="where-you-sleep-heading">
          <h3 id="where-you-sleep-heading" className="text-[22px] font-medium leading-7 text-[#1f1f1f]">
            {t("listing_detail_where_youll_sleep", "Where you'll sleep")}
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {sleepingRooms.map((room) => (
              <div
                key={room.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="size-6 text-[#1f1f1f]">
                  <path d="M3 18v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5" strokeLinecap="round" />
                  <path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 16h18" strokeLinecap="round" />
                </svg>
                <div className="mt-4">
                  <p className="text-sm font-medium text-[#1f1f1f]">{room.title}</p>
                  <p className="mt-0.5 text-xs font-normal text-[#727272]">{room.bedSummary}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. What this place offers (Amenities, borderless clean icons) */}
      <section className="border-b border-zinc-200/80 py-7" aria-labelledby="what-place-offers-heading">
        <h3 id="what-place-offers-heading" className="text-[22px] font-medium leading-7 text-[#1f1f1f]">
          {t("listing_detail_what_place_offers", "What this place offers")}
        </h3>
        {categorizedAmenities.length === 0 ? (
          <p className="mt-2 text-sm font-normal text-[#727272]">
            {t("listing_detail_no_amenities", "This host has not listed any amenities yet.")}
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3.5 text-[#1f1f1f] sm:grid-cols-2">
              {categorizedAmenities.slice(0, 8).map((am) => (
                <div key={am.id} className="flex min-w-0 items-center gap-3.5">
                  <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center text-[#1f1f1f]">
                    <AmenityIcon id={am.id} className="size-5" />
                  </span>
                  <span className="break-words text-[15px] font-normal leading-5 text-[#1f1f1f]">
                    {t(getAmenityTranslationKey(am.id) as TranslationKey, am.label)}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenAllAmenitiesModal}
              className="mt-6 rounded-lg border border-[#1f1f1f] bg-white px-5 py-2.5 text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f] cursor-pointer"
            >
              {categorizedAmenities.length > 8
                ? t("listing_detail_show_all_n_amenities", { count: categorizedAmenities.length }, "Show all {count} amenities")
                : t("listing_detail_show_all_amenities", "Show all amenities")}
            </button>
          </>
        )}
      </section>
    </>
  );
});
