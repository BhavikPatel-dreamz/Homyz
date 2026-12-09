import crypto from "crypto";

// Centralized cache-key definitions and hash utility.
// Specification §5, §11, §12: Namespace-based, deterministic, collision-safe keys.

const NS = "homyz";

/** Deterministically hash filter objects for pagination & search query caching */
export function hashFilters(filters: Record<string, unknown>): string {
  const sortedKeys = Object.keys(filters).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    const val = filters[k];
    if (val !== undefined && val !== null && val !== "") {
      normalized[k] = val;
    }
  }
  return crypto.createHash("md5").update(JSON.stringify(normalized)).digest("hex").slice(0, 12);
}

export const CACHE_KEYS = {
  /** User profile data by user ID */
  USER_PROFILE: (userId: string) => `${NS}:user:${userId}:profile`,

  /** Guest dashboard stats (trips, reviews count) — short TTL */
  USER_STATS: (userId: string) => `${NS}:user:${userId}:stats`,
  PERSONAL_INFO: (userId: string) => `${NS}:user:${userId}:personal-info`,

  /** Listing details by listing ID */
  LISTING: (listingId: string) => `${NS}:listing:${listingId}`,
  LISTING_DETAILS: (listingId: string) => `${NS}:listing:${listingId}:details`,
  HOST_LISTINGS: (hostId: string) => `${NS}:host:${hostId}:listings`,

  /** Versioned public review summary and paginated response cache (v3: client USER role only, no hostResponse). */
  LISTING_REVIEWS_VER: (listingId: string) => `${NS}:listing:${listingId}:reviews:ver`,
  LISTING_REVIEW_STATS: (listingId: string, version: number) =>
    `${NS}:listing:${listingId}:reviews:stats:v2:v${version}`,
  LISTING_REVIEW_PAGE: (listingId: string, version: number, filterHash: string) =>
    `${NS}:listing:${listingId}:reviews:page:v3:v${version}:${filterHash}`,

  /** Version-tagged public listings search */
  LISTINGS_PUBLIC_VER: () => `${NS}:listings:published:ver`,
  LISTINGS_SEARCH: (ver: number, filterHash: string, skip: number, take: number) =>
    `${NS}:listings:search:card:v1:v${ver}:${filterHash}:s${skip}:t${take}`,

  /** Version-tagged public homepage discovery data. */
  HOMEPAGE_DISCOVERY: (ver: number, city: string) =>
    `${NS}:home:discovery:v${ver}:city:${city}`,
  /** Homepage discovery data partitioned by country code for country-aware sections. */
  HOMEPAGE_DISCOVERY_BY_COUNTRY: (ver: number, city: string, countryCode: string) =>
    `${NS}:home:discovery:v${ver}:city:${city}:country:${countryCode.toLowerCase()}`,
  /** Versioned CMS featured-destination configuration for homepage discovery. */
  FEATURED_DESTINATIONS_VER: () => `${NS}:cms:featured_destinations:ver`,
  /** Versioned CMS property rows rendered by homepage discovery. */
  HOMEPAGE_CMS_VER: () => `${NS}:cms:homepage_rows:ver`,
  /** Versioned published SEO metadata settings & page overrides. */
  SEO_CONFIG_VER: () => `${NS}:cms:seo:ver`,
  SEO_PUBLIC_BUNDLE: (ver: number) => `${NS}:cms:seo:bundle:v${ver}`,
  /** Versioned published footer configuration bundle. */
  FOOTER_CONFIG_VER: () => `${NS}:cms:footer:ver`,
  FOOTER_PUBLIC_BUNDLE: (ver: number, locale: string) =>
    `${NS}:cms:footer:bundle:v${ver}:${locale.toLowerCase()}`,
  /** Versioned dynamic XML sitemap snapshots. */
  SEO_SITEMAP_VER: () => `${NS}:cms:sitemap:ver`,
  SEO_SITEMAP_DOC: (ver: number, docId: string) => `${NS}:cms:sitemap:doc:v${ver}:${docId}`,

  /** Short-lived lease preventing concurrent marketplace-wide daily evaluations. */
  GUEST_FAVORITE_EVALUATION_LOCK: () => `${NS}:guest-favorite:evaluation:lock`,

  /** Bookings */
  BOOKING: (bookingId: string) => `${NS}:booking:${bookingId}:v3`,
  BOOKINGS_USER: (userId: string, scope: string = "all", skip: number = 0, take: number = 20) =>
    `${NS}:bookings:user:${userId}:v3:${scope}:s${skip}:t${take}`,
  BOOKINGS_HOST: (hostId: string, page: number = 1) => `${NS}:bookings:host:${hostId}:p${page}`,

  /** Versioned, user-scoped notification pages. */
  NOTIFICATIONS_VER: (userId: string) => `${NS}:notifications:user:${userId}:ver`,
  NOTIFICATIONS_PAGE: (userId: string, ver: number, filterHash: string) =>
    `${NS}:notifications:user:${userId}:v${ver}:${filterHash}`,

  /** Versioned wishlist cards for fast repeat dashboard visits. */
  FAVORITES_VER: (userId: string) => `${NS}:favorites:user:${userId}:ver`,
  FAVORITE_IDS: (userId: string, ver: number) =>
    `${NS}:favorites:user:${userId}:v${ver}:ids`,
  FAVORITES_CARDS: (userId: string, ver: number, skip: number, take: number) =>
    `${NS}:favorites:user:${userId}:v${ver}:cards:s${skip}:t${take}`,

  /** Admin & Host Dashboards */
  ADMIN_STATS: () => `${NS}:admin:stats:global`,
  /** Short-lived normalized country/city choices for the admin calendar. */
  ADMIN_CALENDAR_FILTER_OPTIONS: (filterHash: string) =>
    `${NS}:admin:calendar:filter-options:v1:${filterHash}`,
  ADMIN_UNIFIED_HOSTS: (filterHash: string) => `${NS}:admin:hosts:${filterHash}`,
  GUEST_ANALYTICS: () => `${NS}:admin:guest:analytics`,
  SEARCH_ANALYTICS: () => `${NS}:search:analytics:recent`,
  HOST_OPS_METRICS: (preset: string) => `${NS}:host:ops:${preset}`,
  HOST_COMPLIANCE_METRICS: () => `${NS}:host:compliance:metrics`,

  /** User recent searches */
  USER_RECENT_SEARCHES: (userId: string) => `${NS}:user:${userId}:recent_searches`,

  /** Recent search homepage discovery row cache */
  RECENT_SEARCH_SECTION: (hash: string) => `${NS}:home:recent_section:${hash}`,

  /** App Settings */
  APP_SETTINGS_HOST_SERVICE_FEE: () => `${NS}:app_settings:host_service_fee`,
  APP_SETTINGS_NON_REFUNDABLE_DISCOUNT: () => `${NS}:app_settings:non_refundable_discount`,
  APP_SETTINGS_BY_CATEGORY: (category: string) => `${NS}:app_settings:cat:${category}`,
} as const;

// Backward-compatible alias for existing service files using keys.
export const keys = {
  listing: CACHE_KEYS.LISTING,
  listingsPublicVersion: CACHE_KEYS.LISTINGS_PUBLIC_VER,
  listingsPublic: (ver: number, skip: number, take: number) =>
    CACHE_KEYS.LISTINGS_SEARCH(ver, "default", skip, take),
  userProfile: CACHE_KEYS.USER_PROFILE,
  statsGlobal: CACHE_KEYS.ADMIN_STATS,
  hostOperationsMetrics: CACHE_KEYS.HOST_OPS_METRICS,
  hostComplianceMetrics: CACHE_KEYS.HOST_COMPLIANCE_METRICS,
  guestAnalytics: CACHE_KEYS.GUEST_ANALYTICS,
  searchAnalytics: CACHE_KEYS.SEARCH_ANALYTICS,
} as const;
