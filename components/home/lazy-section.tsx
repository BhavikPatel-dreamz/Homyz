"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { HomeSectionSkeleton } from "./home-section-skeleton";
import { HomePropertySection } from "./category-carousel";
import { PropertyCardData } from "./property-card";
import type { HomepageProperty, HomepageSection } from "@/services/homepage.service";
import type { SearchContext } from "@/lib/location/search-context";
import { buildListingDetailUrl, type PersistedSearchContext } from "@/lib/storage/client-history";
import { useLanguage } from "@/lib/i18n/language-context";

// Module-level in-memory cache to prevent refetching when scrolling back and forth
const sectionDataCache = new Map<
  string,
  {
    cards: PropertyCardData[];
    page: number;
    hasMore: boolean;
    totalCount: number;
    cachedAt: number;
  }
>();
const SECTION_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_SECTION_CACHE_ENTRIES = 80;
const SECTION_REQUEST_TIMEOUT_MS = 8_000;
const SECTION_REQUEST_RETRIES = 1;

function getCachedSection(key: string) {
  const cached = sectionDataCache.get(key);
  if (!cached) return undefined;
  if (Date.now() - cached.cachedAt > SECTION_CACHE_TTL_MS) {
    sectionDataCache.delete(key);
    return undefined;
  }
  return cached;
}

function setCachedSection(
  key: string,
  value: Omit<NonNullable<ReturnType<typeof getCachedSection>>, "cachedAt">,
) {
  sectionDataCache.set(key, { ...value, cachedAt: Date.now() });
  while (sectionDataCache.size > MAX_SECTION_CACHE_ENTRIES) {
    const oldestKey = sectionDataCache.keys().next().value;
    if (typeof oldestKey !== "string") break;
    sectionDataCache.delete(oldestKey);
  }
}

// In-flight request de-duplication
const inFlightRequests = new Set<string>();

// Concurrency queue to throttle simultaneous background fetches (max 2 active requests)
let activeFetches = 0;
const MAX_CONCURRENT_FETCHES = 2;
type QueuedFetch = { run: () => Promise<void>; cancelled: boolean };
const fetchQueue: QueuedFetch[] = [];

function pumpFetchQueue() {
  while (activeFetches < MAX_CONCURRENT_FETCHES && fetchQueue.length > 0) {
    const nextFetch = fetchQueue.shift();
    if (!nextFetch || nextFetch.cancelled) continue;
    activeFetches++;
    void nextFetch.run().finally(() => {
      activeFetches--;
      pumpFetchQueue();
    });
  }
}

function queueFetch(fn: () => Promise<void>) {
  const task: QueuedFetch = { run: fn, cancelled: false };
  fetchQueue.push(task);
  pumpFetchQueue();
  return () => {
    task.cancelled = true;
  };
}

function getPrefetchRootMargin() {
  if (typeof navigator === "undefined") return "500px 0px";
  const connection = (navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean };
  }).connection;
  if (connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") {
    return "200px 0px";
  }
  if (connection?.effectiveType === "3g") return "350px 0px";
  return "700px 0px";
}

type ObserverManager = {
  observer: IntersectionObserver;
  targets: Map<Element, () => void>;
};

const observerManagers = new Map<string, ObserverManager>();

function observeNearViewport(element: Element, onVisible: () => void) {
  if (typeof IntersectionObserver === "undefined") return () => undefined;
  const rootMargin = getPrefetchRootMargin();
  let manager = observerManagers.get(rootMargin);
  if (!manager) {
    const targets = new Map<Element, () => void>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const callback = targets.get(entry.target);
        if (!callback) continue;
        targets.delete(entry.target);
        observer.unobserve(entry.target);
        callback();
      }
    }, { rootMargin });
    manager = { observer, targets };
    observerManagers.set(rootMargin, manager);
  }

  manager.targets.set(element, onVisible);
  manager.observer.observe(element);
  return () => {
    manager?.targets.delete(element);
    manager?.observer.unobserve(element);
    if (manager && manager.targets.size === 0) {
      manager.observer.disconnect();
      observerManagers.delete(rootMargin);
    }
  };
}

