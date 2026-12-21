"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HomeSectionSkeleton } from "./home-section-skeleton";
import { HomePropertySection } from "./category-carousel";
import { PropertyCardData } from "./property-card";
import type { HomepageProperty, HomepageSection } from "@/services/homepage.service";
import type { SearchContext } from "@/lib/location/search-context";
import { buildListingDetailUrl, type PersistedSearchContext } from "@/lib/storage/client-history";
import { useLanguage } from "@/lib/i18n/language-context";
import { useCurrency } from "@/lib/currency-context";

type CachedSectionEntry = {
  cards: PropertyCardData[];
  page: number;
  hasMore: boolean;
  totalCount: number;
  isEmpty: boolean;
  cachedAt: number;
};

// Module-level in-memory cache to prevent refetching when scrolling back and forth
const sectionDataCache = new Map<string, CachedSectionEntry>();
const SECTION_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_SECTION_CACHE_ENTRIES = 80;
const SECTION_REQUEST_TIMEOUT_MS = 15_000;
const SECTION_REQUEST_RETRIES = 1;
const MAX_CONCURRENT_FETCHES = 1;
let recentInitialFetchMs = 0;

function getCachedSection(key: string): CachedSectionEntry | undefined {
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
  value: Omit<CachedSectionEntry, "cachedAt">,
) {
  sectionDataCache.set(key, { ...value, cachedAt: Date.now() });
  while (sectionDataCache.size > MAX_SECTION_CACHE_ENTRIES) {
    const oldestKey = sectionDataCache.keys().next().value;
    if (typeof oldestKey !== "string") break;
    sectionDataCache.delete(oldestKey);
  }
}

type SectionApiResponse = {
  properties: HomepageProperty[];
  hasMore: boolean;
  totalCount?: number;
};

type InFlightEntry = {
  promise: Promise<SectionApiResponse>;
  controller: AbortController;
  subscribers: number;
};

// Request deduplication map shared cleanly across mounts (including React StrictMode)
const inFlightRequests = new Map<string, InFlightEntry>();

// Initial section requests are serialized. Horizontal carousel pagination is
// intentionally independent and runs only after a user scrolls that carousel.
let activeFetches = 0;
type QueuedFetch = {
  run: () => Promise<void>;
  element: Element | null;
  cancelled: boolean;
};
const fetchQueue: QueuedFetch[] = [];

function getViewportPriorityScore(element: Element | null): number {
  if (!element || typeof window === "undefined") return Number.MAX_SAFE_INTEGER;
  const rect = element.getBoundingClientRect();
  const vh = window.innerHeight || 900;
  // Visible sections always win highest priority (0)
  if (rect.top < vh && rect.bottom > 0) return 0;
  const center = rect.top + rect.height / 2;
  return Math.abs(center - vh / 2);
}

function pumpFetchQueue() {
  while (activeFetches < MAX_CONCURRENT_FETCHES && fetchQueue.length > 0) {
    // Discard cancelled tasks first
    let bestIndex = -1;
    let bestScore = Infinity;
    for (let i = 0; i < fetchQueue.length; i++) {
      if (fetchQueue[i].cancelled) continue;
      const score = getViewportPriorityScore(fetchQueue[i].element);
      if (score < bestScore) {
        bestScore = score;
        bestIndex = i;
        if (score === 0) break;
      }
    }

    if (bestIndex === -1) {
      fetchQueue.length = 0;
      return;
    }

    const [nextFetch] = fetchQueue.splice(bestIndex, 1);
    if (!nextFetch || nextFetch.cancelled) continue;

    activeFetches++;
    void nextFetch.run().finally(() => {
      activeFetches--;
      pumpFetchQueue();
    });
  }
}

function queueFetch(fn: () => Promise<void>, element: Element | null = null) {
  const task: QueuedFetch = { run: fn, element, cancelled: false };
  fetchQueue.push(task);
  pumpFetchQueue();
  return () => {
    task.cancelled = true;
  };
}

