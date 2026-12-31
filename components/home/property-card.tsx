"use client";

import React, { useEffect, useRef, useState, memo } from "react";
import Image from "next/image";
import { WishlistButton } from "@/components/wishlist/WishlistButton";
import Link from "next/link";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  toPropertyCardPricingViewModel,
  type PropertyCardPricingViewModel,
} from "@/lib/booking/property-card-pricing";
import { SuperhostBadge } from "@/components/badges/superhost-badge";
import { GuestFavoriteBadge } from "@/components/badges/guest-favorite-badge";
import { getPropertyTypeLabel } from "@/lib/constants/listing-enums";
import { isNextImageOptimizable } from "@/lib/media/next-image-safety";

export interface PropertyCardData {
  id: string;
  slug?: string | null;
  name: string;
  image?: string | null;
  imageUrl?: string | null;
  subtitle?: string;
  pricePerNight?: number | string | null;
  price?: string | number;
  currency?: string;
  isFavorite?: boolean;
  initialFavorite?: boolean;
  canFavorite?: boolean;
  isGuestFavorite?: boolean;
  isSuperhost?: boolean;
  badge?: "guest_favorite" | "superhost" | "featured" | null;
  /** A verified campaign offer supplied only for this campaign's eligible listings. */
  campaignOffer?: string;
  averageRating?: number | string | null;
  rating?: string | number | null;
  reviewCount?: number | null;
  reviewsCount?: number | null;
  city?: string | null;
  country?: string | null;
  guests?: number;
  propertyType?: string | null;
  alternativeDates?: string | null;
  discounts?: unknown;
  isNewListing?: boolean;
  createdAt?: string | Date | null;
  pricing?: PropertyCardPricingViewModel;
  href?: string;
  priority?: boolean;
  eager?: boolean;
}

const CARD_IMAGE_SIZES =
  "(max-width: 639px) 46vw, (max-width: 767px) 32vw, (max-width: 1023px) 24vw, (max-width: 1279px) 19vw, (max-width: 1535px) 16vw, 14vw";