function waitForRetry(delayMs: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Request aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(resolve, delayMs);
    signal?.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("Request aborted", "AbortError"));
    }, { once: true });
  });
}

async function fetchSectionWithRetry(
  url: string,
  signal?: AbortSignal,
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= SECTION_REQUEST_RETRIES; attempt += 1) {
    if (signal?.aborted) throw new DOMException("Request aborted", "AbortError");
    const timeoutController = new AbortController();
    const timeout = window.setTimeout(() => timeoutController.abort(), SECTION_REQUEST_TIMEOUT_MS);
    const abortFromParent = () => timeoutController.abort();
    signal?.addEventListener("abort", abortFromParent, { once: true });
    try {
      const response = await fetch(url, {
        signal: timeoutController.signal,
        credentials: "same-origin",
      });
      if (response.ok || response.status < 500 || attempt === SECTION_REQUEST_RETRIES) return response;
      lastError = new Error(`Failed to load section: ${response.status}`);
    } catch (error) {
      lastError = error;
      if (signal?.aborted) throw error;
      if (attempt === SECTION_REQUEST_RETRIES) throw error;
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", abortFromParent);
    }
    await waitForRetry(150 * (attempt + 1), signal);
  }
  throw lastError instanceof Error ? lastError : new Error("Failed to load section");
}

function buildSectionCacheKey(
  sectionId: string,
  activeContext: SearchContext | PersistedSearchContext | null | undefined,
  viewerId: string | null | undefined,
) {
  return JSON.stringify({
    sectionId,
    viewerId: viewerId ?? null,
    city: activeContext?.city ?? null,
    destination: activeContext?.displayName ?? null,
    checkIn: activeContext?.checkIn ?? null,
    checkOut: activeContext?.checkOut ?? null,
    guests: activeContext?.guests ?? null,
    adults: activeContext?.adults ?? null,
    children: activeContext?.children ?? null,
    infants: activeContext?.infants ?? null,
    pets: activeContext?.pets ?? null,
    latitude: activeContext?.latitude ?? null,
    longitude: activeContext?.longitude ?? null,
  });
}

export function mapPropertyToCard(
  property: HomepageProperty,
  activeContext?: SearchContext | PersistedSearchContext | null,
  canFavorite = false,
  isPriorityFirstCard = false,
): PropertyCardData {
  return {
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
    priority: isPriorityFirstCard,
  };
}

export interface LazySectionProps {
  children?: React.ReactNode;
  priority?: boolean;
  section?: HomepageSection;
  initialCards?: PropertyCardData[];
  activeContext?: SearchContext | PersistedSearchContext | null;
  canFavorite?: boolean;
  viewerId?: string | null;
}

/**
 * Intelligent viewport-based lazy loader and horizontal progressive paginator.
 * Priority sections render immediately from SSR data.
 * Offscreen sections defer fetching until within 500px of viewport.
 * Horizontal carousel pagination loads next pages on scroll/next-click.
 */
export function LazySection({
  children,
  priority = false,
  section,
  initialCards,
  activeContext,
  canFavorite = false,
  viewerId = null,
}: LazySectionProps) {
  // If no section prop provided, act as standard viewport lazy-renderer for arbitrary children
  if (!section) {
    return (
      <StandardLazySection priority={priority}>
        {children}
      </StandardLazySection>
    );
  }

  return (
    <ProgressivePropertySection
      section={section}
      priority={priority}
      initialCards={initialCards}
      activeContext={activeContext}
      canFavorite={canFavorite}
      viewerId={viewerId}
    />
  );
}

function StandardLazySection({
  children,
  priority = false,
}: {
  children: React.ReactNode;
  priority?: boolean;
}) {
  const [isVisible, setIsVisible] = useState(
    () => priority || (typeof window !== "undefined" && typeof IntersectionObserver === "undefined"),
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (priority || isVisible) return;
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;

    return observeNearViewport(element, () => setIsVisible(true));
  }, [priority, isVisible]);

  if (priority || isVisible) {
    return <>{children}</>;
  }

  return (
    <div ref={containerRef} className="min-h-[340px]">
      <HomeSectionSkeleton count={5} />
    </div>
  );
}

