"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppHeader } from "@/components/dashboard/app-header";
import { HeroSection } from "./hero-section";
import { HomePropertySection } from "./category-carousel";
import type { PropertyCardData } from "./property-card";
import { Footer } from "@/components/dashboard/footer";
import { LazySection } from "./lazy-section";
import { HomepageLoadingState } from "./home-section-skeleton";
import type { HomepageSection, TrendingLocation } from "@/services/homepage.service";
import type { SearchContext } from "@/lib/location/search-context";
import {
  getRecentlyViewedProperties,
  type ViewedPropertyItem,
  saveRecentSearchContext,
  getRecentSearchContexts,
  saveLastSearch,
  getLastSearch,
  clearLastSearch,
  shouldShowContinueSearching,
  buildListingDetailUrl,
  type PersistedSearchContext,
} from "@/lib/storage/client-history";
import { Container } from "../ui";
import { ContinueSearchingBar } from "./continue-searching-bar";
import { useLanguage } from "@/lib/i18n/language-context";
import { getPrimaryListingBadge } from "@/lib/listings/card-badge";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { getBrowserPublicCountry, persistVisitorCountry } from "@/lib/location/visitor-country-client";
import { CampaignPlacement } from "./campaign-placement";
import { MarketingSectionRenderer } from "@/components/cms/marketing-section-renderer";
import { isNextImageOptimizable } from "@/lib/media/next-image-safety";
import type { CampaignHomepagePlacement, MarketingHomepagePlacement } from "@/services/homepage.service";
import type { HomepagePuckCompositionItem } from "@/lib/page-builder/homepage-puck";

function DestinationCardImage({ src, alt }: { src: string; alt: string }) {
  const [imgSrc, setImgSrc] = useState(src || "/images/home/hero-banner.png");
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete || img.naturalWidth !== 0) return;
    if (imgSrc !== "/images/home/hero-banner.png") {
      const frame = requestAnimationFrame(() => setImgSrc("/images/home/hero-banner.png"));
      return () => cancelAnimationFrame(frame);
    }
  }, [imgSrc]);
  return (
    <Image
      ref={imgRef}
      src={imgSrc}
      alt={alt}
      fill
      sizes="(max-width: 639px) 46vw, (max-width: 767px) 32vw, (max-width: 1023px) 24vw, 15vw"
      quality={75}
      unoptimized={!isNextImageOptimizable(imgSrc)}
      className="object-cover transition-transform duration-300 group-hover:scale-105"
      loading="lazy"
      decoding="async"
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth === 0 && imgSrc !== "/images/home/hero-banner.png") {
          setImgSrc("/images/home/hero-banner.png");
        }
      }}
      onError={() => {
        if (imgSrc !== "/images/home/hero-banner.png") {
          setImgSrc("/images/home/hero-banner.png");
        }
      }}
    />
  );
}

export interface HomeViewProps {
  sections?: HomepageSection[];
  recentSearchSections?: HomepageSection[];
  trendingLocations?: TrendingLocation[];
  featuredDestinations?: { title: string; subtitle: string } | null;
  campaignPlacements?: CampaignHomepagePlacement[];
  marketingSections?: MarketingHomepagePlacement[];
  puckComposition?: HomepagePuckCompositionItem[];
  canFavorite?: boolean;
  viewerId?: string | null;
  mode?: "DEFAULT" | "SEARCH";
  searchContext?: SearchContext | null;
  /** @deprecated Homepage data is now grouped into server-provided sections. */
  initialListings?: Array<{
    id: string;
    title: string;
    city?: string | null;
    country?: string | null;
    price: number;
  }>;
}

type CurrentRecentBadgeState = Record<string, {
  isGuestFavorite: boolean;
  isSuperhost: boolean;
}>;