function PropertyCardComponent({
  id,
  slug,
  name,
  image,
  imageUrl,
  subtitle,
  pricePerNight,
  price,
  rating,
  averageRating,
  reviewCount,
  reviewsCount,
  badge,
  campaignOffer,
  isGuestFavorite,
  isSuperhost,
  city,
  country,
  guests,
  propertyType,
  currency,
  alternativeDates,
  discounts,
  isNewListing,
  createdAt,
  pricing: propPricing,
  href,
  priority,
  eager,
}: PropertyCardData) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [imageError, setImageError] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const rawPrice = pricePerNight ?? price;
  const formattedPrice =
    typeof rawPrice === "number" ? formatPrice(rawPrice, currency) : rawPrice;

  const cardPricing =
    propPricing ??
    toPropertyCardPricingViewModel(
      {
        id,
        price: typeof rawPrice === "number" ? rawPrice : Number(rawPrice) || 0,
        country,
        discounts,
        isNewListing,
        createdAt,
      },
      {
        currency,
      },
    );

  const displaySubtitle =
    subtitle ||
    (city ? `${city}${country ? `, ${country}` : ""}` : country || t("book_location_unavailable", "Location unavailable"));

  const rawImage = image || imageUrl;
  const displayImage = rawImage && !imageError ? rawImage : null;

  // Catch SSR images that failed before React hydration attached onError
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete || img.naturalWidth !== 0) return;
    const frame = requestAnimationFrame(() => setImageError(true));
    return () => cancelAnimationFrame(frame);
  }, [displayImage]);

  const resolvedRating = averageRating ?? rating;
  const numericRating =
    resolvedRating != null && !isNaN(Number(resolvedRating)) && Number(resolvedRating) > 0
      ? Number(resolvedRating)
      : null;
  const resolvedReviews = reviewCount ?? reviewsCount ?? null;

  const showGuestFavorite = isGuestFavorite === true;
  const showSuperhost = isSuperhost === true;
  const showFeatured = !showGuestFavorite && !showSuperhost && badge === "featured";
  const targetHref = href || `/listings/${slug || id}`;

  return (
    <Link
      href={targetHref}
      className="group motion-card block h-full cursor-pointer rounded-[16px] bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F] focus-visible:ring-offset-2 sm:rounded-[20px]"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-[16px] bg-zinc-100 sm:rounded-[20px]">
        {displayImage ? (
          <Image
            ref={imgRef}
            alt={name || t("home_property_photo_alt", "Property photo")}
            fill
            sizes={CARD_IMAGE_SIZES}
            quality={75}
            unoptimized={!isNextImageOptimizable(displayImage)}
            className="object-cover transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
            src={displayImage}
            onError={() => setImageError(true)}
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth === 0) setImageError(true);
            }}
            loading={priority || eager ? "eager" : "lazy"}
            decoding="async"
            priority={Boolean(priority)}
            fetchPriority={priority ? "high" : undefined}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-zinc-50 text-[#727272]">
            <span className="mb-1 text-3xl">🏡</span>
            <span className="text-xs font-medium text-[#727272]">{t("home_photo_preview", "Photo preview")}</span>
          </div>
        )}

        {(showGuestFavorite || showSuperhost || showFeatured || campaignOffer) && (
          <div className="pointer-events-none absolute left-2 top-2 z-20 flex max-w-[calc(100%-4.25rem)] flex-wrap items-center gap-1.5 sm:left-3 sm:top-3">
            {showGuestFavorite && (
              <GuestFavoriteBadge
                active={showGuestFavorite}
                compact
                label={t("home_guest_favorite") || "Guest favorite"}
                className="h-7 border-0 bg-white/95 px-2.5 text-[10px] text-[#1F1F1F] shadow-xs backdrop-blur-sm sm:px-3 sm:text-xs"
              />
            )}

            {showSuperhost && (
              <SuperhostBadge
                active
                compact
                label={t("home_superhost") || "Superhost"}
                className="h-[26px] border-0 bg-[#1F1F1F]/80 px-2 py-0.5 text-[10.5px] font-medium text-white shadow-xs backdrop-blur-md sm:px-2.5 sm:py-1 sm:text-xs"
              />
            )}

            {showFeatured && (
              <span className="inline-flex h-[26px] items-center gap-1 rounded-full border border-white/60 bg-white/60 px-2 py-0.5 text-[10px] font-medium text-[#1F1F1F] shadow-xs backdrop-blur-md sm:px-2.5 sm:py-1 sm:text-xs">
                {t("home_featured")}
              </span>
            )}

            {campaignOffer && (
              <span className="max-w-full truncate rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-medium text-amber-950 shadow-xs sm:text-xs" title={campaignOffer}>
                {campaignOffer}
              </span>
            )}
          </div>
        )}

        <WishlistButton listingId={id} className="right-1.5 top-1.5 h-9 w-9 sm:right-2 sm:top-2" />
      </div>

      <div className="px-0.5 pt-2 text-[#1f1f1f] sm:px-1 sm:pt-2.5">
        <h3 className="truncate text-[13px] font-medium leading-[1.25] text-[#1f1f1f] transition-colors group-hover:text-amber-950 sm:text-sm">
          {name || t("home_untitled_stay", "Untitled stay")}
        </h3>
        {alternativeDates ? (
          <p className="mt-1 inline-block truncate rounded-sm border border-amber-200/60 bg-amber-50/90 px-1.5 py-0.5 text-[10px] font-normal text-amber-800 sm:text-xs">
            🗓️ {alternativeDates}
          </p>
        ) : (
          <p className="mt-1 truncate text-[11px] font-normal leading-normal text-[#727272] sm:text-xs">
            {displaySubtitle}
          </p>
        )}
        <div className="mt-1 min-w-0 text-[11px] font-normal leading-normal text-[#1f1f1f] sm:text-xs">
          {cardPricing.hasDiscount && cardPricing.discountedDisplayPrice != null ? (
            <span className="flex min-w-0 items-baseline gap-1 truncate font-normal text-[#1F1F1F]">
              <span className="text-[10px] font-normal leading-4 text-[#727272] line-through sm:text-xs">
                {formatPrice(cardPricing.baseDisplayPrice, currency)}
              </span>
              <span className="font-medium">{formatPrice(cardPricing.discountedDisplayPrice, currency)}</span>
              <span className="text-[10px] font-normal leading-4 text-[#1f1f1f] sm:text-xs"> / {t("book_night", "night")}</span>
            </span>
          ) : (
            <span className="block truncate font-normal text-[#1F1F1F]">
              <span className="font-medium">{formattedPrice}</span>
              <span className="text-[10px] font-normal leading-4 text-[#1f1f1f] sm:text-xs"> / {t("book_night", "night")}</span>
            </span>
          )}

          {numericRating !== null ? (
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-normal text-[#1f1f1f] sm:text-xs">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-2.5 w-2.5 shrink-0 text-amber-500 sm:h-3 sm:w-3"
              >
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
              </svg>
              <span>
                {numericRating.toFixed(1)}
                {resolvedReviews != null && resolvedReviews > 0 ? (
                  <span className="font-normal text-[#1f1f1f]"> ({resolvedReviews})</span>
                ) : null}
              </span>
            </span>
          ) : (
            <span className="mt-1 block truncate text-[11px] font-normal text-[#727272] sm:text-xs">
              {guests ? t("home_up_to_guests", { count: guests }) : propertyType ? getPropertyTypeLabel(propertyType, t) : t("home_badge_stay", "Stay")}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export const PropertyCard = memo(PropertyCardComponent);