function ProgressivePropertySection({
  section,
  priority = false,
  initialCards,
  activeContext,
  canFavorite = false,
  viewerId = null,
}: {
  section: HomepageSection;
  priority?: boolean;
  initialCards?: PropertyCardData[];
  activeContext?: SearchContext | PersistedSearchContext | null;
  canFavorite?: boolean;
  viewerId?: string | null;
}) {
  const { t } = useLanguage();
  const cacheKey = buildSectionCacheKey(section.id, activeContext, viewerId);
  const cached = getCachedSection(cacheKey);
  const hasInitialCards = Boolean((initialCards && initialCards.length > 0) || (cached && cached.cards.length > 0));

  const [cards, setCards] = useState<PropertyCardData[]>(() => {
    if (cached) return cached.cards;
    if (initialCards && initialCards.length > 0) return initialCards;
    return [];
  });

  const [page, setPage] = useState<number>(() => cached?.page ?? 1);
  const [hasMore, setHasMore] = useState<boolean>(() => {
    if (cached) return cached.hasMore;
    if (initialCards && initialCards.length > 0) {
      return section.hasMore ?? (section.totalCount > initialCards.length);
    }
    return section.totalCount > 0;
  });

  const [isLoading, setIsLoading] = useState<boolean>(!hasInitialCards && !priority);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [isError, setIsError] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const activeRequestRef = useRef<AbortController | null>(null);
  const previousCacheKeyRef = useRef(cacheKey);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
    };
  }, []);

  // Search context and viewer identity can change without remounting the row
  // (for example when client history hydrates). Never keep cards from the
  // previous context in that case.
  useEffect(() => {
    if (previousCacheKeyRef.current === cacheKey) return;
    previousCacheKeyRef.current = cacheKey;
    const nextCached = getCachedSection(cacheKey);
    setCards(nextCached?.cards ?? initialCards ?? []);
    setPage(nextCached?.page ?? 1);
    setHasMore(nextCached?.hasMore ?? (initialCards ? section.totalCount > initialCards.length : section.totalCount > 0));
    setIsError(false);
    setLoadMoreError(null);
    setIsLoading(!nextCached && !(initialCards && initialCards.length > 0) && !priority);
  }, [cacheKey, initialCards, priority, section.totalCount]);

  // Update cards if initialCards changes (e.g. from SSR)
  useEffect(() => {
    if (initialCards && initialCards.length > 0) {
      // Props may arrive after the first render from the server payload.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCards(initialCards);
      setIsLoading(false);
      setCachedSection(cacheKey, {
        cards: initialCards,
        page: 1,
        hasMore: section.hasMore ?? (section.totalCount > initialCards.length),
        totalCount: section.totalCount,
      });
    }
  }, [cacheKey, initialCards, section.hasMore, section.totalCount]);

  const fetchSectionPage = useCallback(
    async (pageToFetch: number, isSubsequent: boolean, signal?: AbortSignal) => {
      const requestKey = `${cacheKey}:${pageToFetch}`;
      if (inFlightRequests.has(requestKey)) return;
      inFlightRequests.add(requestKey);

      if (isSubsequent) {
        setIsLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setIsLoading(true);
        setIsError(false);
      }

      try {
        const queryParams = new URLSearchParams();
        queryParams.set("page", String(pageToFetch));
        queryParams.set("limit", "8");
        if (activeContext?.city) queryParams.set("city", activeContext.city);
        if (activeContext?.displayName) queryParams.set("destination", activeContext.displayName);
        if (activeContext?.checkIn) queryParams.set("checkIn", activeContext.checkIn);
        if (activeContext?.checkOut) queryParams.set("checkOut", activeContext.checkOut);
        if (activeContext?.guests) queryParams.set("guests", String(activeContext.guests));

        const res = await fetchSectionWithRetry(
          `/api/v1/homepage/sections/${encodeURIComponent(section.id)}?${queryParams.toString()}`,
          signal,
        );
        if (!res.ok) {
          throw new Error(`Failed to load section: ${res.status}`);
        }

        const json = await res.json();
        const incomingProperties: HomepageProperty[] = json?.data?.properties || [];
        const nextHasMore = Boolean(json?.data?.hasMore);
        const incomingCards = incomingProperties.map((p) =>
          mapPropertyToCard(p, activeContext, canFavorite, false),
        );

        if (!isMountedRef.current) return;

        setCards((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const fresh = incomingCards.filter((c) => !existingIds.has(c.id));
          const combined = isSubsequent ? [...prev, ...fresh] : incomingCards;
          setCachedSection(cacheKey, {
            cards: combined,
            page: pageToFetch,
            hasMore: nextHasMore,
            totalCount: json?.data?.totalCount ?? section.totalCount,
          });
          return combined;
        });

        setPage(pageToFetch);
        setHasMore(nextHasMore);
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        console.error(`[LazySection] Error loading section ${section.id}:`, err);
        if (isMountedRef.current) {
          if (isSubsequent) setLoadMoreError(t("home_section_load_more_error", "Unable to load more stays."));
          setIsError(true);
        }
      } finally {
        inFlightRequests.delete(requestKey);
        if (isMountedRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [cacheKey, section.id, section.totalCount, activeContext, canFavorite, t],
  );

  // Viewport intersection observer for vertical lazy loading
  useEffect(() => {
    // If cards are already present or priority, no need to observe for initial load
    if (cards.length > 0 || priority) {
      return;
    }

    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      const controller = new AbortController();
      activeRequestRef.current = controller;
      void fetchSectionPage(1, false, controller.signal);
      return () => controller.abort();
    }

    const controller = new AbortController();
    let cancelQueued: () => void = () => {};
    const stopObserving = observeNearViewport(element, () => {
      activeRequestRef.current = controller;
      cancelQueued = queueFetch(() => fetchSectionPage(1, false, controller.signal));
    });
    return () => {
      stopObserving();
      cancelQueued();
      controller.abort();
    };
  }, [cards.length, priority, fetchSectionPage]);

  // Horizontal pagination callback
  const handleLoadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore || isLoading) return;
    const controller = new AbortController();
    activeRequestRef.current = controller;
    try {
      await fetchSectionPage(page + 1, true, controller.signal);
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null;
    }
  }, [hasMore, isLoadingMore, isLoading, page, fetchSectionPage]);

  // Error state with retry action
  if (isError && cards.length === 0) {
    return (
      <div ref={containerRef} className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-6 sm:p-8 text-center my-4">
        <h3 className="text-base font-medium text-[#1f1f1f]">{section.title}</h3>
        <p className="mt-1 text-xs text-[#727272]">
          {t("home_section_load_error", "Unable to load properties for this collection.")}
        </p>
        <button
          type="button"
          onClick={() => fetchSectionPage(1, false)}
          className="mt-3 inline-flex items-center rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          {t("listing_detail_try_again", "Try again")}
        </button>
      </div>
    );
  }

  // Loading skeleton state
  if (cards.length === 0 && isLoading) {
    return (
      <div ref={containerRef} className="min-h-[340px]">
        <HomeSectionSkeleton title={section.title} count={5} />
      </div>
    );
  }

  // Empty section: don't leave permanent blank gaps
  if (cards.length === 0) {
    return null;
  }

  return (
    <div ref={containerRef}>
      <HomePropertySection
        title={section.title}
        cards={cards}
        seeAllHref={section.seeAllHref}
        previewImages={section.previewImages}
        totalCount={section.totalCount}
        onLoadMore={handleLoadMore}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        loadMoreError={loadMoreError}
        onRetryLoadMore={handleLoadMore}
      />
    </div>
  );
}
