import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listingService } from "@/services/listing.service";
import { seoService } from "@/services/seo.service";
import { JsonLdScript } from "@/components/seo/json-ld";
import { buildListingJsonLd } from "@/lib/seo/structured-data";
import { bookingService } from "@/services/booking.service";
import { PublicListingDetailClient } from "./public-listing-detail-client";
import { cookies } from "next/headers";
import { LAST_SEARCH_COOKIE, parseServerLastSearch } from "@/lib/storage/client-history";
import { bookingDateKey, isBookingDatePast, parseBookingDate } from "@/lib/booking/booking-date";
import { campaignPublicService, type PublicCampaignContext } from "@/services/campaign-public.service";
import { getSessionUser } from "@/lib/auth/session";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { headers } from "next/headers";
import { reviewService } from "@/services/review.service";
import { getPublicListingBookedDateRanges } from "@/lib/booking/booked-dates-query";
import { shiftBookingDateKey } from "@/lib/booking/booking-date";

interface ListingDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    checkin?: string;
    checkIn?: string;
    startDate?: string;
    checkout?: string;
    checkOut?: string;
    endDate?: string;
    guests?: string;
    adults?: string;
    children?: string;
    infants?: string;
    pets?: string;
    specialOfferId?: string;
    campaign?: string;
  }>;
}

function firstDefined(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => value !== undefined);
}

function isValidDateKey(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseBookingDate(value);
  return !Number.isNaN(date.getTime()) && bookingDateKey(date) === value;
}

function parseGuestParam(
  value: string | undefined,
  label: string,
  minimum: number,
  maximum: number,
): { value?: number; error?: string } {
  if (value === undefined) return {};
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    return { error: `${label} must be a whole number between ${minimum} and ${maximum}.` };
  }
  return { value: parsed };
}

/**
 * Resolve a listing by either its database `id` or human-readable `customSlug`.
 * Fast-paths slug lookups for slug-formatted identifiers to avoid double queries and 404 throws.
 */
const resolveListing = cache(async (idOrSlug: string) => {
  const isSlug = idOrSlug.includes("-") && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  if (isSlug) {
    try {
      return await listingService.getPublicListingBySlug(idOrSlug);
    } catch (error: unknown) {
      const status = error && typeof error === "object" && "status" in error
        ? (error as { status?: number }).status
        : undefined;
      if (status !== 404) throw error;
      return await listingService.getPublicListingById(idOrSlug);
    }
  }

  try {
    return await listingService.getPublicListingById(idOrSlug);
  } catch (error: unknown) {
    const status = error && typeof error === "object" && "status" in error
      ? (error as { status?: number }).status
      : undefined;
    if (status !== 404) throw error;
    return await listingService.getPublicListingBySlug(idOrSlug);
  }
});

export async function generateMetadata({ params }: ListingDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const listing = await resolveListing(id);
    return await seoService.resolveListingMetadata(listing);
  } catch {
    return {
      title: "Listing Details",
      description: "Explore vacation rentals on Homyz.",
      robots: { index: false, follow: false },
    };
  }
}

