import React, { Suspense } from "react";
import type { Metadata } from "next";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui";
import { listingService } from "@/services/listing.service";
import type { SortBy } from "@/services/listing.service";
import { ListingsResultsClient } from "./listings-results-client";
import { getSessionUser } from "@/lib/auth/session";
import { favoriteService } from "@/services/favorite.service";
import { parsePublicListingSort } from "@/lib/listings/public-sort";
import { cookies, headers } from "next/headers";
import { LAST_SEARCH_COOKIE, parseServerLastSearch } from "@/lib/storage/client-history";
import { publicListingSearchFiltersSchema } from "@/lib/validation/public-listing-search";
import { MobileBottomNav } from "@/components/home/mobile-bottom-nav";
import { homepageService } from "@/services/homepage.service";
import { campaignPublicService, type PublicCampaignContext } from "@/services/campaign-public.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { seoService } from "@/services/seo.service";
import { JsonLdScript } from "@/components/seo/json-ld";
import { buildDestinationCanonicalPath } from "@/lib/seo/seo-config";
import { buildListingsCollectionJsonLd } from "@/lib/seo/structured-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const sp = await searchParams;
  return seoService.resolveListingsDiscoveryMetadata({
    campaignId: sp.campaign?.trim() || undefined,
    destination: sp.destination || sp.location || sp.city || undefined,
    city: sp.city || sp.destination || sp.location || undefined,
    country: sp.country || undefined,
    page: sp.page,
    allParams: sp,
  });
}

interface SearchPageProps {
  searchParams: Promise<{
    location?: string;
    city?: string;
    country?: string;
    countryCode?: string;
    destination?: string;
    placeName?: string;
    fullAddress?: string;
    lat?: string;
    lng?: string;
    radius?: string;
    placeId?: string;
    locationType?: string;
    checkin?: string;
    checkIn?: string;
    startDate?: string;
    checkout?: string;
    checkOut?: string;
    endDate?: string;
    dateMode?: string;
    dateFlex?: string;
    dateFlexibility?: string;
    stay?: string;
    flexibleDuration?: string;
    months?: string;
    flexibleMonths?: string;
    guests?: string;
    adults?: string;
    children?: string;
    infants?: string;
    pets?: string;
    placeCategory?: string;
    category?: string;
    propertyType?: string;
    propertyTypes?: string;
    listingType?: string;
    minPrice?: string;
    maxPrice?: string;
    amenities?: string;
    accessibility?: string;
    languages?: string;
    bedrooms?: string;
    bathrooms?: string;
    beds?: string;
    instantBook?: string;
    featured?: string;
    sortBy?: string;
    page?: string;
    neLat?: string;
    neLng?: string;
    swLat?: string;
    swLng?: string;
    north?: string;
    south?: string;
    east?: string;
    west?: string;
    source?: string;
    cmsSection?: string;
    campaign?: string;
  }>;
}

