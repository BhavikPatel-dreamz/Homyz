import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { HomeView } from "@/components/home/home-view";
import { JsonLdScript } from "@/components/seo/json-ld";
import { buildHomepageJsonLd } from "@/lib/seo/structured-data";
import { homepageService, type HomepageSection } from "@/services/homepage.service";
import { seoService } from "@/services/seo.service";
import { getSessionUser } from "@/lib/auth/session";
import { resolveSearchContext, type SearchContext } from "@/lib/location/search-context";
import {
  parseServerLastSearch,
  parseServerRecentSearches,
  LAST_SEARCH_COOKIE,
  RECENT_SEARCHES_COOKIE,
} from "@/lib/storage/client-history";
import {
  calculateSearchInterestScore,
  getUserRecentSearches,
} from "@/services/search-analytics.service";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { readHomepagePuckComposition, HOMEPAGE_PUCK_DOCUMENT_ID } from "@/lib/page-builder/homepage-puck";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const puck = await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID).catch(() => null);
  if (puck) return puckPageMetadata(puck, "/");
  return seoService.resolveStaticPublicRouteMetadata("/");
}

async function HomepageStructuredData() {
  let data: Array<Record<string, unknown>> | null = null;
  try {
    const [bundle, seoState] = await Promise.all([
      seoService.getPublishedBundle(),
      seoService.getAdminSeoState(),
    ]);
    if (seoState.generalSettings) {
      data = buildHomepageJsonLd(bundle, seoState.generalSettings);
    }
  } catch {
    // Structured data is optional and must not hold up the homepage.
  }
  return data ? <JsonLdScript data={data} /> : null;
}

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
        const cookieStore = await cookies();
        const cookieValue = cookieStore.get(LAST_SEARCH_COOKIE)?.value;
        const persisted = parseServerLastSearch(cookieValue);
        if (persisted) {
          resolvedContext = persisted;
        }
      }
    }

    const hasSearch = Boolean(hasExplicitUrlSearch);
    const parsedLat = params.lat
      ? Number(params.lat)
      : resolvedContext?.latitude ?? null;
    const parsedLng = params.lng
      ? Number(params.lng)
      : resolvedContext?.longitude ?? null;

    const resolveRecentSearches = async () => {
      if (isExplicitClear) return { searches: [], primaryLocationQuery: null };
      if (user?.id) {
        const userRecent = await getUserRecentSearches(user.id);
        const primaryInterest = userRecent
          .map((search, index) => ({ search, index, score: calculateSearchInterestScore(search) }))
          .sort((a, b) => b.score - a.score || a.index - b.index)[0]?.search ?? null;
        const primaryLocationQuery = primaryInterest
          ? (
            primaryInterest.city ||
            primaryInterest.displayName ||
            primaryInterest.query ||
            ""
          ).trim() || null
          : null;
        if (userRecent.length) {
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

  // Until a valid Puck revision is published, retain the established homepage
  // renderer and all of its dynamic services. Puck controls composition only.
  let puckComposition: ReturnType<typeof readHomepagePuckComposition> | undefined;
  try {
    const published = await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID);
    if (published) puckComposition = readHomepagePuckComposition(published.data);
  } catch (error) {
    console.error("Failed to resolve published homepage composition:", error);
  }

  return (
    <>
      <Suspense fallback={null}>
        <HomepageStructuredData />
      </Suspense>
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
        viewerId={user?.id ?? null}
        puckComposition={puckComposition}
      />
    </>
  );
}