export function HomeView({
  sections = [],
  recentSearchSections = [],
  trendingLocations = [],
  featuredDestinations = null,
  campaignPlacements = [],
  marketingSections = [],
  puckComposition,
  canFavorite = false,
  viewerId = null,
  mode = "DEFAULT",
  searchContext = null,
}: HomeViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [isNavigatingSearch, startTransition] = useTransition();
  const [recentlyViewed, setRecentlyViewed] = useState<ViewedPropertyItem[]>([]);
  const recentlyViewedTotal = recentlyViewed.length;
  // Client history is only a display snapshot. Keep badge flags separate so
  // Recently Viewed always obtains its current qualification state in one
  // bounded backend request before rendering the row.
  const [currentRecentBadges, setCurrentRecentBadges] = useState<CurrentRecentBadgeState | null>(null);
  const [clientActiveContext, setClientActiveContext] = useState<SearchContext | PersistedSearchContext | null>(null);
  const [isCleared, setIsCleared] = useState(false);
  const activeContext = isCleared ? null : (clientActiveContext ?? searchContext);
  const [showContinueSearchingBar, setShowContinueSearchingBar] = useState(false);
  const [clientPastSearchSections, setClientPastSearchSections] = useState<HomepageSection[]>([]);
  const [destinationActiveIndex, setDestinationActiveIndex] = useState(0);
  const [destinationPageCount, setDestinationPageCount] = useState(1);
  const [destinationTrack, setDestinationTrack] = useState<HTMLDivElement | null>(null);
  const destinationTrackRef = useRef<HTMLDivElement>(null);
  const destinationSlideStepRef = useRef(260);
  const destinationScrollRafRef = useRef<number | null>(null);
  const pastSearchSections = clientPastSearchSections.length > 0 ? clientPastSearchSections : recentSearchSections;

  // A localhost request never reaches a deployment edge, so its server-side
  // IP is always local even if Chrome is connected through a VPN. Prefer the
  // browser's public (VPN) country there; production continues to use trusted
  // edge headers and a user-selected/device country as before.
  useEffect(() => {
    const refreshForCountryChange = () => router.refresh();
    window.addEventListener("homyz:visitor-country-change", refreshForCountryChange);

    const syncStoredOrPermittedLocation = async () => {
      const hostname = window.location.hostname;
      const isLocalDevelopment = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
      if (isLocalDevelopment) {
        const vpnCountry = await getBrowserPublicCountry();
        if (vpnCountry) {
          persistVisitorCountry(vpnCountry);
          // Do not overwrite the fresh VPN country with an old localStorage
          // selection on every development refresh.
          return;
        }
      }

      try {
        const stored = localStorage.getItem("homyz_selected_location");
        if (stored) {
          const location = JSON.parse(stored) as { country?: string; countryCode?: string; city?: string };
          if (persistVisitorCountry(location)) return;
        }
      } catch {
        // A malformed local preference must never block homepage rendering.
      }

      if (!navigator.geolocation || !navigator.permissions) return;
      try {
        const permission = await navigator.permissions.query({ name: "geolocation" });
        if (permission.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(async ({ coords }) => {
          try {
            const response = await fetch(
              `/api/v1/listings/reverse-geocode?lat=${coords.latitude}&lng=${coords.longitude}`,
            );
            if (!response.ok) return;
            const json = await response.json();
            const location = json.data || json;
            persistVisitorCountry({
              country: location.country,
              countryCode: location.countryCode,
              city: location.city,
            });
          } catch {
            // Device location is an optional enhancement; edge/fallback remains available.
          }
        }, () => undefined, { timeout: 8000, maximumAge: 60_000 });
      } catch {
        // The Permissions API is not available in every browser.
      }
    };

    void syncStoredOrPermittedLocation();
    return () => window.removeEventListener("homyz:visitor-country-change", refreshForCountryChange);
  }, [router]);

  const setDestinationTrackRef = useCallback((node: HTMLDivElement | null) => {
    destinationTrackRef.current = node;
    setDestinationTrack(node);
  }, []);

  const updateDestinationCarousel = useCallback(() => {
    const track = destinationTrack;
    const firstCard = track?.firstElementChild as HTMLElement | null;
    if (!track || !firstCard) return;

    const styles = window.getComputedStyle(track);
    const step = firstCard.offsetWidth + Number.parseFloat(styles.columnGap || "12");
    if (!step) return;

    destinationSlideStepRef.current = step;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const pageCount = Math.max(1, Math.round(maxScroll / step) + 1);
    const activeIndex = Math.min(pageCount - 1, Math.max(0, Math.round(track.scrollLeft / step)));

    setDestinationPageCount((current) => current === pageCount ? current : pageCount);
    setDestinationActiveIndex((current) => current === activeIndex ? current : activeIndex);
  }, [destinationTrack]);

  useEffect(() => {
    const track = destinationTrack;
    if (!track || trendingLocations.length === 0) return;

    const initialFrame = requestAnimationFrame(updateDestinationCarousel);
    const observer = new ResizeObserver(updateDestinationCarousel);
    observer.observe(track);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(initialFrame);
      if (destinationScrollRafRef.current != null) {
        cancelAnimationFrame(destinationScrollRafRef.current);
      }
    };
  }, [destinationTrack, trendingLocations.length, updateDestinationCarousel]);

  const handleDestinationScroll = useCallback(() => {
    if (destinationScrollRafRef.current != null) return;
    destinationScrollRafRef.current = requestAnimationFrame(() => {
      destinationScrollRafRef.current = null;
      updateDestinationCarousel();
    });
  }, [updateDestinationCarousel]);

  const moveDestinationCarousel = (direction: -1 | 1) => {
    const track = destinationTrackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const step = destinationSlideStepRef.current;
    if (maxScroll <= 0 || !step) return;

    if (direction === -1 && track.scrollLeft <= 15) {
      track.scrollTo({ left: maxScroll, behavior: "smooth" });
    } else if (direction === 1 && track.scrollLeft >= maxScroll - 15) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      track.scrollBy({ left: direction * step, behavior: "smooth" });
    }
  };

  const goToDestinationPosition = (index: number) => {
    const track = destinationTrackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    track.scrollTo({
      left: Math.min(index * destinationSlideStepRef.current, maxScroll),
      behavior: "smooth",
    });
  };

  // Load client-persisted search contexts & recently viewed properties on mount without blocking initial paint
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setRecentlyViewed(getRecentlyViewedProperties());
      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get("clear") === "true") {
          clearLastSearch();
          setIsCleared(true);
          setClientActiveContext(null);
          setShowContinueSearchingBar(false);
        } else {
          const last = getLastSearch();
          if (last) {
            setClientActiveContext(last);
            setShowContinueSearchingBar(shouldShowContinueSearching(last));
          } else if (searchContext) {
            setShowContinueSearchingBar(shouldShowContinueSearching(searchContext));
          } else {
            setShowContinueSearchingBar(false);
          }
        }

        // Check recent searches from client storage to load extra rows if needed
        const pastSearches = getRecentSearchContexts();
        if (pastSearches.length > 0 && recentSearchSections.length === 0) {
          const activeCity = (searchContext?.city || searchContext?.displayName || "").toLowerCase();
          const candidateSearches = pastSearches
            .filter((s) => {
              const name = (s.city || s.displayName || s.query || "").toLowerCase();
              if (!name) return false;
              if (mode === "SEARCH" && activeCity && name === activeCity) return false;
              return true;
            })
            .slice(0, 4);

          if (candidateSearches.length > 0) {
            void fetch("/api/v1/homepage/recent-searches", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              signal: controller.signal,
              body: JSON.stringify({
                searches: candidateSearches,
                currentCity: mode === "SEARCH" ? (searchContext?.city || undefined) : undefined,
                limit: 4,
              }),
            })
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (data?.data?.sections?.length) {
                  setClientPastSearchSections(data.data.sections);
                }
              })
              .catch((error: unknown) => {
                if (error instanceof DOMException && error.name === "AbortError") return;
              });
          }
        }
      }
    }, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchContext, recentSearchSections.length, mode]);

  useEffect(() => {
    if (recentlyViewed.length === 0) {
      return;
    }

    const controller = new AbortController();
    const ids = recentlyViewed.map((item) => item.id).filter(Boolean).slice(0, 12);
    if (!ids.length) {
      return;
    }

    void fetch(`/api/v1/listings/cards?ids=${encodeURIComponent(ids.join(","))}`, {
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (controller.signal.aborted || !payload) return;
        const cards = Array.isArray(payload?.data?.items) ? payload.data.items : [];
        const states: CurrentRecentBadgeState = {};
        for (const card of cards) {
          if (typeof card?.id !== "string") continue;
          states[card.id] = {
            isGuestFavorite: card.isGuestFavorite === true,
            isSuperhost: card.isSuperhost === true,
          };
        }
        setCurrentRecentBadges(states);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        // Do not fall back to potentially months-old qualification flags.
        // A later navigation retries this lightweight, current-state request.
      });

    return () => controller.abort();
  }, [recentlyViewed]);

  const handleSearch = (params: {
    destination: string;
    checkIn: string;
    checkOut: string;
    guests: string;
    datePreferences?: {
      mode: "dates" | "months" | "flexible";
      tolerance: number;
      stay: "Weekend" | "Week" | "Month";
      months: string[];
    };
    guestDetails?: { adults: number; children: number; infants: number; pets: number };
    lat?: number;
    lng?: number;
    radiusKm?: number;
    placeId?: string;
    locationType?: string;
    placeName?: string;
    fullAddress?: string;
    city?: string;
    country?: string;
  }) => {
    const sp = new URLSearchParams();

    // Ignore placeholder values from the old static suggestions
    const staticValues = new Set(["Recent searches", "Nearby", "Suggested destinations"]);
    const resolvedDestination = (params.destination || params.city || params.placeName || "").trim();
    const isCountrySelection = params.locationType === "country";
    if (resolvedDestination && !staticValues.has(resolvedDestination)) {
      sp.set("location", resolvedDestination);
      sp.set("destination", resolvedDestination);
      if (isCountrySelection) sp.delete("city");
      else sp.set("city", (params.city || resolvedDestination).trim());
    } else if (params.city && !staticValues.has(params.city)) {
      sp.set("city", params.city.trim());
    }
    if (params.placeName) sp.set("placeName", params.placeName);
    if (params.fullAddress) sp.set("fullAddress", params.fullAddress);
    if (params.country) sp.set("country", params.country.trim());
    if (!isCountrySelection && typeof params.lat === "number" && !isNaN(params.lat)) sp.set("lat", String(params.lat));
    else if (isCountrySelection) sp.delete("lat");
    if (!isCountrySelection && typeof params.lng === "number" && !isNaN(params.lng)) sp.set("lng", String(params.lng));
    else if (isCountrySelection) sp.delete("lng");
    if (!isCountrySelection && typeof params.radiusKm === "number" && !isNaN(params.radiusKm)) sp.set("radius", String(params.radiusKm));
    else if (isCountrySelection) sp.delete("radius");
    if (params.placeId) sp.set("placeId", params.placeId);
    if (params.locationType) sp.set("locationType", params.locationType);

    if (params.checkIn) {
      sp.set("checkIn", params.checkIn);
    }
    if (params.checkOut) {
      sp.set("checkOut", params.checkOut);
    }
    if (params.datePreferences && params.datePreferences.mode !== "dates") {
      // The legacy Months tab and the current Flexible tab use the same
      // validated contract: duration plus one or more travel months.
      sp.set("dateMode", "flexible");
      sp.set("stay", params.datePreferences.stay.toLowerCase());
      if (params.datePreferences.months.length) sp.set("months", params.datePreferences.months.join(","));
    } else if (params.datePreferences?.tolerance) {
      sp.set("dateMode", "exact");
      sp.set("dateFlex", String(params.datePreferences.tolerance));
    }

    const normalizedGuestCount = Math.max(
      0,
      params.guestDetails
        ? (params.guestDetails.adults || 0) + (params.guestDetails.children || 0)
        : parseInt(params.guests || "0", 10) || 0,
    );

    if (params.guestDetails) {
      const adults = params.guestDetails.adults > 0 ? params.guestDetails.adults : normalizedGuestCount > 0 ? 1 : 0;
      const children = params.guestDetails.children > 0 ? params.guestDetails.children : 0;
      if (normalizedGuestCount > 0) sp.set("guests", String(normalizedGuestCount));
      if (adults > 0) sp.set("adults", String(adults));
      if (children > 0) sp.set("children", String(children));
      if (params.guestDetails.infants > 0) sp.set("infants", String(params.guestDetails.infants));
      if (params.guestDetails.pets > 0) sp.set("pets", String(params.guestDetails.pets));
    } else if (params.guests) {
      const n = Math.max(0, parseInt(params.guests, 10) || 0);
      if (n > 0) sp.set("guests", String(n));
    } else {
      sp.delete("guests");
    }

    // Persist normalized search context (both localStorage and 30-day cookie for SSR)
    const persistedContext: PersistedSearchContext = {
      query: resolvedDestination || params.city || "Stays",
      displayName: resolvedDestination || params.city || "Stays",
      placeId: params.placeId || null,
      placeType: (params.locationType as SearchContext["placeType"]) || "general",
      latitude: params.lat ?? null,
      longitude: params.lng ?? null,
      city: params.city || null,
      country: params.country || null,
      checkIn: params.checkIn || null,
      checkOut: params.checkOut || null,
      guests: normalizedGuestCount,
      adults: params.guestDetails?.adults ?? normalizedGuestCount,
      children: params.guestDetails?.children ?? 0,
      infants: params.guestDetails?.infants ?? 0,
      pets: params.guestDetails?.pets ?? 0,
      radiusKm: params.radiusKm ?? undefined,
      searchedAt: new Date().toISOString(),
    };
    saveLastSearch(persistedContext);
    saveRecentSearchContext(persistedContext);

    void fetch("/api/v1/search/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        eventType: "SEARCH_SUBMITTED",
        destination: params.destination || params.city || params.placeName || null,
        destinationType: params.locationType || null,
        city: params.city || null,
        country: params.country || null,
        lat: typeof params.lat === "number" ? params.lat : null,
        lng: typeof params.lng === "number" ? params.lng : null,
        checkIn: params.checkIn || null,
        checkOut: params.checkOut || null,
        guestCount: normalizedGuestCount,
        timestamp: new Date().toISOString(),
      }),
    }).catch(() => undefined);

    // Search results are presented on the full Search/Listings results page
    // source=home-search flags that the user explicitly searched so the listing
    // page can show the search bar (vs. See All / View All navigation which should not).
    sp.set("source", "home-search");
    startTransition(() => {
      router.push(`/listings?${sp.toString()}`);
    });
  };

  const handleClearSearch = () => {
    clearLastSearch();
    setIsCleared(true);
    setClientActiveContext(null);
    setShowContinueSearchingBar(false);
    startTransition(() => {
      router.push("/?clear=true", { scroll: false });
    });
  };

  const continueSearchThumbnail = useMemo(() => {
    for (const section of sections) {
      if (section.properties?.length) {
        const p = section.properties[0];
        const img = p.image || p.mainImage || p.imageUrl;
        if (img) return img;
      }
    }
    if (trendingLocations.length > 0 && trendingLocations[0]?.imageUrl) {
      return trendingLocations[0].imageUrl;
    }
    return null;
  }, [sections, trendingLocations]);

  const propertySections = useMemo(() => {
    return sections.map((section, sectionIdx) => ({
      ...section,
      cards: section.properties.map((property, cardIdx) => ({
        id: property.id,
        slug: property.slug,
        href: buildListingDetailUrl(property.id, activeContext),
        name: property.name || property.title,
        image: property.image || property.mainImage,
        imageUrl: property.imageUrl || property.mainImage,
        subtitle: [property.area, property.city].filter(Boolean).join(", ") || property.country || undefined,
        pricePerNight: property.pricePerNight ?? property.price,
        price: property.price,
        currency: property.currency,
        badge: property.badge,
        isGuestFavorite: property.isGuestFavorite,
        isSuperhost: property.isSuperhost,
        city: property.city,
        country: property.country,
        guests: property.maxGuests,
        propertyType: property.propertyType,
        averageRating: property.averageRating ?? property.rating ?? null,
        rating: property.rating ?? null,
        reviewCount: property.reviewCount ?? null,
        alternativeDates: property.alternativeDates,
        pricing: property.pricing,
        isFavorite: property.isFavorite ?? property.favoriteStatus,
        initialFavorite: property.favoriteStatus,
        canFavorite,
        priority: sectionIdx === 0 && cardIdx < 2,
        eager: sectionIdx === 0 && cardIdx < 6,
      })),
    }));
  }, [sections, canFavorite, activeContext]);

  // Campaign placements and CMS property rows share the same homepage
  // `displayOrder`. Keep them in one ordered stream so a placement configured
  // as "Bottom" is not rendered directly below the hero instead.
  const defaultHomepageContent = useMemo(() => {
    const collections = propertySections.map((section) => ({
      kind: "COLLECTION" as const,
      id: section.id,
      priority: section.priority,
      section,
    }));
    const campaigns = campaignPlacements.map((placement) => ({
      kind: "CAMPAIGN" as const,
      id: placement.id,
      priority: placement.priority,
      placement,
    }));
    const marketing = marketingSections.map((section) => ({
      kind: "MARKETING" as const,
      id: section.id,
      priority: section.priority,
      section,
    }));
    const liveItems = [...collections, ...campaigns, ...marketing].sort((left, right) =>
      left.priority - right.priority || left.id.localeCompare(right.id),
    );
    if (!puckComposition) return liveItems;
    const visible = new Map(puckComposition.map((item, index) => [item.section, { item, index }]));
    const sectionKey = (kind: string) => kind === "COLLECTION" ? "LISTINGS" : kind;
    return liveItems
      .filter((item) => visible.get(sectionKey(item.kind) as HomepagePuckCompositionItem["section"])?.item.visible === true)
      .sort((left, right) => {
        const leftOrder = visible.get(sectionKey(left.kind) as HomepagePuckCompositionItem["section"])?.index ?? 999;
        const rightOrder = visible.get(sectionKey(right.kind) as HomepagePuckCompositionItem["section"])?.index ?? 999;
        return leftOrder - rightOrder || left.priority - right.priority || left.id.localeCompare(right.id);
      });
  }, [propertySections, campaignPlacements, marketingSections, puckComposition]);

  const searchLocationSections = useMemo(() => {
    if (mode !== "SEARCH") return [];
    return propertySections.filter((s) => s.priority < 100).slice(0, 3);
  }, [propertySections, mode]);

  const otherSections = useMemo(() => {
    if (mode !== "SEARCH") return [];
    return propertySections.filter((s) => s.priority >= 100);
  }, [propertySections, mode]);

  const uniquePastSections = useMemo(() => {
    const existingTitles = new Set([
      ...searchLocationSections.map((s) => s.title.toLowerCase()),
      ...(mode === "DEFAULT" ? propertySections.map((s) => s.title.toLowerCase()) : []),
    ]);
    const activeCity = (
      activeContext?.city ||
      activeContext?.displayName ||
      searchContext?.city ||
      searchContext?.displayName ||
      ""
    )
      .trim()
      .toLowerCase();

    return pastSearchSections
      .filter((s) => {
        const normTitle = s.title.toLowerCase();
        if (existingTitles.has(normTitle)) return false;
        if (
          mode === "SEARCH" &&
          activeCity &&
          (normTitle.includes(activeCity) ||
            normTitle === `stays in ${activeCity}` ||
            normTitle === `stays near ${activeCity}`)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 4)
      .map((section) => ({
        ...section,
        cards: section.properties.map((property) => ({
          id: property.id,
          slug: property.slug,
          href: buildListingDetailUrl(property.id, activeContext),
          name: property.name || property.title,
          image: property.image || property.mainImage,
          imageUrl: property.imageUrl || property.mainImage,
          subtitle: [property.area, property.city].filter(Boolean).join(", ") || property.country || undefined,
          pricePerNight: property.pricePerNight ?? property.price,
          price: property.price,
          currency: property.currency,
          badge: property.badge,
          isGuestFavorite: property.isGuestFavorite,
          isSuperhost: property.isSuperhost,
          city: property.city,
          country: property.country,
          guests: property.maxGuests,
          propertyType: property.propertyType,
          averageRating: property.averageRating ?? property.rating ?? null,
          rating: property.rating ?? null,
          reviewCount: property.reviewCount ?? null,
          alternativeDates: property.alternativeDates,
          pricing: property.pricing,
          isFavorite: property.isFavorite ?? property.favoriteStatus,
          initialFavorite: property.favoriteStatus,
          canFavorite,
        })),
      }));
  }, [pastSearchSections, searchLocationSections, propertySections, mode, activeContext, searchContext, canFavorite]);

  const feedItems = useMemo(() => {
    const asCollection = (section: HomepageSection & { cards: PropertyCardData[] }) => ({
      kind: "COLLECTION" as const,
      id: section.id,
      priority: section.priority,
      section,
    });
    const ordered = mode === "SEARCH"
      ? [
        ...searchLocationSections.map(asCollection),
        ...uniquePastSections.map(asCollection),
        ...otherSections.map(asCollection),
      ]
      : [...uniquePastSections.map(asCollection), ...defaultHomepageContent];
    const seen = new Set<string>();
    return ordered.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [mode, searchLocationSections, uniquePastSections, otherSections, defaultHomepageContent]);

  const feedScope = JSON.stringify({
    mode,
    viewerId,
    city: activeContext?.city,
    displayName: activeContext?.displayName,
    checkIn: activeContext?.checkIn,
    checkOut: activeContext?.checkOut,
    guests: activeContext?.guests,
  });
  const [loadedFeed, setLoadedFeed] = useState<{ scope: string; ids: Set<string> }>(() => ({ scope: feedScope, ids: new Set() }));
  const readyIds = loadedFeed.scope === feedScope ? loadedFeed.ids : new Set<string>();
  let readyCount = 0;
  while (readyCount < feedItems.length) {
    const item = feedItems[readyCount];
    if (item.kind === "COLLECTION" && item.section.cards.length === 0 && item.section.totalCount > 0 && !readyIds.has(item.id)) break;
    readyCount += 1;
  }
  const visibleFeedItems = feedItems.slice(0, Math.min(feedItems.length, readyCount + 1));
  const feedComplete = readyCount === feedItems.length;
  const puckFeedOrder = puckComposition?.length
    ? Math.min(...puckComposition.filter((item) => item.section !== "DESTINATIONS").map((item) => puckComposition.indexOf(item)), 4)
    : 0;
  const puckDestinationOrder = puckComposition?.length
    ? puckComposition.findIndex((item) => item.section === "DESTINATIONS") >= 0
      ? puckComposition.findIndex((item) => item.section === "DESTINATIONS")
      : 4
    : 1;
  const feedSpacing = puckComposition?.find((item) => item.section !== "DESTINATIONS")?.spacing ?? "STANDARD";
  const destinationSpacing = puckComposition?.find((item) => item.section === "DESTINATIONS")?.spacing ?? "STANDARD";
  const puckFeedSpacingClass = !puckComposition?.length
    ? "mt-8 sm:mt-10 lg:mt-12 space-y-8 sm:space-y-10 lg:space-y-10"
    : feedSpacing === "COMPACT" ? "mt-5 space-y-5 sm:mt-6 sm:space-y-6"
      : feedSpacing === "SPACIOUS" ? "mt-12 space-y-12 sm:mt-14 sm:space-y-14"
        : "mt-8 sm:mt-10 lg:mt-12 space-y-8 sm:space-y-10 lg:space-y-10";
  const puckDestinationSpacingClass = !puckComposition?.length
    ? "mt-8 sm:mt-10 lg:mt-12"
    : destinationSpacing === "COMPACT" ? "mt-5" : destinationSpacing === "SPACIOUS" ? "mt-12" : "mt-8 sm:mt-10 lg:mt-12";
  const onFeedSectionSettled = useCallback((sectionId: string) => {
    setLoadedFeed((current) => {
      const ids = current.scope === feedScope ? current.ids : new Set<string>();
      if (ids.has(sectionId)) return current;
      const next = new Set(ids);
      next.add(sectionId);
      return { scope: feedScope, ids: next };
    });
  }, [feedScope]);

  const recentlyViewedCards = useMemo(() => {
    const currentCardsById = new Map(
      [...propertySections, ...uniquePastSections].flatMap((section) =>
        section.cards.map((card) => [card.id, card] as const),
      ),
    );

    if (currentRecentBadges === null) return [];

    return recentlyViewed.flatMap((item) => {
      const currentBadgeState = currentRecentBadges[item.id];
      // A missing card from the public batch means the listing is no longer
      // public. Avoid displaying its retained local snapshot.
      if (!currentBadgeState) return [];
      const current = currentCardsById.get(item.id);
      const isGuestFavorite = currentBadgeState.isGuestFavorite;
      const isSuperhost = currentBadgeState.isSuperhost;
      return [{
        ...(current || {}),
        id: item.id,
        slug: current?.slug ?? item.slug,
        href: buildListingDetailUrl(item.id, activeContext),
        name: current?.name ?? item.title,
        image: current?.image ?? item.mainImage,
        imageUrl: current?.imageUrl ?? item.mainImage,
        subtitle: current?.subtitle ?? ([item.area, item.city].filter(Boolean).join(", ") || item.country || undefined),
        pricePerNight: current?.pricePerNight ?? item.price,
        price: current?.price ?? item.price,
        currency: current?.currency ?? item.currency,
        city: current?.city ?? item.city,
        country: current?.country ?? item.country,
        guests: current?.guests ?? item.maxGuests,
        propertyType: current?.propertyType ?? item.propertyType,
        averageRating: current?.averageRating ?? item.rating ?? null,
        rating: current?.rating ?? item.rating ?? null,
        isGuestFavorite,
        isSuperhost,
        badge: (getPrimaryListingBadge({ isGuestFavorite, isSuperhost }) ??
          (current?.badge === "featured" ? "featured" : null)) as "guest_favorite" | "superhost" | "featured" | null,
        canFavorite,
      }];
    });
  }, [recentlyViewed, currentRecentBadges, propertySections, uniquePastSections, canFavorite, activeContext]);

  return (
    <div className="home-page flex min-h-screen flex-col bg-white font-sans text-[#1f1f1f] antialiased">
      {/* App Header */}
      <AppHeader />

      {/* Main Content */}
      <main className="homepage-main w-full flex-1 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:mt-5 sm:pb-[150px] lg:pb-[150px]">
        <Container className="flex flex-col">
          {/* Hero Section */}
          <HeroSection onSearch={handleSearch} isSearching={isNavigatingSearch} />

          {/* Continue Searching Bar - only show when user returns after closing session or closing tab */}
          {activeContext && showContinueSearchingBar && (
            <div className="mt-4 sm:mt-6 flex justify-center w-full">
              <ContinueSearchingBar
                context={activeContext}
                thumbnailUrl={continueSearchThumbnail}
              />
            </div>
          )}

          {/* Recently Viewed Client Section */}
          {recentlyViewedCards.length > 0 && !propertySections.some((s) => s.id === "recently-viewed") && (
            <section className="mt-8 sm:mt-10 lg:mt-12">
              <HomePropertySection
                title={t("home_recently_viewed", "Recently viewed")}
                cards={recentlyViewedCards}
                seeAllHref="/listings"
                totalCount={recentlyViewedTotal}
                showMoreCard={recentlyViewedTotal > 10}
                showSeeAllCard={recentlyViewedTotal > 10}
              />
            </section>
          )}

          {/* Listing Sections Container */}
          {isNavigatingSearch ? (
            <HomepageLoadingState />
          ) : (
            <div style={{ order: puckFeedOrder }} className={puckFeedSpacingClass}>
              {feedItems.length === 0 ? (
                <div className="py-16 text-center space-y-4 max-w-lg mx-auto bg-[#F3F4F5] shadow-[0_2px_4px_0px_#00000040] rounded-3xl border border-white p-8">
                  <div className="w-14 h-14 bg-amber-100/70 rounded-full flex items-center justify-center mx-auto text-2xl">
                    🏡
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-medium text-[#1F1F1F]">
                      {mode === "SEARCH"
                        ? t("home_no_stays_found_in", { location: searchContext?.displayName ?? t("home_this_location", "this location") })
                        : t("home_discover_handpicked_stays", "Discover hand-picked stays on Homyz")}
                    </h3>
                    <p className="text-sm text-[#727272] leading-relaxed font-normal">
                      {mode === "SEARCH"
                        ? t("home_try_expanding_date_range", "Try expanding your date range, adjusting guest count, or exploring nearby destinations.")
                        : t("home_search_destinations_above", "Search destinations, check-in dates, and guest capacity above to browse available vacation rentals and accommodations.")}
                    </p>
                  </div>
                  <div className="pt-2 flex items-center justify-center gap-3">
                    {mode === "SEARCH" ? (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="rounded-full bg-[#1f1f1f] hover:bg-[#FCDF9C] text-white hover:text-[#1f1f1f] font-medium text-sm px-6 py-2.5 transition-all duration-300 cursor-pointer"
                      >
                        {t("home_clear_search", "Clear search")}
                      </button>
                    ) : (
                      <Link
                        href="/listings"
                        className="rounded-full hover:bg-[#1f1f1f] bg-[#FCDF9C] hover:text-white text-[#1f1f1f] font-medium text-sm px-6 py-2.5 transition-all duration-300"
                      >
                        {t("home_browse_all_stays", "Browse all stays")}
                      </Link>
                    )}
                    <Link
                      href="/become-a-host"
                      className="rounded-full bg-amber-200 hover:bg-amber-300 text-amber-950 hover:text-[#1f1f1f] font-medium text-sm px-6 py-2.5 transition-all duration-300"
                    >
                      {t("header_become_a_host", "Become a host")}
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {visibleFeedItems.map((item, index) => {
                    if (item.kind === "CAMPAIGN") {
                      return <CampaignPlacement key={item.id} placement={item.placement} />;
                    }
                    if (item.kind === "MARKETING") {
                      return (
                        <LazySection key={item.id} priority>
                          <MarketingSectionRenderer section={item.section} interactiveLinks />
                        </LazySection>
                      );
                    }
                    return (
                      <LazySection
                        key={item.id}
                        priority={item.section.cards.length > 0}
                        section={{
                          ...item.section,
                          title: puckComposition?.find((entry) => entry.section === "LISTINGS")?.heading || item.section.title,
                        }}
                        initialCards={item.section.cards}
                        activeContext={activeContext}
                        canFavorite={canFavorite}
                        viewerId={viewerId}
                        showPendingSkeleton={index === readyCount}
                        onInitialSettled={onFeedSectionSettled}
                      />
                    );
                  })}
                </>
              )}
            </div>
          )}

          {/* Trending Locations Destination Cards */}
          {feedComplete && trendingLocations.length > 0 && (!puckComposition || puckComposition.find((item) => item.section === "DESTINATIONS")?.visible === true) && (
              <section style={{ order: puckDestinationOrder }} className={puckDestinationSpacingClass}>
                <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
                  <div>
                    <h2 className="text-[20px] sm:text-[22px] font-medium leading-7 sm:leading-8 tracking-[-.35px] text-[#1f1f1f]">
                      {puckComposition?.find((item) => item.section === "DESTINATIONS")?.heading || featuredDestinations?.title || t("home_trending_destinations", "Trending destinations")}
                    </h2>
                    {featuredDestinations?.subtitle && (
                      <p className="mt-1 text-sm text-zinc-500">{featuredDestinations.subtitle}</p>
                    )}
                  </div>
                  {destinationPageCount > 1 && (
                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => moveDestinationCarousel(-1)}
                        aria-label={t("home_prev_destinations_aria", "Previous destinations")}
                        className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-800 transition-[width,background-color] duration-200 hover:bg-zinc-100 sm:size-10 sm:border-[#727272] sm:text-[#1f1f1f] sm:hover:w-[60px] sm:hover:bg-[#f3f4f5] sm:focus-visible:w-[60px] sm:focus-visible:bg-[#f3f4f5] sm:focus-visible:outline-none sm:focus-visible:ring-2 sm:focus-visible:ring-[#1f1f1f] sm:focus-visible:ring-offset-2 sm:active:w-[60px]"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 sm:size-5" stroke="currentColor" strokeWidth="1.75">
                          <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => moveDestinationCarousel(1)}
                        aria-label={t("home_next_destinations_aria", "Next destinations")}
                        className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-800 transition-[width,background-color] duration-200 hover:bg-zinc-100 sm:size-10 sm:border-[#727272] sm:text-[#1f1f1f] sm:hover:w-[60px] sm:hover:bg-[#f3f4f5] sm:focus-visible:w-[60px] sm:focus-visible:bg-[#f3f4f5] sm:focus-visible:outline-none sm:focus-visible:ring-2 sm:focus-visible:ring-[#1f1f1f] sm:focus-visible:ring-offset-2 sm:active:w-[60px]"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 sm:size-5" stroke="currentColor" strokeWidth="1.75">
                          <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
                <div
                  ref={setDestinationTrackRef}
                  onScroll={handleDestinationScroll}
                  className="no-scrollbar grid snap-x snap-mandatory grid-flow-col auto-cols-[calc((100%-0.75rem)/2)] gap-3 overflow-x-auto overscroll-x-contain sm:auto-cols-[calc((100%-1.5rem)/3)] md:auto-cols-[calc((100%-2.25rem)/4)] lg:auto-cols-[calc((100%-4.5rem)/7)]"
                >
                  {trendingLocations.map((location) => (
                    <Link
                      key={location.id}
                      href={location.href}
                      className="group relative block min-w-0 snap-start overflow-hidden rounded-[20px] border border-zinc-200 bg-white transition-transform"
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-200">
                        <DestinationCardImage src={location.imageUrl} alt={location.name} />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/5" />
                        <div className="absolute inset-x-0 bottom-0 p-3 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
                          <div className="text-base font-medium leading-tight text-white">{location.name}</div>
                          <div className="mt-1 text-sm text-white">{location.subtitle}</div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
                {destinationPageCount > 1 && (
                  <div className="mt-4 flex items-center justify-center gap-1.5 sm:mt-7 sm:gap-2">
                    {Array.from({ length: Math.min(destinationPageCount, 6) }).map((_, index) => (
                      <button
                        key={index}
                        type="button"
                        aria-label={t("home_goto_destination_aria", { position: index + 1 }, "Go to destination position {position}")}
                        aria-current={index === Math.min(destinationActiveIndex, 5) ? "true" : undefined}
                        onClick={() => goToDestinationPosition(index)}
                        className={`cursor-pointer transition-all duration-300 ${index === Math.min(destinationActiveIndex, 5)
                          ? "h-5 w-1.5 rounded-full bg-[#EBA900] sm:h-7 sm:w-2"
                          : "h-3.5 w-1.5 rounded-full bg-[#ddddde] hover:bg-[#EBA900] sm:h-5 sm:w-2"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </section>
          )}

        </Container>
      </main>

      <MobileBottomNav />

      {/* Footer */}
      {feedComplete && <Footer />}
    </div>
  );
}