export default async function ListingsSearchPage({ searchParams }: SearchPageProps) {
  const sp = await searchParams;

  const cookieStore = await cookies();
  const serverLastSearch = parseServerLastSearch(cookieStore.get(LAST_SEARCH_COOKIE)?.value);

  const firstPresent = (...values: Array<string | undefined>) => values.find((value) => value !== undefined);
  const numberParam = (value: string | undefined): number | undefined => {
    if (value === undefined) return undefined;
    const trimmed = value.trim();
    return trimmed ? Number(trimmed) : Number.NaN;
  };

  // A CMS collection link must stay self-describing: its URL is shareable and its
  // filters come from the published section, never from an unrelated earlier
  // search saved in the visitor's cookie.
  const isCmsSectionPage = Boolean(sp.cmsSection?.trim() || sp.campaign?.trim());
  const persistedSearch = isCmsSectionPage ? undefined : serverLastSearch;

  // An explicitly supplied URL value always wins over persisted state, including
  // invalid values. That lets validation display a correction instead of silently
  // falling back to an older, unrelated search.
  const destination = firstPresent(sp.location, sp.destination, sp.city);
  const city = firstPresent(sp.city, sp.location, sp.destination);
  const country = sp.country !== undefined ? sp.country : sp.countryCode !== undefined ? sp.countryCode : persistedSearch?.country || undefined;
  const placeName = firstPresent(sp.placeName, sp.location, sp.destination, sp.city);
  const lat = numberParam(sp.lat);
  const lng = numberParam(sp.lng);
  const radiusKm = numberParam(sp.radius);
  const placeId = sp.placeId || undefined;
  const locationType = sp.locationType || undefined;
  const explicitCheckIn = firstPresent(sp.checkIn, sp.checkin, sp.startDate);
  const explicitCheckOut = firstPresent(sp.checkOut, sp.checkout, sp.endDate);
  const checkIn = explicitCheckIn !== undefined ? explicitCheckIn : persistedSearch?.checkIn || undefined;
  const checkOut = explicitCheckOut !== undefined ? explicitCheckOut : persistedSearch?.checkOut || undefined;
  const dateMode = sp.dateMode === "months" ? "flexible" : sp.dateMode || undefined;
  const dateFlexibility = numberParam(firstPresent(sp.dateFlex, sp.dateFlexibility));
  const flexibleDuration = firstPresent(sp.stay, sp.flexibleDuration);
  const flexibleMonthsRaw = firstPresent(sp.months, sp.flexibleMonths);
  const flexibleMonths = flexibleMonthsRaw?.split(",").map((month) => month.trim()).filter(Boolean);
  const guests = sp.guests !== undefined ? numberParam(sp.guests) : persistedSearch?.guests || undefined;
  const adults = sp.adults !== undefined ? numberParam(sp.adults) : persistedSearch?.adults || undefined;
  const children = sp.children !== undefined ? numberParam(sp.children) : persistedSearch?.children || undefined;
  const infants = sp.infants !== undefined ? numberParam(sp.infants) : persistedSearch?.infants || undefined;
  const pets = sp.pets !== undefined ? numberParam(sp.pets) : persistedSearch?.pets || undefined;
  const placeCategory = sp.placeCategory || sp.category || undefined;
  const propertyType = sp.propertyType || undefined;
  const propertyTypes = sp.propertyTypes ? sp.propertyTypes.split(",").filter(Boolean) : undefined;
  const listingType = sp.listingType || undefined;
  const minPrice = numberParam(sp.minPrice);
  const maxPrice = numberParam(sp.maxPrice);
  const amenities = sp.amenities ? sp.amenities.split(",").filter(Boolean) : undefined;
  const accessibility = sp.accessibility ? sp.accessibility.split(",").filter(Boolean) : undefined;
  const languages = sp.languages ? sp.languages.split(",").filter(Boolean) : undefined;
  const bedrooms = numberParam(sp.bedrooms);
  const bathrooms = numberParam(sp.bathrooms);
  const beds = numberParam(sp.beds);
  const instantBook = sp.instantBook === "true" ? true : undefined;
  const featured = sp.featured === "true" ? true : undefined;
  const sortBy: SortBy | undefined = parsePublicListingSort(sp.sortBy);
  const page = sp.page !== undefined ? numberParam(sp.page) : 1;
  const cmsSectionId = sp.cmsSection?.trim() || undefined;
  const campaignId = sp.campaign?.trim() || undefined;

  // Map bounds (for map-based search, supports both neLat/neLng/swLat/swLng and north/east/south/west)
  const rawNorth = firstPresent(sp.neLat, sp.north);
  const rawEast = firstPresent(sp.neLng, sp.east);
  const rawSouth = firstPresent(sp.swLat, sp.south);
  const rawWest = firstPresent(sp.swLng, sp.west);
  const hasSomeMapBounds = [rawNorth, rawEast, rawSouth, rawWest].some((value) => value !== undefined);
  const hasAllMapBounds = [rawNorth, rawEast, rawSouth, rawWest].every((value) => value !== undefined);
  const mapBounds = hasAllMapBounds
    ? {
        neLat: numberParam(rawNorth),
        neLng: numberParam(rawEast),
        swLat: numberParam(rawSouth),
        swLng: numberParam(rawWest),
      }
    : undefined;

  const LIMIT = 20;

  let result: Awaited<ReturnType<typeof listingService.searchPublicListings>> = {
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
    priceRange: undefined,
  };

  let hasError = hasSomeMapBounds && !hasAllMapBounds;
  let errorMessage = hasError ? "All four map bounds must be provided together." : undefined;
  let user: Awaited<ReturnType<typeof getSessionUser>> = null;
  let campaign: PublicCampaignContext | null = null;
  const userPromise = getSessionUser().catch(() => null);
  const searchFilters = {
    destination,
    country,
    lat,
    lng,
    radiusKm,
    placeId,
    locationType,
    city,
    placeName,
    checkIn,
    checkOut,
    dateMode,
    dateFlexibility,
    flexibleDuration,
    flexibleMonths,
    guests,
    adults,
    children,
    infants,
    pets,
    placeCategory,
    propertyType,
    propertyTypes,
    listingType,
    minPrice,
    maxPrice,
    amenities,
    accessibilityFeatures: accessibility,
    languages,
    bedrooms,
    bathrooms,
    beds,
    instantBook,
    featured,
    sortBy,
    mapBounds,
    page,
    limit: LIMIT,
  };
  const searchValidation = publicListingSearchFiltersSchema.safeParse(searchFilters);
  const searchPromise = !cmsSectionId && !campaignId && !hasError && searchValidation.success
    ? listingService.searchPublicListings(searchValidation.data)
    : !cmsSectionId && !campaignId
      ? Promise.reject(
        hasError
          ? new Error(errorMessage)
          : searchValidation.error,
      )
      : null;

  try {
    user = await userPromise;
    if (campaignId) {
      const visitor = await getVisitorCountryFromRequest(await headers());
      const campaignResults = await campaignPublicService.getPublishedCampaignResults({
        campaignId,
        guestId: user?.id,
      visitorCountry: visitor.countryCode,
      destination,
      country,
      page,
        limit: LIMIT,
      });
      if (!campaignResults) {
        hasError = true;
        errorMessage = "This campaign is no longer available to you.";
      } else {
        campaign = campaignResults.campaign;
        result = {
          items: await listingService.getPublicCardsByIds(campaignResults.listingIds, LIMIT),
          total: campaignResults.total,
          page: campaignResults.page,
          totalPages: campaignResults.totalPages,
          priceRange: undefined,
          locationContextName: campaign.heading,
        };
      }
    } else if (cmsSectionId) {
      const cmsSection = await homepageService.getPublishedCmsSectionResults({
        sectionId: cmsSectionId,
        page,
        limit: LIMIT,
        requestHeaders: await headers(),
      });
      if (cmsSection) {
        result = {
          items: await listingService.getPublicCardsByIds(cmsSection.listingIds, LIMIT),
          total: cmsSection.totalCount,
          page: cmsSection.page,
          totalPages: Math.max(1, Math.ceil(cmsSection.totalCount / LIMIT)),
          priceRange: undefined,
          locationContextName: cmsSection.title,
        };
      }
    } else {
      result = await searchPromise!;
    }
  } catch (err) {
    console.error("Search query failed:", err);
    hasError = true;
    if (searchValidation.success === false) {
      errorMessage = searchValidation.error.issues[0]?.message || "Please correct your search and try again.";
    }
  }

  // Load favorites for logged-in users (only for the items on this page)
  let favoriteIds = new Set<string>();
  if (user?.id && result.items.length > 0) {
    try {
      favoriteIds = await favoriteService.getFavoriteListingIds(
        user.id,
        result.items.map((i) => i.id),
      );
    } catch {
      // favorites are non-critical
    }
  }

  const currentFilters = {
    city,
    country,
    placeName,
    lat,
    lng,
    radiusKm,
    placeId,
    locationType,
    checkIn,
    checkOut,
    dateMode,
    dateFlexibility,
    flexibleDuration,
    flexibleMonths,
    guests,
    adults,
    children,
    infants,
    pets,
    placeCategory,
    propertyType,
    propertyTypes,
    listingType,
    minPrice,
    maxPrice,
    amenities,
    accessibility,
    languages,
    bedrooms,
    bathrooms,
    beds,
    instantBook,
    featured,
    sortBy,
  };

  const displayLocation = result.locationContextName || placeName || city || country;
  const seoBundle = await seoService.getPublishedBundle().catch(() => null);
  const collectionCanonicalPath = campaign
    ? `/listings?campaign=${encodeURIComponent(campaign.id)}`
    : city || destination
    ? buildDestinationCanonicalPath({
        city: city || destination || "",
        country: country || undefined,
      })
    : "/listings";
  const collectionJsonLd = seoBundle
    ? buildListingsCollectionJsonLd({
        bundle: seoBundle,
        canonicalPath: collectionCanonicalPath,
        title: campaign?.heading
          ? campaign.heading
          : displayLocation
          ? `Stays in ${displayLocation}`
          : "Stays & Vacation Rentals",
        description: campaign?.description || `Verified properties on ${seoBundle.siteName}.`,
        destinationCity: !campaign ? displayLocation || null : null,
        campaign: campaign ? { id: campaign.id, heading: campaign.heading } : null,
        listings: result.items.map((item) => ({
          id: item.id,
          customSlug: item.customSlug,
          title: item.title,
        })),
      })
    : null;

  return (
    <div className="listings-page flex min-h-screen flex-col overflow-x-clip bg-white font-sans text-[#1f1f1f] antialiased">
      {collectionJsonLd ? <JsonLdScript data={collectionJsonLd} /> : null}
      <AppHeader />

      <main className="w-full flex-1 pt-4 sm:pt-5 lg:pt-6 pb-28 sm:pb-32 lg:pb-16">
        <Container>
          <Suspense
            fallback={
              <div className="flex flex-col lg:flex-row gap-6 items-start">
                {/* Left section skeleton */}
                <div className="w-full lg:w-[58%] xl:w-[56%] min-w-0">
                  <div className="pb-4 border-b border-zinc-200/80 mb-5 animate-pulse">
                    <div className="h-7 w-72 bg-zinc-200 rounded-md mb-2" />
                    <div className="h-4 w-48 bg-zinc-200 rounded-md" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="rounded-[20px] border border-[#1f1f1f] overflow-hidden animate-pulse">
                        <div className="aspect-[4/3] bg-zinc-200 w-full" />
                        <div className="p-3.5 space-y-2">
                          <div className="h-3.5 bg-zinc-200 rounded w-3/4" />
                          <div className="h-3 bg-zinc-200 rounded w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right sticky map skeleton (Desktop) */}
                <div className="hidden lg:block w-full lg:w-[42%] xl:w-[44%] shrink-0 h-[calc(100vh-104px)] rounded-[20px] border border-[#1f1f1f] bg-zinc-100 animate-pulse" />
              </div>
            }
          >
            <ListingsResultsClient
              listings={result.items}
              total={result.total}
              page={result.page ?? page ?? 1}
              totalPages={result.totalPages ?? 1}
              priceRange={result.priceRange}
              currentFilters={currentFilters}
              favoriteIds={favoriteIds}
              locationContextName={displayLocation}
              targetCoords={result.targetCoords}
              appliedRadiusKm={result.appliedRadiusKm}
              isRadiusExpanded={result.isRadiusExpanded}
              hasError={hasError}
              errorMessage={errorMessage}
              source={sp.source}
              campaign={campaign}
            />
          </Suspense>
        </Container>
      </main>

      <MobileBottomNav />

      <Footer />
    </div>
  );
}