function getPrefetchRootMargin() {
  if (typeof navigator === "undefined") return "720px 0px";
  const connection = (navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean; rtt?: number };
  }).connection;
  const viewport = window.innerHeight || 800;
  const networkDelay = connection?.rtt ?? (connection?.effectiveType === "3g" ? 350 : 100);
  const observedDelay = Math.min(recentInitialFetchMs, 1_500);
  const distance = Math.min(1_000, Math.max(600, Math.round(viewport * 0.8 + networkDelay + observedDelay * 0.2)));
  return `${distance}px 0px`;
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

function getVisitorCountryHint(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|; )homyz_visitor_country=([^;]*)/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(match[1])) as { countryCode?: string };
    return parsed?.countryCode ?? null;
  } catch {
    return null;
  }
}

function buildSectionCacheKey(
  sectionId: string,
  activeContext: SearchContext | PersistedSearchContext | null | undefined,
  viewerId: string | null | undefined,
  locale?: string,
  currency?: string,
  visitorCountry?: string | null,
) {
  return JSON.stringify({
    sectionId,
    viewerId: viewerId ?? null,
    locale: locale ?? "en",
    currency: currency ?? "SAR",
    visitorCountry: visitorCountry ?? null,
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

async function fetchDeduplicatedSection(
  requestKey: string,
  url: string,
  signal?: AbortSignal,
): Promise<SectionApiResponse> {
  let entry = inFlightRequests.get(requestKey);
  if (!entry) {
    const controller = new AbortController();
    const promise = (async () => {
      try {
        const res = await fetchSectionWithRetry(url, controller.signal);
        if (!res.ok) {
          throw new Error(`Failed to load section: ${res.status}`);
        }
        const json = await res.json();
        return {
          properties: Array.isArray(json?.data?.properties) ? json.data.properties : [],
          hasMore: Boolean(json?.data?.hasMore),
          totalCount: typeof json?.data?.totalCount === "number" ? json.data.totalCount : undefined,
        };
      } finally {
        if (inFlightRequests.get(requestKey)?.controller === controller) {
          inFlightRequests.delete(requestKey);
        }
      }
    })();

    entry = { promise, controller, subscribers: 0 };
    inFlightRequests.set(requestKey, entry);
  }

  entry.subscribers += 1;

  if (!signal) {
    try {
      return await entry.promise;
    } finally {
      entry.subscribers = Math.max(0, entry.subscribers - 1);
    }
  }

  return await new Promise<SectionApiResponse>((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      entry!.subscribers = Math.max(0, entry!.subscribers - 1);
      // Defer aborting the shared fetch by one microtask so React StrictMode's
      // synchronous remount re-subscribes cleanly to the existing request.
      queueMicrotask(() => {
        const current = inFlightRequests.get(requestKey);
        if (current === entry && entry.subscribers <= 0) {
          inFlightRequests.delete(requestKey);
          entry.controller.abort();
        }
      });
      reject(new DOMException("Request aborted", "AbortError"));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    signal.addEventListener("abort", onAbort, { once: true });
    entry!.promise.then(
      (data) => {
        signal.removeEventListener("abort", onAbort);
        if (settled) return;
        settled = true;
        entry!.subscribers = Math.max(0, entry!.subscribers - 1);
        resolve(data);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        if (settled) return;
        settled = true;
        entry!.subscribers = Math.max(0, entry!.subscribers - 1);
        reject(err);
      },
    );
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
  showPendingSkeleton?: boolean;
  onInitialSettled?: (sectionId: string) => void;
}

/**
 * Viewport-based progressive section loader and horizontal carousel paginator.
 * - Priority/SSR sections render immediately with zero skeleton flash.
 * - The feed mounts only its immediate next section with a card-sized skeleton
 *   and observes that boundary before starting its request.
 * - Cached collections restore immediately on scroll-back with zero duplicate requests.
 */
export function LazySection({
  children,
  priority = false,
  section,
  initialCards,
  activeContext,
  canFavorite = false,
  viewerId = null,
  showPendingSkeleton = false,
  onInitialSettled,
}: LazySectionProps) {
  if (!section) {
    return (
      <StandardLazySection priority={priority}>
        {children}
      </StandardLazySection>
    );
  }

  const keyProps = `${section.id}:${viewerId ?? "anon"}:${activeContext?.city ?? ""}:${activeContext?.displayName ?? ""}`;

  return (
    <ProgressivePropertySection
      key={keyProps}
      section={section}
      priority={priority}
      initialCards={initialCards}
      activeContext={activeContext}
      canFavorite={canFavorite}
      viewerId={viewerId}
      showPendingSkeleton={showPendingSkeleton}
      onInitialSettled={onInitialSettled}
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

  // Lightweight dormant sentinel below the fold: avoids flooding offscreen DOM with skeleton cards.
  return <div ref={containerRef} className="min-h-[300px] sm:min-h-[330px]" aria-hidden="true" />;
}

function ProgressivePropertySection({
  section,
  priority = false,
  initialCards,
  activeContext,
  canFavorite = false,
  viewerId = null,
  showPendingSkeleton = false,
  onInitialSettled,
}: {
  section: HomepageSection;
  priority?: boolean;
  initialCards?: PropertyCardData[];
  activeContext?: SearchContext | PersistedSearchContext | null;
  canFavorite?: boolean;
  viewerId?: string | null;
  showPendingSkeleton?: boolean;
  onInitialSettled?: (sectionId: string) => void;
}) {
  const { t, language } = useLanguage();
  const { currency } = useCurrency();
  const [visitorCountry, setVisitorCountry] = useState<string | null>(() => getVisitorCountryHint());
  const tRef = useRef(t);
  const activeContextRef = useRef(activeContext);
  const visitorCountryRef = useRef(visitorCountry);

  useEffect(() => {
    tRef.current = t;
    activeContextRef.current = activeContext;
    visitorCountryRef.current = visitorCountry;
  }, [t, activeContext, visitorCountry]);

  useEffect(() => {
    const syncCountry = () => setVisitorCountry(getVisitorCountryHint());
    window.addEventListener("homyz:visitor-country-change", syncCountry);
    return () => window.removeEventListener("homyz:visitor-country-change", syncCountry);
  }, []);

  const cacheKey = useMemo(
    () => buildSectionCacheKey(section.id, activeContext, viewerId, language, currency, visitorCountry),
    [section.id, activeContext, viewerId, language, currency, visitorCountry],
  );
  const cached = getCachedSection(cacheKey);
  const hasSsrCards = Boolean(initialCards && initialCards.length > 0);
  const hasCachedCards = Boolean(cached && cached.cards.length > 0);

  const [cards, setCards] = useState<PropertyCardData[]>(() => {
    if (hasCachedCards && cached) return cached.cards;
    if (hasSsrCards && initialCards) return initialCards;
    return [];
  });

  const [page, setPage] = useState<number>(() => cached?.page ?? 1);
  const [hasMore, setHasMore] = useState<boolean>(() => {
    if (cached) return cached.hasMore;
    if (hasSsrCards && initialCards) {
      return section.hasMore ?? (section.totalCount > initialCards.length);
    }
    return section.totalCount > 0;
  });

  const [hasEnteredViewport, setHasEnteredViewport] = useState<boolean>(
    () => priority || hasSsrCards || hasCachedCards,
  );
  const hasEnteredViewportRef = useRef(hasEnteredViewport);
  const [isLoading, setIsLoading] = useState<boolean>(
    () => priority && !hasSsrCards && !hasCachedCards && section.totalCount > 0,
  );
  const [isEmptyResult, setIsEmptyResult] = useState<boolean>(() => Boolean(cached?.isEmpty));
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [isError, setIsError] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const activeRequestRef = useRef<AbortController | null>(null);
  const previousCacheKeyRef = useRef(cacheKey);

  useEffect(() => {
    if (cards.length > 0 || isEmptyResult || section.totalCount <= 0) {
      onInitialSettled?.(section.id);
    }
  }, [cards.length, isEmptyResult, onInitialSettled, section.id, section.totalCount]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
    };
  }, []);

  // Re-sync cleanly if locale, currency, or visitor country changes in place
  useEffect(() => {
    if (previousCacheKeyRef.current === cacheKey) return;
    previousCacheKeyRef.current = cacheKey;
    const nextCached = getCachedSection(cacheKey);
    const frame = requestAnimationFrame(() => {
      if (!isMountedRef.current) return;
      if (nextCached) {
        setCards(nextCached.cards);
        setPage(nextCached.page);
        setHasMore(nextCached.hasMore);
        setIsEmptyResult(nextCached.isEmpty);
        setIsLoading(false);
      } else if (hasSsrCards && initialCards) {
        setCards(initialCards);
        setPage(1);
        setHasMore(section.hasMore ?? (section.totalCount > initialCards.length));
        setIsEmptyResult(false);
        setIsLoading(false);
      } else {
        setCards([]);
        setPage(1);
        setHasMore(section.totalCount > 0);
        setIsEmptyResult(false);
        setIsLoading(hasEnteredViewport && section.totalCount > 0);
      }
      setIsError(false);
      setLoadMoreError(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [cacheKey, hasEnteredViewport, hasSsrCards, initialCards, section.hasMore, section.totalCount]);

  // Seed module cache with SSR cards without double-rendering skeletons
  useEffect(() => {
    if (hasSsrCards && initialCards && !getCachedSection(cacheKey)) {
      setCachedSection(cacheKey, {
        cards: initialCards,
        page: 1,
        hasMore: section.hasMore ?? (section.totalCount > initialCards.length),
        totalCount: section.totalCount,
        isEmpty: false,
      });
    }
  }, [cacheKey, hasSsrCards, initialCards, section.hasMore, section.totalCount]);

  const fetchSectionPage = useCallback(
    async (pageToFetch: number, limitToFetch: number, isSubsequent: boolean, signal?: AbortSignal) => {
      const requestKey = `${cacheKey}:${pageToFetch}:${limitToFetch}`;

      if (isSubsequent) {
        setIsLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setIsLoading(true);
        setIsError(false);
      }

      const startedAt = performance.now();
      try {
        const currentContext = activeContextRef.current;
        const currentCountry = visitorCountryRef.current;
        const queryParams = new URLSearchParams();
        queryParams.set("page", String(pageToFetch));
        queryParams.set("limit", String(limitToFetch));
        if (currentContext?.city) queryParams.set("city", currentContext.city);
        if (currentContext?.displayName) queryParams.set("destination", currentContext.displayName);
        if (currentContext?.checkIn) queryParams.set("checkIn", currentContext.checkIn);
        if (currentContext?.checkOut) queryParams.set("checkOut", currentContext.checkOut);
        if (currentContext?.guests) queryParams.set("guests", String(currentContext.guests));
        if (currentCountry) queryParams.set("country", currentCountry);

        const data = await fetchDeduplicatedSection(
          requestKey,
          `/api/v1/homepage/sections/${encodeURIComponent(section.id)}?${queryParams.toString()}`,
          signal,
        );
        if (!isSubsequent) {
          const duration = performance.now() - startedAt;
          recentInitialFetchMs = recentInitialFetchMs === 0 ? duration : recentInitialFetchMs * 0.7 + duration * 0.3;
        }

        const incomingCards = data.properties.map((p, index) =>
          mapPropertyToCard(p, currentContext, canFavorite, priority && !isSubsequent && index < 2),
        );

        if (!isMountedRef.current) return;

        if (!isSubsequent && incomingCards.length === 0) {
          setCachedSection(cacheKey, {
            cards: [],
            page: pageToFetch,
            hasMore: false,
            totalCount: 0,
            isEmpty: true,
          });
          setCards([]);
          setHasMore(false);
          setIsEmptyResult(true);
          return;
        }

        setCards((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const fresh = incomingCards.filter((c) => !existingIds.has(c.id));
          const combined = isSubsequent ? [...prev, ...fresh] : incomingCards;
          const total = data.totalCount ?? section.totalCount;
          setCachedSection(cacheKey, {
            cards: combined,
            page: pageToFetch,
            hasMore: data.hasMore && combined.length < total,
            totalCount: total,
            isEmpty: combined.length === 0,
          });
          return combined;
        });

        setIsEmptyResult(false);
        setPage(pageToFetch);
        setHasMore(data.hasMore);
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        console.error(`[LazySection] Error loading section ${section.id}:`, err);
        if (isMountedRef.current) {
          if (isSubsequent) {
            setLoadMoreError(tRef.current("home_section_load_more_error", "Unable to load more stays."));
          } else {
            setIsError(true);
          }
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [cacheKey, section.id, section.totalCount, canFavorite, priority],
  );

  // Viewport intersection observer for progressive section loading
  useEffect(() => {
    if (cards.length > 0 || isEmptyResult || section.totalCount <= 0) {
      return;
    }

    const cachedNow = getCachedSection(cacheKey);
    if (cachedNow) {
      const frame = requestAnimationFrame(() => {
        if (!isMountedRef.current) return;
        if (cachedNow.cards.length > 0) {
          setCards(cachedNow.cards);
          setPage(cachedNow.page);
          setHasMore(cachedNow.hasMore);
          setIsLoading(false);
        } else if (cachedNow.isEmpty) {
          setIsEmptyResult(true);
          setIsLoading(false);
        }
      });
      return () => cancelAnimationFrame(frame);
    }

    const element = containerRef.current;
    const controller = new AbortController();
    let cancelQueued: () => void = () => {};

    const triggerFetch = () => {
      if (!isMountedRef.current) return;
      hasEnteredViewportRef.current = true;
      activeRequestRef.current = controller;
      cancelQueued = queueFetch(() => {
        if (!isMountedRef.current) return Promise.resolve();
        setHasEnteredViewport(true);
        setIsLoading(true);
        return fetchSectionPage(1, 8, false, controller.signal);
      }, element);
    };

    if (hasEnteredViewportRef.current || priority || !element || typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(triggerFetch);
      return () => {
        cancelAnimationFrame(frame);
        cancelQueued();
        controller.abort();
      };
    }

    const stopObserving = observeNearViewport(element, triggerFetch);
    return () => {
      stopObserving();
      cancelQueued();
      controller.abort();
    };
  }, [cacheKey, cards.length, isEmptyResult, priority, section.totalCount, fetchSectionPage]);

  // Horizontal pagination callback (uses page size 12 when SSR already loaded 12 cards)
  const handleLoadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore || isLoading) return;
    const pageLimit = cards.length >= 12 ? 12 : 8;
    const nextPage = Math.max(page + 1, Math.floor(cards.length / pageLimit) + 1);
    const controller = new AbortController();
    activeRequestRef.current = controller;
    try {
      await fetchSectionPage(nextPage, pageLimit, true, controller.signal);
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null;
    }
  }, [hasMore, isLoadingMore, isLoading, cards.length, page, fetchSectionPage]);

  // Isolated error state with controlled manual retry
  if (isError && cards.length === 0) {
    return (
      <div ref={containerRef} className="my-4 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-6 text-center sm:p-8">
        <h3 className="text-base font-medium text-[#1f1f1f]">{section.title}</h3>
        <p className="mt-1 text-xs text-[#727272]">
          {t("home_section_load_error", "Unable to load properties for this collection.")}
        </p>
        <button
          type="button"
          onClick={() => void fetchSectionPage(1, 8, false)}
          className="mt-3 inline-flex cursor-pointer items-center rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
        >
          {t("listing_detail_try_again", "Try again")}
        </button>
      </div>
    );
  }

  // Empty section: collapse cleanly with zero permanent gaps or skeletons
  if (isEmptyResult || (cards.length === 0 && !isLoading && hasEnteredViewport)) {
    return null;
  }

  // The feed mounts only its immediate next section, so this skeleton is the
  // actual scroll boundary while its observer waits to prefetch.
  if (cards.length === 0 && !hasEnteredViewport) {
    return (
      <div
        ref={containerRef}
        data-section-sentinel={section.id}
      >
        {showPendingSkeleton ? <HomeSectionSkeleton title={section.title} count={7} /> : null}
      </div>
    );
  }

  // Actively fetching section near or inside viewport: show local matching skeleton
  if (cards.length === 0 && isLoading) {
    return (
      <div ref={containerRef}>
        <HomeSectionSkeleton title={section.title} count={7} />
      </div>
    );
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
