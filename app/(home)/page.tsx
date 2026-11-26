import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { HomeView } from "@/components/home/home-view";
import { homepageService, type HomepageSection } from "@/services/homepage.service";
import { getSessionUser } from "@/lib/auth/session";
import { resolveSearchContext, type SearchContext } from "@/lib/location/search-context";
import {
  parseServerLastSearch,
  parseServerRecentSearches,
  LAST_SEARCH_COOKIE,
  RECENT_SEARCHES_COOKIE,
} from "@/lib/storage/client-history";
import {
  getUserPrimarySearchInterest,
  getUserRecentSearches,
} from "@/services/search-analytics.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Homyz - Book cozy stays that feel like home",
  description:
    "Explore hand-picked apartments, lofts, villas, and cozy homes across Riyadh, Jeddah, and top destinations worldwide.",
  openGraph: {
    title: "Homyz - Book cozy stays that feel like home",
    description:
      "Book cozy stays that feel like home. Explore top destinations and hand-picked properties.",
    siteName: "Homyz",
  },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{
    destination?: string;
    city?: string;
    placeName?: string;
    placeId?: string;
    locationType?: string;
    fullAddress?: string;
    lat?: string;
    lng?: string;
    radius?: string;
    checkIn?: string;
    checkOut?: string;
    guests?: string;
    adults?: string;
    children?: string;
    infants?: string;
    pets?: string;
    ip?: string;
    country?: string;
    clear?: string;
  }>;
}) {
  let sections: HomepageSection[] = [];
  let recentSearchSections: HomepageSection[] = [];
  let trendingLocations: Awaited<ReturnType<typeof homepageService.getHomepageData>>["trendingLocations"] = [];
  let featuredDestinations: Awaited<ReturnType<typeof homepageService.getHomepageData>>["featuredDestinations"] = null;
  let campaignPlacements: Awaited<ReturnType<typeof homepageService.getHomepageData>>["campaignPlacements"] = [];
  let marketingSections: Awaited<ReturnType<typeof homepageService.getHomepageData>>["marketingSections"] = [];
  let mode: "DEFAULT" | "SEARCH" = "DEFAULT";
  let resolvedContext: SearchContext | null = null;
  const user = await getSessionUser();

  try {
    const params = await searchParams;
    const headerStore = await headers();
    // These values are accepted only when a known edge has already added its
    // own request marker. Client-supplied forwarded/IP headers are otherwise
    // untrusted and must not affect homepage location.
    const isTrustedEdge = process.env.VERCEL === "1" || Boolean(headerStore.get("x-vercel-id")) || Boolean(headerStore.get("cf-ray"));
    const forwardedFor = isTrustedEdge ? headerStore.get("x-forwarded-for") : null;
    const realIp = isTrustedEdge ? headerStore.get("x-real-ip") || headerStore.get("cf-connecting-ip") : null;
    const requestIp = forwardedFor ? forwardedFor.split(",")[0].trim() : realIp || null;
    const trustedIpCityHeader = isTrustedEdge ? headerStore.get("x-vercel-ip-city") || headerStore.get("cf-ipcity") : null;
    let trustedIpCity: string | null = null;
    if (trustedIpCityHeader) {
      try {
        trustedIpCity = decodeURIComponent(trustedIpCityHeader).trim().slice(0, 80) || null;
      } catch {
        trustedIpCity = trustedIpCityHeader.trim().slice(0, 80) || null;
      }
    }

    const isExplicitClear = params.clear === "true" || params.clear === "1";
    const hasExplicitUrlSearch = Boolean(
      params.destination ||
        params.city ||
        params.placeName ||
        (params.lat && params.lng) ||
        params.checkIn ||
        params.checkOut,
    );

    if (!isExplicitClear) {
      if (hasExplicitUrlSearch) {
        resolvedContext = await resolveSearchContext({
          destination: params.destination,
          city: params.city,
          placeName: params.placeName,
          placeId: params.placeId,
          locationType: params.locationType,
          fullAddress: params.fullAddress,
          lat: params.lat,
          lng: params.lng,
          radius: params.radius,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          guests: params.guests,
          adults: params.adults,
          children: params.children,
          infants: params.infants,
          pets: params.pets,
        });
      } else {
        // Read persisted last search context from cookie for SSR zero-flicker restoration
        const cookieStore = await cookies();
        const cookieValue = cookieStore.get(LAST_SEARCH_COOKIE)?.value;
        const persisted = parseServerLastSearch(cookieValue);
        if (persisted) {
          resolvedContext = persisted;
        }
      }
    }

    // Only explicit search in URL parameters triggers SEARCH mode.
    // If the user visits the homepage root without explicit URL search params,
    // mode is DEFAULT, showcasing all rich, professional discovery rows.
    const hasSearch = Boolean(hasExplicitUrlSearch);
    const parsedLat = params.lat
      ? Number(params.lat)
      : resolvedContext?.latitude ?? null;
    const parsedLng = params.lng
      ? Number(params.lng)
      : resolvedContext?.longitude ?? null;

    // Concurrently fetch homepage discovery and recent search sections in parallel
    const resolveRecentSearches = async () => {
      if (isExplicitClear) return { searches: [], primaryLocationQuery: null };
      if (user?.id) {
        const [userRecent, primaryInterest] = await Promise.all([
          getUserRecentSearches(user.id),
          getUserPrimarySearchInterest(user.id),
        ]);
        const primaryLocationQuery = primaryInterest
          ? (
            primaryInterest.city ||
            primaryInterest.displayName ||
            primaryInterest.query ||
            ""
          ).trim() || null
          : null;
        if (userRecent.length) {
          // Place the strongest decayed interest first while retaining the
          // existing recency-ordered history for the rest of discovery.
          const primaryKey = primaryLocationQuery?.toLowerCase();
          return {
            primaryLocationQuery,
            searches: primaryKey
              ? [
                ...userRecent.filter((item) =>
                  (item.city || item.displayName || item.query || "").trim().toLowerCase() === primaryKey,
                ),
                ...userRecent.filter((item) =>
                  (item.city || item.displayName || item.query || "").trim().toLowerCase() !== primaryKey,
                ),
              ]
              : userRecent,
          };
        }
      }
      const cookieStore = await cookies();
      const recentCookie = cookieStore.get(RECENT_SEARCHES_COOKIE)?.value;
      const searches = parseServerRecentSearches(recentCookie);
      const primary = searches[0];
      return {
        searches,
        primaryLocationQuery: primary
          ? (primary.city || primary.displayName || primary.query || "").trim() || null
          : null,
      };
    };

    const recentSearchesPromise = resolveRecentSearches().then(async ({ searches, primaryLocationQuery }) => {
      if (!searches.length) return [];
      return homepageService.getRecentSearchSections({
        searches,
        userId: user?.id,
        currentLocationQuery: hasSearch
          ? (resolvedContext?.city || resolvedContext?.displayName || undefined)
          : undefined,
        primaryLocationQuery: hasSearch ? undefined : primaryLocationQuery,
        limit: 4,
      });
    });

    const homepagePromise = homepageService.getHomepageData({
      city: hasSearch
        ? (params.city || params.destination || params.placeName || resolvedContext?.city || undefined)
        : undefined,
      userId: user?.id,
      searchContext: hasSearch ? resolvedContext : null,
      requestContext: {
        city: hasSearch ? (params.city || params.destination || resolvedContext?.city || null) : null,
        destination: hasSearch ? (params.destination || params.city || resolvedContext?.displayName || null) : null,
        placeName: hasSearch ? (params.placeName || resolvedContext?.displayName || null) : null,
        lat: hasSearch && Number.isFinite(parsedLat) ? parsedLat : null,
        lng: hasSearch && Number.isFinite(parsedLng) ? parsedLng : null,
        ip: requestIp,
        ipCity: trustedIpCity,
        country: hasSearch ? (params.country || resolvedContext?.country || null) : null,
      },
      requestHeaders: headerStore,
      deferOffscreenProperties: true,
      initialLoadedSectionsCount: 2,
    });

    const [homepage, resolvedRecentSearchSections] = await Promise.all([
      homepagePromise,
      recentSearchesPromise,
    ]);

    sections = homepage.sections;
    trendingLocations = homepage.trendingLocations;
    featuredDestinations = homepage.featuredDestinations;
    campaignPlacements = homepage.campaignPlacements;
    marketingSections = homepage.marketingSections ?? [];
    recentSearchSections = resolvedRecentSearchSections;
    mode = hasSearch ? "SEARCH" : "DEFAULT";
  } catch (error) {
    console.error("Failed to load homepage discovery data:", error);
  }

  return (
    <HomeView
      sections={sections}
      recentSearchSections={recentSearchSections}
      trendingLocations={trendingLocations}
      featuredDestinations={featuredDestinations}
      campaignPlacements={campaignPlacements}
      marketingSections={marketingSections}
      canFavorite={Boolean(user)}
      mode={mode}
      searchContext={resolvedContext}
    />
  );
}