export default async function PublicListingPage({ params, searchParams }: ListingDetailPageProps) {
  const { id } = await params;
  const sp = await searchParams;
  const campaignId = sp.campaign?.trim() || undefined;

  // Stage 1: Fetch independent request context, listing details, and SEO config in parallel
  const [cookieStore, listingResult, seoBundle, campaignHeaders, campaignSession] = await Promise.all([
    cookies(),
    resolveListing(id).catch((err: unknown) => ({ __error: err })),
    seoService.getPublishedBundle(),
    campaignId ? headers() : Promise.resolve(null),
    campaignId ? getSessionUser() : Promise.resolve(null),
  ]);

  if (listingResult && "__error" in listingResult) {
    const error = listingResult.__error as { statusCode?: number; status?: number; message?: string } | null;
    if (error?.statusCode === 404 || error?.status === 404 || error?.message?.includes("not available")) {
      notFound();
    }
    console.error("Failed to load public listing:", listingResult.__error);
    notFound();
  }

  const listing = listingResult;
  if (!listing) {
    notFound();
  }

  const serverLastSearch = parseServerLastSearch(cookieStore.get(LAST_SEARCH_COOKIE)?.value);

  // Explicit URL values take precedence over persisted state, including invalid
  // values. Invalid selections are surfaced in the reservation card rather than
  // silently replaced with an older search.
  const explicitCheckIn = firstDefined(sp.checkIn, sp.checkin, sp.startDate);
  const explicitCheckOut = firstDefined(sp.checkOut, sp.checkout, sp.endDate);
  const hasExplicitDateSelection = explicitCheckIn !== undefined || explicitCheckOut !== undefined;
  const rawCheckIn = hasExplicitDateSelection ? explicitCheckIn : serverLastSearch?.checkIn || undefined;
  const rawCheckOut = hasExplicitDateSelection ? explicitCheckOut : serverLastSearch?.checkOut || undefined;
  let initialSelectionError: string | undefined;
  let searchCheckIn = isValidDateKey(rawCheckIn) ? rawCheckIn : undefined;
  let searchCheckOut = isValidDateKey(rawCheckOut) ? rawCheckOut : undefined;
  if ((rawCheckIn !== undefined || rawCheckOut !== undefined) && (!searchCheckIn || !searchCheckOut)) {
    initialSelectionError = "Check-in and check-out must be valid YYYY-MM-DD dates and must be provided together.";
    searchCheckIn = undefined;
    searchCheckOut = undefined;
  } else if (searchCheckIn && searchCheckOut && searchCheckOut <= searchCheckIn) {
    initialSelectionError = "Check-out must be after check-in.";
    searchCheckIn = undefined;
    searchCheckOut = undefined;
  } else if (searchCheckIn && isBookingDatePast(searchCheckIn)) {
    initialSelectionError = "Check-in cannot be in the past.";
    searchCheckIn = undefined;
    searchCheckOut = undefined;
  }

  const guestsParam = parseGuestParam(
    sp.guests !== undefined ? sp.guests : undefined,
    "Guests",
    1,
    50,
  );
  const adultsParam = parseGuestParam(sp.adults !== undefined ? sp.adults : undefined, "Adults", 1, 50);
  const childrenParam = parseGuestParam(sp.children !== undefined ? sp.children : undefined, "Children", 0, 50);
  const infantsParam = parseGuestParam(sp.infants !== undefined ? sp.infants : undefined, "Infants", 0, 5);
  const petsParam = parseGuestParam(sp.pets !== undefined ? sp.pets : undefined, "Pets", 0, 20);
  initialSelectionError ||= guestsParam.error || adultsParam.error || childrenParam.error || infantsParam.error || petsParam.error;
  const searchGuests = sp.guests !== undefined ? guestsParam.value : serverLastSearch?.guests || undefined;
  const searchAdults = sp.adults !== undefined ? adultsParam.value : serverLastSearch?.adults || undefined;
  const searchChildren = sp.children !== undefined ? childrenParam.value : serverLastSearch?.children || undefined;
  const searchInfants = sp.infants !== undefined ? infantsParam.value : serverLastSearch?.infants || undefined;
  const searchPets = sp.pets !== undefined ? petsParam.value : serverLastSearch?.pets || undefined;
  const specialOfferId = sp.specialOfferId || undefined;

  let campaign: PublicCampaignContext | null = null;
  if (campaignId && campaignHeaders) {
    const visitor = await getVisitorCountryFromRequest(campaignHeaders);
    campaign = await campaignPublicService.getPublishedCampaignForListing({
      campaignId,
      listingId: listing.id,
      visitorCountry: visitor.countryCode,
      guestId: campaignSession?.id,
    });
  }

  const now = new Date();
  const baseMonthStart = bookingDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const baseMonthEnd = bookingDateKey(new Date(now.getFullYear(), now.getMonth() + 2, 1));
  const availStartKey = searchCheckIn && searchCheckIn < baseMonthStart ? searchCheckIn : baseMonthStart;
  const selectedAvailEndKey = searchCheckOut || (searchCheckIn ? shiftBookingDateKey(searchCheckIn, 1) : "");
  const availEndKey = selectedAvailEndKey && selectedAvailEndKey > baseMonthEnd ? selectedAvailEndKey : baseMonthEnd;

  const effectiveGuests = (searchAdults || 0) + (searchChildren || 0) || searchGuests || 1;
  const hasQuoteDates = Boolean(
    searchCheckIn &&
    searchCheckOut &&
    /^\d{4}-\d{2}-\d{2}$/.test(searchCheckIn) &&
    /^\d{4}-\d{2}-\d{2}$/.test(searchCheckOut) &&
    searchCheckOut > searchCheckIn,
  );

  // Stage 2: Fetch initial availability window, client-only reviews page 1, review stats breakdown, and booking quote in parallel
  const [initialBookedDateRanges, initialReviewsPage, initialReviewStats, initialQuoteResult] = await Promise.all([
    getPublicListingBookedDateRanges({
      listingId: listing.id,
      rangeStartKey: availStartKey,
      rangeEndKey: availEndKey,
      blockedDates: listing.blockedDates,
    }).catch(() => undefined),
    listing.reviewsCount > 0
      ? reviewService.getListingReviews(listing.id, { page: 1, pageSize: 4 }).catch(() => null)
      : Promise.resolve({ reviews: [], total: 0, page: 1, totalPages: 0, hasMore: false }),
    listing.reviewsCount > 0
      ? reviewService.getReviewStats(listing.id).catch(() => null)
      : Promise.resolve(null),
    hasQuoteDates && searchCheckIn && searchCheckOut
      ? bookingService.getBookingQuote({
          listingId: listing.id,
          checkIn: searchCheckIn,
          checkOut: searchCheckOut,
          guests: effectiveGuests,
          pets: searchPets || 0,
          nonRefundable: false,
          specialOfferId,
          couponCode: campaign?.campaignType === "COUPON" ? campaign.couponCode || undefined : undefined,
          actor: campaignSession || undefined,
        })
          .then((quote) => ({ quote, error: undefined as string | undefined }))
          .catch((error: unknown) => ({
            quote: null,
            error: error instanceof Error ? error.message : "Unable to calculate price quotation.",
          }))
      : Promise.resolve({ quote: null, error: undefined as string | undefined }),
  ]);

  const initialQuote = initialQuoteResult.quote;
  const resolvedSelectionError = initialSelectionError || initialQuoteResult.error;

  const jsonLd = buildListingJsonLd({ bundle: seoBundle, listing });

  return (
    <div suppressHydrationWarning={process.env.NODE_ENV === "development"}>
      <JsonLdScript data={jsonLd} />
      <PublicListingDetailClient
        listing={listing}
        searchCheckIn={searchCheckIn}
        searchCheckOut={searchCheckOut}
        searchGuests={searchGuests}
        searchAdults={searchAdults}
        searchChildren={searchChildren}
        searchInfants={searchInfants}
        searchPets={searchPets}
        initialSelectionError={resolvedSelectionError}
        initialSpecialOfferId={specialOfferId}
        initialQuote={initialQuote}
        initialBookedDateRanges={initialBookedDateRanges}
        initialAvailabilityWindow={initialBookedDateRanges ? { start: availStartKey, end: availEndKey } : undefined}
        initialReviews={initialReviewsPage?.reviews}
        initialReviewsTotal={initialReviewsPage?.total}
        initialReviewStats={initialReviewStats ?? undefined}
        campaign={campaign}
      />
    </div>
  );
}
