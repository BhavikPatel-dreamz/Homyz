import { prisma } from "@/lib/db/prisma";
import { expandPropertyTypeFilterTerms } from "@/lib/constants/property-classification";
import { getCounter, getOrSetCache } from "@/lib/redis/cache";
import type { CampaignAppearance } from "@/lib/cms/campaign-registry";
import { CACHE_KEYS } from "@/lib/redis/keys";
import { CACHE_TTL } from "@/lib/redis/ttl";
import { BookingStatus, CmsContentStatus, CmsContentTypeEnum, ReviewDirection, ReviewStatus } from "@/generated/prisma/enums";
import {
  getEarliestCheckInKey,
  getMinimumStayForCheckIn,
  validateStayAvailability,
} from "@/lib/booking/availability";
import { shiftBookingDateKey } from "@/lib/booking/booking-date";
import { resolveCalendarDatePricing } from "@/lib/pricing/calendar-pricing";
import type { PropertyCardPricingViewModel } from "@/lib/booking/property-card-pricing";
import { getExpiryThresholdDate } from "@/lib/booking/booking-expiry";
import { favoriteService } from "@/services/favorite.service";
import { getHomepagePopularHomesConfig, type HomepagePopularHomesConfig } from "@/services/app-settings.service";
import { reverseGeocodeLocation } from "@/lib/location/geocoding";
import { calculateDistance } from "@/lib/location/places-search";
import { getCurrencyForCountry } from "@/lib/currency";
import type { SearchContext } from "@/lib/location/search-context";
import { qualificationService } from "@/services/qualification.service";
import { getPublishedReviewSummaries } from "@/services/listing.service";
import { getPrimaryListingBadge } from "@/lib/listings/card-badge";
import { buildCmsSectionHref } from "@/lib/listings/cms-section-href";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";
import { cmsPublicService } from "@/services/cms-public.service";
import { FeaturedListingsPayloadSchema } from "@/lib/cms/content-types";
import { homepageSectionsService } from "@/services/homepage-sections.service";
import { PUBLIC_LISTING_VISIBILITY_WHERE } from "@/lib/listings/public-visibility";
import { SECTION_TEMPLATE_REGISTRY, getSectionTypeConfig, isCampaignPresentationTemplate, type SectionTemplateId } from "@/lib/cms/section-registry";
import {
  MarketingConfigSchema,
  MarketingAppearanceSchema,
  createDefaultMarketingConfig,
  extractCmsStaticPageSlug,
  formatTestimonialReviewerName,
  getDefaultMarketingAppearance,
  isMarketingSectionTemplate,
  isSafeMediaUrl,
  isValidHttpUrl,
  type MarketingSectionTemplateId,
} from "@/lib/cms/marketing-sections";
import { formatDiscountSummary, getCampaignEffectiveStatus, hasCampaignAppearanceConfig, resolveCampaignAppearance, type HostParticipationRecord, validateCampaignPayload } from "@/lib/cms/campaign-registry";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { financialCampaignDiscountsEnabled } from "@/services/campaign-discount.service";
import { buildCampaignCtaHref, buildMarketingCtaHref } from "@/lib/campaign/cta-navigation";
import type { MarketingRenderedReview, MarketingSectionRenderModel } from "@/components/cms/marketing-section-renderer";
import { calculateSearchInterestScore, getUserRecentSearches } from "@/services/search-analytics.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { getListingStats } from "@/services/featured-destinations.service";
import { Country } from "country-state-city";

export const SECTION_LIMIT = 12;
const CANDIDATE_LIMIT = 200;
const MIN_PROPERTY_CAROUSEL = 3;

export type HomepageProperty = {
  id: string;
  slug: string | null;
  name: string;
  title: string;
  city: string | null;
  area: string | null;
  country: string | null;
  image: string;
  imageUrl: string;
  mainImage: string;
  price: number;
  pricePerNight: number;
  currency: string;
  maxGuests: number;
  propertyType: string | null;
  featured: boolean;
  isFavorite: boolean;
  favoriteStatus: boolean;
  isGuestFavorite: boolean;
  isSuperhost: boolean;
  averageRating: number | null;
  rating: number | null;
  reviewCount: number | null;
  badge?: "guest_favorite" | "superhost" | "featured" | null;
  alternativeDates?: string | null;
  distanceKm?: number;
  pricing: PropertyCardPricingViewModel;
};

export type HomepageSectionType =
  | "PROPERTY"
  | "DESTINATION"
  | "PROMOTION"
  | "FEATURED"
  | "LOCATION"
  | "WEEKEND"
  | "THIS_MONTH"
  | "NEXT_MONTH";

export type HomepageSectionSource =
  | "SEARCH"
  | "DATE"
  | "SIMILAR_DATE"
  | "AREA"
  | "NEARBY"
  | "CURRENT_LOCATION"
  | "TRENDING"
  | "RECENT"
  | "RECOMMENDATION";

export type HomepageSection = {
  id: string;
  title: string;
  subtitle?: string;
  type: HomepageSectionType;
  source: HomepageSectionSource;
  priority: number;
  properties: HomepageProperty[];
  items?: HomepageProperty[];
  seeAllHref: string;
  previewImages: string[];
  totalCount: number;
  hasMore?: boolean;
  page?: number;
  /**
   * Ordered, bounded discovery candidates backing lazy pagination. The client
   * never consumes this field; the section endpoint rechecks these IDs against
   * the live eligibility query before returning any page.
   */
  listingIds?: string[];
};

export type TrendingLocation = {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  href: string;
  count: number;
};

export type UserLocationContext = {
  city: string | null;
  state?: string | null;
  country?: string | null;
  countryCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type HomepageData = {
  mode: "DEFAULT" | "SEARCH";
  searchContext?: SearchContext | null;
  currentLocation?: UserLocationContext | null;
  location: { city: string | null };
  sections: HomepageSection[];
  trendingLocations: TrendingLocation[];
  featuredDestinations?: {
    title: string;
    subtitle: string;
  } | null;
  campaignPlacements?: CampaignHomepagePlacement[];
  marketingSections?: MarketingHomepagePlacement[];
};

export type MarketingHomepagePlacement = MarketingSectionRenderModel & {
  id: string;
  priority: number;
};

type MarketingHomepageSectionResolution = {
  sections: MarketingHomepagePlacement[];
  nextLifecycleBoundary: Date | null;
};

export type CampaignHomepagePlacement = {
  id: string;
  campaignId: string;
  campaignVersionId: string;
  presentation: "CAMPAIGN_HERO" | "CAMPAIGN_PROPERTY_CAROUSEL" | "CAMPAIGN_DESTINATION_SPOTLIGHT" | "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
  title: string;
  subtitle: string;
  description: string;
  coverImageUrl: string;
  coverImageAlt: string;
  appearance: CampaignAppearance;
  appearanceConfigured: boolean;
  promotionalLabel?: string;
  offerDescription?: string;
  campaignType: "MARKETING" | "AUTOMATIC_DISCOUNT" | "COUPON";
  couponCode?: string;
  cta?: { label: string; href?: string };
  destinationReference?: string;
  properties: HomepageProperty[];
  /** Authoritative eligible count, not merely the first carousel page. */
  propertyCount: number;
  priority: number;
};

type CampaignHomepagePlacementResolution = {
  placements: CampaignHomepagePlacement[];
  /** The next scheduled start/end transition for a campaign referenced by the homepage. */
  nextLifecycleBoundary: Date | null;
};

type CachedHomepageData = HomepageData & {
  /** Internal cache metadata; stripped before data reaches a React component. */
  nextCampaignLifecycleAt?: string;
};

function toFeaturedDestinationHomepageData(featuredDestinations: Awaited<ReturnType<typeof resolveFeaturedDestinations>>) {
  return {
    trendingLocations: featuredDestinations?.locations.map((location) => ({
      id: `featured-${location.key}`,
      name: location.name,
      subtitle: location.listingCount > 0
        ? `${location.country} · ${location.listingCount} ${location.listingCount === 1 ? "stay" : "stays"}`
        : `${location.country} · Explore destination`,
      imageUrl: location.imageUrl,
      href: location.href,
      count: location.listingCount,
    })) || [],
    featuredDestinations: featuredDestinations
      ? { title: featuredDestinations.title, subtitle: featuredDestinations.subtitle }
      : null,
  };
}

export type DiscoveryListing = {
  id: string;
  customSlug: string | null;
  title: string;
  city: string | null;
  district: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  photos: string[];
  price: number;
  weekdayBasePrice: number | null;
  weekendPrice: number | null;
  weekendPremium: number | null;
  customPrices: Record<string, number> | null;
  discounts: Record<string, unknown> | null;
  guests: number;
  bedrooms?: number | null;
  bathrooms?: number | null;
  propertyType: string | null;
  placeCategory?: string | null;
  amenities?: string[];
  description?: string | null;
  isFeatured: boolean;
  isGuestFavorite: boolean;
  blockedDates: string[];
  minNights: number;
  maxNights: number;
  advanceNotice: string;
  sameDayCutoff: string | null;
  allowSameDayRequests: boolean;
  createdAt: Date;
  rating?: number | null;
  reviewsCount?: number;
  host?: {
    id: string;
    name: string | null;
    createdAt: Date;
    publicProfile: Record<string, unknown> | null;
    isSuperhost: boolean;
  } | null;
  bookings: Array<{ startDate: Date; endDate: Date; status: BookingStatus; createdAt: Date }>;
};

type ListingQualificationFlags = {
  id: string;
  isGuestFavorite: boolean;
  host: { isSuperhost: boolean } | null;
};

function startOfDay(value = new Date()): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function addDays(value: Date, days: number): Date {
  const result = new Date(value);
  result.setDate(result.getDate() + days);
  return result;
}

function dateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function formatDateShort(date: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

function toProperty(
  listing: DiscoveryListing,
  extra?: {
    alternativeDates?: string | null;
    distanceKm?: number;
    badge?: "guest_favorite" | "superhost" | "featured" | null;
  },
): HomepageProperty {
  const currency = getCurrencyForCountry(listing.country);
  // Source genuine rating and review count from the listing's own published guest reviews.
  // Never read host-level publicProfile rating/reviewCount for individual property cards.
  const genuineRating =
    typeof listing.rating === "number" && listing.rating > 0 ? listing.rating : null;
  const genuineReviews =
    typeof listing.reviewsCount === "number" ? listing.reviewsCount : null;

  const isGuestFav = qualificationService.isGuestFavorite(listing);

  const isSuperh = qualificationService.isSuperhost(listing.host);

  const calculatedBadge: "guest_favorite" | "superhost" | "featured" | null =
    getPrimaryListingBadge({ isGuestFavorite: isGuestFav, isSuperhost: isSuperh }) ??
    (extra?.badge === "featured" || listing.isFeatured ? "featured" : null);

  const displayDate = getDefaultDisplayDate(listing);
  const resolvedPricing = resolveCalendarDatePricing({
    dateKey: displayDate,
    listing,
  });
  const priceVal = resolvedPricing.originalPrice;
  const promotion = resolvedPricing.promotion;
  const mainPhoto = listing.photos[0] ?? "/images/home/hero-banner.png";

  return {
    id: listing.id,
    slug: listing.customSlug,
    name: listing.title,
    title: listing.title,
    city: listing.city,
    area: listing.district,
    country: listing.country,
    image: mainPhoto,
    imageUrl: mainPhoto,
    mainImage: mainPhoto,
    price: priceVal,
    pricePerNight: priceVal,
    currency,
    maxGuests: listing.guests,
    propertyType: listing.propertyType,
    featured: listing.isFeatured,
    favoriteStatus: false,
    isFavorite: false,
    isGuestFavorite: isGuestFav,
    isSuperhost: isSuperh,
    averageRating: genuineRating,
    rating: genuineRating,
    reviewCount: genuineReviews,
    badge: calculatedBadge,
    alternativeDates: extra?.alternativeDates ?? null,
    distanceKm: extra?.distanceKm,
    pricing: {
      currency,
      baseDisplayPrice: priceVal,
      discountedDisplayPrice: promotion?.promotionalPrice ?? null,
      hasDiscount: Boolean(promotion),
      discountType: promotion?.key ?? null,
      discountLabel: promotion?.name ?? null,
      discountPercentage: promotion?.percentage ?? null,
    },
  };
}

export function normalizeCityName(value?: string | null): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
  const blocked = new Set(["Nearby", "Recent searches", "Suggested destinations", "Current location"]);
  return blocked.has(cleaned) ? null : cleaned;
}

export type HomepageRequestContext = {
  city?: string | null;
  destination?: string | null;
  placeName?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** Coarse city supplied by a trusted edge only; never accept it from a URL. */
  ipCity?: string | null;
  ip?: string | null;
  country?: string | null;
};

export async function resolvePopularHomesCity(
  config: HomepagePopularHomesConfig | null | undefined,
  requestContext: HomepageRequestContext = {},
  locationResolver: (lat: number, lng: number) => Promise<string | null> = async (lat, lng) => {
    const resolved = await reverseGeocodeLocation(lat, lng);
    return normalizeCityName(resolved?.city || null);
  },
  ipCityResolver: (ip: string) => Promise<string | null> = async () => null,
): Promise<{ city: string | null; title: string; enabled: boolean }> {
  if (!config?.enabled) {
    return { city: null, title: "Popular homes", enabled: false };
  }

  const explicitCity = normalizeCityName(requestContext.city || requestContext.destination || requestContext.placeName);
  const staticCity = normalizeCityName(config.city);
  const coordsCity =
    typeof requestContext.lat === "number" && typeof requestContext.lng === "number" &&
    Number.isFinite(requestContext.lat) && Number.isFinite(requestContext.lng)
      ? await locationResolver(requestContext.lat, requestContext.lng)
      : null;
  // IP is intentionally useful only when the trusted request boundary has
  // supplied it. The default resolver does no third-party lookup.
  const trustedIpCity = normalizeCityName(requestContext.ipCity) ||
    (requestContext.ip ? normalizeCityName(await ipCityResolver(requestContext.ip)) : null);
  const resolvedCity = explicitCity || coordsCity || trustedIpCity || staticCity || null;

  switch (config.mode) {
    case "USER_LOCATION":
      return {
        city: resolvedCity,
        title: (config.title || (resolvedCity ? `Popular homes in ${resolvedCity}` : "Popular homes")).trim(),
        enabled: true,
      };
    case "USER_IP": {
      return {
        city: resolvedCity,
        title: (config.title || (resolvedCity ? `Popular homes in ${resolvedCity}` : "Popular homes")).trim(),
        enabled: true,
      };
    }
    case "STATIC":
    default:
      return {
        city: resolvedCity,
        title: (config.title || (resolvedCity ? `Popular homes in ${resolvedCity}` : "Popular homes")).trim(),
        enabled: true,
      };
  }
}

/**
 * Checks genuine availability of a listing for an exact date range.
 * Respects: bookings, blocked dates, min/max nights, advance notice, same-day cutoffs, guest capacity.
 */
function isListingAvailable(
  listing: DiscoveryListing,
  cIn: Date,
  cOut: Date,
  requiredGuests: number = 1,
): boolean {
  return validateStayAvailability({
    listing,
    checkIn: dateKey(cIn),
    checkOut: dateKey(cOut),
    guests: requiredGuests,
    unavailableRanges: listing.bookings.map((booking) => ({
      start: booking.startDate,
      end: booking.endDate,
    })),
  }).available;
}

function getDefaultDisplayDate(listing: DiscoveryListing): string {
  const now = new Date();
  let candidate = getEarliestCheckInKey(listing, now);
  for (let offset = 0; offset < 366; offset += 1) {
    const minimumStay = getMinimumStayForCheckIn(listing, candidate);
    const checkOut = shiftBookingDateKey(candidate, minimumStay);
    if (isListingAvailable(
      listing,
      new Date(`${candidate}T00:00:00`),
      new Date(`${checkOut}T00:00:00`),
      1,
    )) return candidate;
    candidate = shiftBookingDateKey(candidate, 1);
  }
  return getEarliestCheckInKey(listing, now);
}

/**
 * Flexible / Similar date search:
 * Checks if a listing is available for dates slightly shifted (±1 or ±2 days).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function findSimilarDateRange(
  listing: DiscoveryListing,
  origIn: Date,
  origOut: Date,
  guests: number,
): { checkIn: Date; checkOut: Date; label: string } | null {
  const nights = Math.round((origOut.getTime() - origIn.getTime()) / (1000 * 60 * 60 * 24));
  if (nights <= 0) return null;

  const offsets = [1, -1, 2, -2];
  for (const offset of offsets) {
    const testIn = addDays(origIn, offset);
    const testOut = addDays(testIn, nights);
    if (testIn >= startOfDay() && isListingAvailable(listing, testIn, testOut, guests)) {
      return {
        checkIn: testIn,
        checkOut: testOut,
        label: `${formatDateShort(testIn)} – ${formatDateShort(testOut)}`,
      };
    }
  }
  return null;
}

/**
 * Multi-signal trending score calculation
 */
function calculateTrendingScore(listing: DiscoveryListing, searchFrequency: number = 0): number {
  const searchWeight = 3.0;
  const bookingWeight = 4.0;
  const favoriteWeight = 2.5;
  const ratingWeight = 5.0;

  const bookingsCount = listing.bookings.length;
  const favoritesCount = listing.isFeatured ? 5 : 1;
  const ratingScore = listing.isFeatured ? 5.0 : 4.5;

  return (
    searchFrequency * searchWeight +
    bookingsCount * bookingWeight +
    favoritesCount * favoriteWeight +
    ratingScore * ratingWeight
  );
}

/**
 * Multi-signal popularity score calculation (bookings, guest review count, ratings, and featured status).
 */
function calculatePopularityScore(listing: DiscoveryListing): number {
  const bookingsCount = listing.bookings?.length || 0;
  const rating = typeof listing.rating === "number" && listing.rating > 0 ? listing.rating : 4.5;
  const reviewCount = typeof listing.reviewsCount === "number" ? listing.reviewsCount : 0;
  const isFav = listing.isFeatured ? 5 : 1;
  return bookingsCount * 4 + rating * 3 + Math.min(reviewCount, 25) * 0.5 + isFav * 2;
}

function normalizedAffinity(value?: string | null): string {
  return (value || "").trim().toLocaleLowerCase();
}

/**
 * Builds a bounded, deterministic recommendation order from a guest's own
 * saved searches and bookings. Anonymous visitors receive the same stable
 * popularity fallback. It deliberately uses no cross-user behaviour data.
 */
async function getRecommendedListings(
  listings: DiscoveryListing[],
  userId?: string,
): Promise<DiscoveryListing[]> {
  const fallback = listings.slice().sort((a, b) =>
    calculatePopularityScore(b) - calculatePopularityScore(a) || a.id.localeCompare(b.id),
  );
  if (!userId || !listings.length) return fallback;

  try {
    const [searches, bookings] = await Promise.all([
      getUserRecentSearches(userId),
      prisma.booking.findMany({
        where: { userId, status: { not: BookingStatus.CANCELLED } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          createdAt: true,
          listing: {
            select: {
              city: true,
              country: true,
              propertyType: true,
              amenities: true,
              price: true,
              weekdayBasePrice: true,
            },
          },
        },
      }),
    ]);
    if (!searches.length && !bookings.length) return fallback;

    const cityWeights = new Map<string, number>();
    const countryWeights = new Map<string, number>();
    const propertyTypeWeights = new Map<string, number>();
    const amenityWeights = new Map<string, number>();
    const priceSignals: number[] = [];
    const addWeight = (map: Map<string, number>, value: string | null | undefined, weight: number) => {
      const key = normalizedAffinity(value);
      if (key) map.set(key, (map.get(key) || 0) + weight);
    };

    for (const search of searches) {
      const weight = calculateSearchInterestScore(search);
      addWeight(cityWeights, search.city || search.displayName || search.query, weight * 4);
      addWeight(countryWeights, search.country, weight);
    }
    for (let index = 0; index < bookings.length; index += 1) {
      const booking = bookings[index];
      const recencyWeight = Math.max(0.5, 3 - index * 0.1);
      const listing = booking.listing;
      addWeight(cityWeights, listing.city, recencyWeight * 3);
      addWeight(countryWeights, listing.country, recencyWeight);
      addWeight(propertyTypeWeights, listing.propertyType, recencyWeight * 1.5);
      for (const amenity of listing.amenities || []) addWeight(amenityWeights, amenity, 0.3);
      const price = listing.weekdayBasePrice ?? listing.price;
      if (Number.isFinite(price) && price > 0) priceSignals.push(price);
    }
    priceSignals.sort((a, b) => a - b);
    const referencePrice = priceSignals[Math.floor(priceSignals.length / 2)] || null;

    return listings.slice().sort((left, right) => {
      const score = (listing: DiscoveryListing) => {
        const city = cityWeights.get(normalizedAffinity(listing.city)) || 0;
        const country = countryWeights.get(normalizedAffinity(listing.country)) || 0;
        const propertyType = propertyTypeWeights.get(normalizedAffinity(listing.propertyType)) || 0;
        const amenities = (listing.amenities || []).reduce(
          (total, amenity) => total + (amenityWeights.get(normalizedAffinity(amenity)) || 0),
          0,
        );
        const price = listing.weekdayBasePrice ?? listing.price;
        const priceAffinity = referencePrice && price > 0
          ? Math.max(0, 2 - Math.abs(price - referencePrice) / referencePrice * 2)
          : 0;
        return city + country + propertyType + amenities + priceAffinity + calculatePopularityScore(listing) * 0.2;
      };
      return score(right) - score(left) || calculatePopularityScore(right) - calculatePopularityScore(left) || left.id.localeCompare(right.id);
    });
  } catch (error) {
    // Recommendation signals are optional. Public discovery must remain
    // available if an account-specific read cannot be completed.
    console.warn("[homepage] Could not resolve private recommendation signals:", error);
    return fallback;
  }
}

async function applyPersonalizedRecommendations(
  data: HomepageData,
  userId?: string,
): Promise<HomepageData> {
  const configuration = await homepageSectionsService.getPublishedConfiguration();
  const countryRecommendationIds = new Set(
    configuration?.sections
      .filter((section) => section.isVisible && section.templateId === "RECOMMENDED_IN_COUNTRY")
      .map((section) => `cms-homepage-section-${section.id || section.sectionKey}`) || [],
  );
  const recommendationIds = new Set([
    ...countryRecommendationIds,
    ...data.sections
      .filter((section) => section.id === "recommended-for-you")
      .map((section) => section.id),
  ]);
  if (!recommendationIds.size) return data;

  const orderedBySectionId = new Map<string, DiscoveryListing[]>();
  for (const section of data.sections) {
    if (!recommendationIds.has(section.id)) continue;
    // Country rows already contain only the resolved visitor-country IDs from
    // the shared cache. Rank only those IDs after the cache read, so private
    // guest signals cannot leak between users or countries.
    const candidates = section.id === "recommended-for-you"
      ? await getDiscoveryCandidateListings()
      : await getEligibleDiscoveryListingsByIds(section.listingIds || []);
    const ordered = await getRecommendedListings(candidates, userId);
    if (ordered.length) orderedBySectionId.set(section.id, ordered);
  }

  return {
    ...data,
    sections: data.sections.map((section) => {
      const ordered = orderedBySectionId.get(section.id);
      if (!ordered) return section;
      const properties = ordered.slice(0, SECTION_LIMIT).map((listing) => toProperty(listing));
      return {
        ...section,
        properties,
        items: properties,
        previewImages: ordered.slice(0, 3).flatMap((listing) => listing.photos).filter(Boolean),
        totalCount: ordered.length,
        hasMore: ordered.length > properties.length,
        listingIds: ordered.map((listing) => listing.id),
      };
    }),
  };
}

/**
 * Reusable helper to build a section and deduplicate cards across sections.
 */
function createSectionBuilder(seenListingIds: Set<string>, sections: HomepageSection[]) {
  return function addSection(params: {
    id: string;
    title: string;
    subtitle?: string;
    type: HomepageSectionType;
    source: HomepageSectionSource;
    priority: number;
    candidates: Array<{ listing: DiscoveryListing; extra?: { alternativeDates?: string | null; distanceKm?: number; badge?: "guest_favorite" | "superhost" | "featured" | null } }>;
    seeAllHref: string;
    minItems?: number;
    totalCount?: number;
    listingIds?: string[];
  }) {
    const { id, title, subtitle, type, source, priority, candidates, seeAllHref, minItems = MIN_PROPERTY_CAROUSEL } = params;

    // Prioritize unseen listings
    const unseen = candidates.filter((c) => !seenListingIds.has(c.listing.id));
    const chosen = unseen.length >= minItems ? unseen : candidates;

    if (chosen.length < minItems) return; // Do not show sparse/empty rows

    const sliced = chosen.slice(0, SECTION_LIMIT);
    const properties = sliced.map((c) => toProperty(c.listing, c.extra));
    const previewImages = sliced
      .flatMap((c) => c.listing.photos || [])
      .filter(Boolean)
      .slice(0, 3);

    // Track chosen properties for deduplication
    for (const p of properties) {
      seenListingIds.add(p.id);
    }

    sections.push({
      id,
      title,
      subtitle,
      type,
      source,
      priority,
      properties,
      items: properties,
      seeAllHref,
      previewImages,
      totalCount: params.totalCount ?? chosen.length,
      hasMore: chosen.length > properties.length,
      page: 1,
      listingIds: params.listingIds ?? chosen.map((candidate) => candidate.listing.id),
    });
  };
}

type NearbyCityGroup = {
  city: string;
  country: string | null;
  distanceKm: number;
  listings: DiscoveryListing[];
};

/**
 * Finds actual neighbouring cities from the current public inventory. A city
 * needs enough eligible listings and a coordinate-derived centroid; this keeps
 * labels such as "nearby" geographically honest instead of text-matching
 * destination names.
 */
function findNearbyCityGroups(params: {
  listings: DiscoveryListing[];
  anchorCity?: string | null;
  anchorCountry?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  limit?: number;
}): NearbyCityGroup[] {
  const { listings, anchorCity, anchorCountry, latitude, longitude, limit = 2 } = params;
  const normalizedAnchorCity = anchorCity?.trim().toLowerCase() || "";
  const normalizedAnchorCountry = anchorCountry?.trim().toLowerCase() || "";

  let originLat = latitude ?? null;
  let originLng = longitude ?? null;
  if (originLat == null || originLng == null) {
    const anchorListings = listings.filter((listing) =>
      listing.city?.trim().toLowerCase() === normalizedAnchorCity &&
      listing.latitude != null && listing.longitude != null &&
      (!normalizedAnchorCountry || listing.country?.trim().toLowerCase() === normalizedAnchorCountry),
    );
    if (anchorListings.length) {
      originLat = anchorListings.reduce((sum, listing) => sum + (listing.latitude as number), 0) / anchorListings.length;
      originLng = anchorListings.reduce((sum, listing) => sum + (listing.longitude as number), 0) / anchorListings.length;
    }
  }
  if (originLat == null || originLng == null) return [];

  const cityGroups = new Map<string, { city: string; country: string | null; listings: DiscoveryListing[] }>();
  for (const listing of listings) {
    const city = listing.city?.trim();
    if (!city || listing.latitude == null || listing.longitude == null) continue;
    if (city.toLowerCase() === normalizedAnchorCity) continue;
    if (normalizedAnchorCountry && listing.country?.trim().toLowerCase() !== normalizedAnchorCountry) continue;

    const key = `${listing.country?.trim().toLowerCase() || ""}:${city.toLowerCase()}`;
    const group = cityGroups.get(key) ?? { city, country: listing.country || null, listings: [] };
    group.listings.push(listing);
    cityGroups.set(key, group);
  }

  return [...cityGroups.values()]
    .filter((group) => group.listings.length >= MIN_PROPERTY_CAROUSEL)
    .map((group) => {
      const centroidLat = group.listings.reduce((sum, listing) => sum + (listing.latitude as number), 0) / group.listings.length;
      const centroidLng = group.listings.reduce((sum, listing) => sum + (listing.longitude as number), 0) / group.listings.length;
      return {
        ...group,
        distanceKm: calculateDistance(originLat as number, originLng as number, centroidLat, centroidLng),
        listings: group.listings.slice().sort((a, b) => calculatePopularityScore(b) - calculatePopularityScore(a)),
      };
    })
    // A different city under 5 km is normally a duplicate administrative label;
    // 250 km keeps the suggestion within a credible regional journey.
    .filter((group) => group.distanceKm >= 5 && group.distanceKm <= 250)
    .sort((a, b) => a.distanceKm - b.distanceKm || b.listings.length - a.listings.length)
    .slice(0, limit);
}

async function loadVolatileQualifications(
  listingIds: string[],
  version: number,
): Promise<Map<string, ListingQualificationFlags>> {
  if (!listingIds.length) return new Map();
  const sortedIds = [...listingIds].sort();
  const batchKey = `homyz:qualifications:batch:${version}:${sortedIds.length}:${sortedIds[0]}:${sortedIds[sortedIds.length - 1]}`;
  const qualifications = await getOrSetCache<ListingQualificationFlags[]>(
    batchKey,
    async () => {
      return (await prisma.listing.findMany({
        where: { id: { in: listingIds } },
        select: {
          id: true,
          isGuestFavorite: true,
          host: { select: { isSuperhost: true } },
        },
      })) as ListingQualificationFlags[];
    },
    { ttl: CACHE_TTL.SHORT_LIVED },
  );
  return new Map(qualifications.map((q) => [q.id, q]));
}

/**
 * Cached candidate listing fetcher (L1 memory + Redis).
 * Reused by both assembleHomepageData and getRecentSearchSections,
 * preventing duplicate database scans on the same page load.
 */
const DISCOVERY_LISTING_SELECT = {
  id: true,
  customSlug: true,
  title: true,
  city: true,
  district: true,
  country: true,
  latitude: true,
  longitude: true,
  photos: true,
  price: true,
  weekdayBasePrice: true,
  weekendPrice: true,
  weekendPremium: true,
  customPrices: true,
  discounts: true,
  guests: true,
  bedrooms: true,
  bathrooms: true,
  propertyType: true,
  placeCategory: true,
  amenities: true,
  description: true,
  isFeatured: true,
  isGuestFavorite: true,
  blockedDates: true,
  minNights: true,
  maxNights: true,
  advanceNotice: true,
  sameDayCutoff: true,
  allowSameDayRequests: true,
  createdAt: true,
  host: {
    select: {
      id: true,
      name: true,
      createdAt: true,
      publicProfile: true,
      isSuperhost: true,
    },
  },
  bookings: {
    select: { startDate: true, endDate: true, status: true, createdAt: true },
  },
} as const;

const DISCOVERY_ELIGIBILITY_WHERE = {
  ...PUBLIC_LISTING_VISIBILITY_WHERE,
  photos: { isEmpty: false },
};

async function enrichDiscoveryListings(
  listings: Omit<DiscoveryListing, "rating" | "reviewsCount">[],
): Promise<DiscoveryListing[]> {
  if (!listings.length) return [];
  const reviewSummaries = await getPublishedReviewSummaries(listings.map((listing) => listing.id));
  return listings.map((listing) => {
    const summary = reviewSummaries.get(listing.id);
    return {
      ...listing,
      rating: summary?.averageRating ?? null,
      reviewsCount: summary?.totalCount ?? 0,
    };
  });
}

/**
 * Re-resolves a row's stored candidates from the database. This is intentionally
 * scoped to the row's IDs, preserving its configured order while excluding a
 * listing that was unpublished, paused, deleted, or lost its usable image.
 */
async function getEligibleDiscoveryListingsByIds(listingIds: string[]): Promise<DiscoveryListing[]> {
  const uniqueIds = [...new Set(listingIds.filter(Boolean))];
  if (!uniqueIds.length) return [];

  const expiryThreshold = getExpiryThresholdDate();
  const listings = await prisma.listing.findMany({
    where: {
      ...DISCOVERY_ELIGIBILITY_WHERE,
      id: { in: uniqueIds },
    },
    select: {
      ...DISCOVERY_LISTING_SELECT,
      bookings: {
        where: {
          OR: [
            { status: BookingStatus.CONFIRMED },
            { status: BookingStatus.PENDING, createdAt: { gt: expiryThreshold } },
          ],
        },
        select: DISCOVERY_LISTING_SELECT.bookings.select,
      },
    },
  }) as Omit<DiscoveryListing, "rating" | "reviewsCount">[];
  const byId = new Map((await enrichDiscoveryListings(listings)).map((listing) => [listing.id, listing]));
  return uniqueIds.flatMap((id) => {
    const listing = byId.get(id);
    return listing ? [listing] : [];
  });
}

type CmsListingPayload = ReturnType<typeof FeaturedListingsPayloadSchema.parse>;
export type ListingSelectionPayload = {
  city?: string;
  country?: string;
  /** Canonical ISO country code used when country text has legacy display suffixes. */
  countryCode?: string;
  category?: string;
  limit: number;
  sortBy: "POPULARITY" | "NEWEST" | "RATING" | "PRICE_ASC" | "PRICE_DESC";
  featuredOnly: boolean;
  listingIds?: string[];
  manualListingIds?: string[];
  selectionMethod?: "AUTOMATIC" | "MANUAL" | "HYBRID";
  // Advanced filters
  amenities?: string[];
  bedrooms?: number;
  bathrooms?: number;
  guests?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  minReviewsCount?: number;
  instantBook?: boolean;
  isGuestFavorite?: boolean;
  /** Internal template constraint for the persisted Superhost qualification. */
  superhostOnly?: boolean;
  // Rule builder
  rules?: {
    operator: "AND" | "OR";
    conditions: Array<{
      field: string;
      operator: string;
      value: string | number | boolean | string[] | number[];
    }>;
    groups?: Array<{
      operator: "AND" | "OR";
      conditions: Array<{
        field: string;
        operator: string;
        value: string | number | boolean | string[] | number[];
      }>;
      groups?: any[];
    }>;
  };
};

type CmsHomepageRow = {
  id: string;
  cmsSectionId?: string;
  templateId?: string;
  title: string;
  subtitle: string;
  type: "FEATURED_LISTINGS" | "PROPERTY_COLLECTION";
  priority?: number;
  listings: DiscoveryListing[];
  totalCount: number;
  listingIds: string[];
  seeAllHref: string;
};

function sortCmsListings(listings: DiscoveryListing[], sortBy: ListingSelectionPayload["sortBy"]) {
  const sorted = listings.slice();
  switch (sortBy) {
    case "NEWEST":
      return sorted.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
    case "RATING":
      return sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.id.localeCompare(b.id));
    case "PRICE_ASC":
      return sorted.sort((a, b) => (a.weekdayBasePrice ?? a.price) - (b.weekdayBasePrice ?? b.price) || a.id.localeCompare(b.id));
    case "PRICE_DESC":
      return sorted.sort((a, b) => (b.weekdayBasePrice ?? b.price) - (a.weekdayBasePrice ?? a.price) || a.id.localeCompare(b.id));
    case "POPULARITY":
    default:
      return sorted.sort((a, b) => calculatePopularityScore(b) - calculatePopularityScore(a) || a.id.localeCompare(b.id));
  }
}

function cmsListingsHref(payload: ListingSelectionPayload, cmsSectionId?: string): string {
  // Every row links through the same builder. The published section id stays
  // authoritative for membership and mandatory rules; the remaining parameters
  // describe that configuration in the public search vocabulary.
  return buildCmsSectionHref({ ...payload, cmsSectionId });
}

async function getAutomaticCmsEligibleListings(
  payload: ListingSelectionPayload,
  take = payload.limit,
): Promise<DiscoveryListing[]> {
  const category = payload.category?.trim();
  const country = payload.country?.trim();
  const countryCode = payload.countryCode?.trim().toUpperCase();
  const andFilters: any[] = [];
  if (country) {
    andFilters.push(countryCode
      ? {
          OR: [
            { country: { equals: country, mode: "insensitive" } },
            // Legacy listing forms persisted the display value (for example,
            // "India - IN"). It is still the same canonical ISO country.
            { country: { endsWith: ` - ${countryCode}`, mode: "insensitive" } },
          ],
        }
      : { country: { equals: country, mode: "insensitive" } });
  }
  if (category) {
    const { categoryCodes, propertyTypeValues } = expandPropertyTypeFilterTerms(category);
    andFilters.push({
      OR: [
        ...(propertyTypeValues.length
          ? [{ propertyType: { in: propertyTypeValues, mode: "insensitive" as const } }]
          : [{ propertyType: { equals: category, mode: "insensitive" as const } }]),
        ...(categoryCodes.length
          ? [{ placeCategory: { in: categoryCodes, mode: "insensitive" as const } }]
          : [{ placeCategory: { equals: category, mode: "insensitive" as const } }]),
      ],
    });
  }
  const where: any = {
    ...DISCOVERY_ELIGIBILITY_WHERE,
    ...(payload.city ? { city: { equals: payload.city, mode: "insensitive" } } : {}),
    ...(payload.featuredOnly ? { isFeatured: true } : {}),
    ...(andFilters.length ? { AND: andFilters } : {}),
    // Advanced filters
    ...(payload.amenities && payload.amenities.length > 0
      ? { amenities: { hasEvery: payload.amenities } }
      : {}),
    ...(payload.bedrooms !== undefined ? { bedrooms: { gte: payload.bedrooms } } : {}),
    ...(payload.bathrooms !== undefined ? { bathrooms: { gte: payload.bathrooms } } : {}),
    ...(payload.guests !== undefined ? { guests: { gte: payload.guests } } : {}),
    ...(payload.minPrice !== undefined || payload.maxPrice !== undefined
      ? {
          price: {
            ...(payload.minPrice !== undefined ? { gte: payload.minPrice } : {}),
            ...(payload.maxPrice !== undefined ? { lte: payload.maxPrice } : {}),
          },
        }
      : {}),
    ...(payload.instantBook ? { instantBook: true } : {}),
    ...(payload.isGuestFavorite ? { isGuestFavorite: true } : {}),
    ...(payload.superhostOnly ? { host: { is: { isSuperhost: true } } } : {}),
  };

  // Apply rule builder filters if present
  if (payload.rules) {
    const ruleWhere = buildRuleWhereClause(payload.rules);
    // Country/category constraints and custom rule groups are both mandatory.
    // Merging with Object.assign would replace the country AND group and could
    // let a country-aware row escape its resolved visitor country.
    if (ruleWhere.AND || ruleWhere.OR) {
      const ruleGroups = [
        ...(ruleWhere.AND || []),
        ...(ruleWhere.OR ? [{ OR: ruleWhere.OR }] : []),
      ];
      where.AND = [...(where.AND || []), ...ruleGroups];
    } else {
      Object.assign(where, ruleWhere);
    }
  }

  // Fetch more listings to account for post-filtering by rating/reviewsCount
  const fetchTake = Number.isFinite(take) ? Math.min(100, take * 3) : undefined;

  const listings = await prisma.listing.findMany({
    where,
    select: {
      ...DISCOVERY_LISTING_SELECT,
      bookings: {
        where: {
          OR: [
            { status: BookingStatus.CONFIRMED },
            { status: BookingStatus.PENDING, createdAt: { gt: getExpiryThresholdDate() } },
          ],
        },
        select: DISCOVERY_LISTING_SELECT.bookings.select,
      },
    },
    // Stable base ordering is used before in-memory score ordering. The CMS
    // schema caps a row at 50 cards, so this never scans the listing database.
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    ...(fetchTake ? { take: fetchTake } : {}),
  }) as Omit<DiscoveryListing, "rating" | "reviewsCount">[];

  const enriched = await enrichDiscoveryListings(listings);

  // Post-filter by rating and reviewsCount since these are computed from reviews
  let filtered = enriched;
  if (payload.minRating !== undefined) {
    filtered = filtered.filter((l) => (l.rating ?? 0) >= payload.minRating!);
  }
  if (payload.minReviewsCount !== undefined) {
    filtered = filtered.filter((l) => (l.reviewsCount ?? 0) >= payload.minReviewsCount!);
  }

  return sortCmsListings(filtered, payload.sortBy).slice(0, take);
}

function buildRuleWhereClause(rules: ListingSelectionPayload["rules"]): any {
  if (!rules) return {};

  const processGroup = (group: typeof rules): any => {
    const conditions: any[] = [];

    for (const condition of group.conditions || []) {
      const { field, operator, value } = condition;
      // Skip rating and reviewsCount as they are computed from reviews, not stored on Listing
      if (field === "rating" || field === "reviewsCount") {
        continue;
      }
      const fieldMap: Record<string, string> = {
        city: "city",
        country: "country",
        category: "propertyType",
        propertyType: "propertyType",
        placeCategory: "placeCategory",
        amenities: "amenities",
        bedrooms: "bedrooms",
        bathrooms: "bathrooms",
        guests: "guests",
        price: "price",
        weekdayBasePrice: "weekdayBasePrice",
        isFeatured: "isFeatured",
        isGuestFavorite: "isGuestFavorite",
        instantBook: "instantBook",
      };

      const prismaField = fieldMap[field] || field;
      let conditionWhere: any = {};

      switch (operator) {
        case "EQUALS":
          conditionWhere[prismaField] = { equals: value, mode: "insensitive" };
          break;
        case "NOT_EQUALS":
          conditionWhere[prismaField] = { not: { equals: value, mode: "insensitive" } };
          break;
        case "CONTAINS":
          conditionWhere[prismaField] = { contains: value, mode: "insensitive" };
          break;
        case "NOT_CONTAINS":
          conditionWhere[prismaField] = { not: { contains: value, mode: "insensitive" } };
          break;
        case "IN":
          conditionWhere[prismaField] = { in: Array.isArray(value) ? value : [value] };
          break;
        case "NOT_IN":
          conditionWhere[prismaField] = { notIn: Array.isArray(value) ? value : [value] };
          break;
        case "GREATER_THAN":
          conditionWhere[prismaField] = { gt: value };
          break;
        case "LESS_THAN":
          conditionWhere[prismaField] = { lt: value };
          break;
        case "GREATER_THAN_OR_EQUAL":
          conditionWhere[prismaField] = { gte: value };
          break;
        case "LESS_THAN_OR_EQUAL":
          conditionWhere[prismaField] = { lte: value };
          break;
      }

      conditions.push(conditionWhere);
    }

    for (const subGroup of group.groups || []) {
      conditions.push(processGroup(subGroup));
    }

    if (group.operator === "AND") {
      return { AND: conditions };
    } else {
      return { OR: conditions };
    }
  };

  return processGroup(rules);
}

async function getCmsEligibleListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const configuredIds = [...new Set((payload.manualListingIds || payload.listingIds || []).filter(Boolean))];
  const selectionMethod = payload.selectionMethod || (configuredIds.length ? "MANUAL" : "AUTOMATIC");
  const manual = configuredIds.length ? await getEligibleDiscoveryListingsByIds(configuredIds) : [];

  if (selectionMethod === "MANUAL") return manual.slice(0, payload.limit);
  const automatic = await getAutomaticCmsEligibleListings(
    payload,
    Number.isFinite(payload.limit)
      ? Math.min(50, payload.limit + (selectionMethod === "HYBRID" ? manual.length : 0))
      : Number.POSITIVE_INFINITY,
  );
  if (selectionMethod !== "HYBRID") return automatic.slice(0, payload.limit);

  const selectedIds = new Set(manual.map((listing) => listing.id));
  return [...manual, ...automatic.filter((listing) => !selectedIds.has(listing.id))].slice(0, payload.limit);
}

export async function resolveCmsSectionListings(
  templateId: string,
  query: ListingSelectionPayload,
  options: { limit?: number; visitorCountryCode?: string | null } = {},
): Promise<DiscoveryListing[]> {
  const sectionTemplateId = templateId in SECTION_TEMPLATE_REGISTRY
    ? templateId as SectionTemplateId
    : "LISTING_CARD_CAROUSEL";
  const typeConfig = getSectionTypeConfig(sectionTemplateId);
  const payload: ListingSelectionPayload = {
    city: query.city,
    country: query.country,
    category: query.category,
    featuredOnly: query.featuredOnly,
    limit: options.limit ?? query.limit,
    sortBy: query.sortBy,
    manualListingIds: query.manualListingIds,
    selectionMethod: query.selectionMethod && typeConfig.allowedSelectionMethods.includes(query.selectionMethod)
      ? query.selectionMethod
      : typeConfig.defaultSelectionMethod,
    amenities: query.amenities,
    bedrooms: query.bedrooms,
    bathrooms: query.bathrooms,
    guests: query.guests,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    minRating: query.minRating,
    minReviewsCount: query.minReviewsCount,
    instantBook: query.instantBook,
    isGuestFavorite: query.isGuestFavorite,
    rules: query.rules,
  };

  switch (sectionTemplateId) {
    case "FEATURED_PROPERTIES":
      return getFeaturedPropertiesCmsListings(payload);
    case "LUXURY_PREMIUM_STAYS":
      return getLuxuryPremiumCmsListings(payload);
    case "BUDGET_FRIENDLY_PROPERTIES":
      return getBudgetFriendlyCmsListings(payload);
    case "NEWLY_PUBLISHED_STAYS":
      return getNewlyPublishedCmsListings(payload);
    case "CATEGORY_BASED_STAYS":
      return getCategoryBasedCmsListings(payload);
    case "AMENITY_BASED_STAYS":
      return getAmenityBasedCmsListings(payload);
    case "DESTINATION_SPECIFIC_PROPERTIES":
      return getDestinationSpecificCmsListings(payload);
    case "SEASONAL_PROMOTIONAL_COLLECTIONS":
      return getSeasonalPromotionalCmsListings(payload);
    case "TRENDING_PROPERTIES":
      return getTrendingCmsListings(payload);
    case "TOP_RATED_STAYS":
      return getTopRatedCmsListings(payload);
    case "NEARBY_PROPERTIES":
      return getNearbyCmsListings(payload);
    // Discovery row types
    case "GUEST_FAVOURITES":
      return getGuestFavouritesCmsListings(payload);
    case "POPULAR_HOMES":
      return getPopularHomesCmsListings(payload);
    case "LUXURY_VILLAS":
      return getLuxuryVillasCmsListings(payload);
    case "TOP_RATED_5_STAR_STAYS":
      return getTopRated5StarCmsListings(payload);
    case "CITY_APARTMENTS":
      return getCityApartmentsCmsListings(payload);
    case "COZY_CABINS":
      return getCozyCabinsCmsListings(payload);
    case "FAMILY_FRIENDLY_HOMES":
      return getFamilyFriendlyHomesCmsListings(payload);
    case "RECOMMENDED_STAYS":
      return getRecommendedStaysCmsListings(payload);
    case "SUPERHOST_STAYS":
      return getSuperhostStaysCmsListings(payload);
    case "GREAT_VALUE_STAYS":
      return getGreatValueStaysCmsListings(payload);
    case "TRENDING_STAYS":
      return getTrendingStaysCmsListings(payload);
    // Country-aware discovery row types (property rows)
    case "POPULAR_HOMES_IN_COUNTRY":
      return getPopularHomesInCountryCmsListings(payload, options.visitorCountryCode);
    case "NEWLY_ADDED_IN_COUNTRY":
      return getNewlyAddedInCountryCmsListings(payload, options.visitorCountryCode);
    case "RECOMMENDED_IN_COUNTRY":
      return getRecommendedInCountryCmsListings(payload, options.visitorCountryCode);
    case "LISTING_CARD_CAROUSEL":
    default:
      return getCmsEligibleListings(payload);
  }
}

async function getFeaturedPropertiesCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const featuredPayload = { ...payload, featuredOnly: true };
  const configuredIds = [...new Set((featuredPayload.manualListingIds || featuredPayload.listingIds || []).filter(Boolean))];
  const manual = configuredIds.length
    ? (await getEligibleDiscoveryListingsByIds(configuredIds)).filter((listing) => listing.isFeatured)
    : [];

  if (featuredPayload.selectionMethod === "MANUAL") return manual.slice(0, featuredPayload.limit);
  const automatic = await getAutomaticCmsEligibleListings(
    featuredPayload,
    Number.isFinite(featuredPayload.limit)
      ? Math.min(50, featuredPayload.limit + (featuredPayload.selectionMethod === "HYBRID" ? manual.length : 0))
      : Number.POSITIVE_INFINITY,
  );
  if (featuredPayload.selectionMethod !== "HYBRID") return automatic.slice(0, featuredPayload.limit);

  const selectedIds = new Set(manual.map((listing) => listing.id));
  return [...manual, ...automatic.filter((listing) => !selectedIds.has(listing.id))].slice(0, featuredPayload.limit);
}

async function getLuxuryPremiumCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const luxuryPayload = { ...payload, minPrice: payload.minPrice ?? 50000, sortBy: payload.sortBy ?? "PRICE_DESC" };
  return getCmsEligibleListings(luxuryPayload);
}

async function getBudgetFriendlyCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const budgetPayload = { ...payload, maxPrice: payload.maxPrice ?? 15000, sortBy: payload.sortBy ?? "PRICE_ASC" };
  return getCmsEligibleListings(budgetPayload);
}

async function getNewlyPublishedCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const newPayload: ListingSelectionPayload = { ...payload, sortBy: "NEWEST" };
  return getCmsEligibleListings(newPayload);
}

async function getCategoryBasedCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  if (!payload.category) return [];
  return getCmsEligibleListings(payload);
}

async function getAmenityBasedCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  if (!payload.amenities || payload.amenities.length === 0) return [];
  return getCmsEligibleListings(payload);
}

async function getDestinationSpecificCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  if (!payload.city || !payload.country) return [];
  return getCmsEligibleListings(payload);
}

async function getSeasonalPromotionalCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  return getCmsEligibleListings(payload);
}

async function getTrendingCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const trendingPayload = { ...payload, sortBy: payload.sortBy ?? "POPULARITY" };
  return getCmsEligibleListings(trendingPayload);
}

async function getTopRatedCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const topRatedPayload: ListingSelectionPayload = {
    ...payload,
    sortBy: "RATING",
    minRating: payload.minRating ?? 4.5,
    minReviewsCount: payload.minReviewsCount ?? 10,
  };
  return getCmsEligibleListings(topRatedPayload);
}

async function getNearbyCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  return getCmsEligibleListings(payload);
}

// Discovery row type resolvers
async function getGuestFavouritesCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  return getCmsEligibleListings({
    ...payload,
    isGuestFavorite: true,
    sortBy: payload.sortBy ?? "POPULARITY",
  });
}

async function getPopularHomesCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  // Use the generic resolver with popularity sort
  const popularPayload = { ...payload, sortBy: payload.sortBy ?? "POPULARITY" };
  return getCmsEligibleListings(popularPayload);
}

async function getLuxuryVillasCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const luxuryPayload = { 
    ...payload, 
    minPrice: payload.minPrice ?? 25000, 
    sortBy: payload.sortBy ?? "PRICE_DESC" 
  };
  return getCmsEligibleListings(luxuryPayload);
}

async function getTopRated5StarCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const topRatedPayload: ListingSelectionPayload = {
    ...payload,
    sortBy: "RATING",
    minRating: payload.minRating ?? 4.7,
  };
  return getCmsEligibleListings(topRatedPayload);
}

async function getCityApartmentsCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  if (!payload.category) return [];
  return getCmsEligibleListings(payload);
}

async function getCozyCabinsCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  if (!payload.category) return [];
  return getCmsEligibleListings(payload);
}

async function getFamilyFriendlyHomesCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const familyPayload = { 
    ...payload, 
    guests: payload.guests ?? 4,
    sortBy: payload.sortBy ?? "POPULARITY" 
  };
  return getCmsEligibleListings(familyPayload);
}

async function getRecommendedStaysCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const recommendedPayload = { ...payload, sortBy: payload.sortBy ?? "POPULARITY" };
  return getCmsEligibleListings(recommendedPayload);
}

async function getSuperhostStaysCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  return getCmsEligibleListings({
    ...payload,
    superhostOnly: true,
    sortBy: payload.sortBy ?? "POPULARITY",
  });
}

async function getGreatValueStaysCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const valuePayload = { 
    ...payload, 
    maxPrice: payload.maxPrice ?? 18000, 
    sortBy: payload.sortBy ?? "POPULARITY" 
  };
  return getCmsEligibleListings(valuePayload);
}

async function getTrendingStaysCmsListings(payload: ListingSelectionPayload): Promise<DiscoveryListing[]> {
  const trendingPayload = { ...payload, sortBy: payload.sortBy ?? "POPULARITY" };
  return getCmsEligibleListings(trendingPayload);
}

/**
 * These templates are dynamic collections, not fixed country collections.
 * Listing.country is stored as the canonical country name, while request
 * location uses ISO-3166 alpha-2 codes, so always translate the resolved
 * visitor code before querying. A persisted query.country is deliberately
 * ignored here: it is an admin preview/filter value and must not pin a
 * "Your Country" row to a different visitor's inventory.
 */
function getVisitorCountryListingValue(visitorCountryCode?: string | null): string | null {
  if (!visitorCountryCode) return null;
  return Country.getCountryByCode(visitorCountryCode.trim().toUpperCase())?.name || null;
}

async function getPopularHomesInCountryCmsListings(payload: ListingSelectionPayload, visitorCountryCode?: string | null): Promise<DiscoveryListing[]> {
  const country = getVisitorCountryListingValue(visitorCountryCode);
  if (!country) return [];
  const sortBy = (payload.sortBy ?? "POPULARITY") as ListingSelectionPayload["sortBy"];
  const countryPayload = { ...payload, country, countryCode: visitorCountryCode || undefined, sortBy };
  return getCmsEligibleListings(countryPayload);
}

async function getNewlyAddedInCountryCmsListings(payload: ListingSelectionPayload, visitorCountryCode?: string | null): Promise<DiscoveryListing[]> {
  const country = getVisitorCountryListingValue(visitorCountryCode);
  if (!country) return [];
  const countryPayload = { ...payload, country, countryCode: visitorCountryCode || undefined, sortBy: "NEWEST" as const };
  return getCmsEligibleListings(countryPayload);
}

async function getRecommendedInCountryCmsListings(payload: ListingSelectionPayload, visitorCountryCode?: string | null): Promise<DiscoveryListing[]> {
  const country = getVisitorCountryListingValue(visitorCountryCode);
  if (!country) return [];
  const sortBy = (payload.sortBy ?? "POPULARITY") as ListingSelectionPayload["sortBy"];
  const countryPayload = { ...payload, country, countryCode: visitorCountryCode || undefined, sortBy };
  return getCmsEligibleListings(countryPayload);
}

export interface NearbyDestinationItem {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  imageUrl: string;
  listingCount: number;
  distanceKm?: number;
  href: string;
}

export interface MostBookedCityItem {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  imageUrl: string;
  bookingCount: number;
  href: string;
}

export interface TouristDestinationItem {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  imageUrl: string;
  listingCount: number;
  isVerified: boolean;
  href: string;
}

async function getNearbyDestinationsForCountry(
  visitorCountryCode: string | null,
  visitorCity: string | null,
  visitorLat: number | null,
  visitorLng: number | null,
  maxDistanceKm: number = 300,
  minListingCount: number = 1,
  maxDestinations: number = 8,
): Promise<NearbyDestinationItem[]> {
  if (!visitorCountryCode) return [];

  const allListings = await getDiscoveryCandidateListings();
  const countryListings = allListings.filter((l) => l.country?.toLowerCase() === visitorCountryCode.toLowerCase());

  if (!countryListings.length) return [];

  let originLat = visitorLat;
  let originLng = visitorLng;
  let originCity = visitorCity;

  if ((originLat == null || originLng == null) && originCity) {
    const targetCity = originCity;
    const cityListings = countryListings.filter((l) => l.city?.toLowerCase() === targetCity.toLowerCase() && l.latitude != null && l.longitude != null);
    if (cityListings.length) {
      originLat = cityListings.reduce((sum, l) => sum + (l.latitude as number), 0) / cityListings.length;
      originLng = cityListings.reduce((sum, l) => sum + (l.longitude as number), 0) / cityListings.length;
    }
  }

  if (originLat == null || originLng == null) {
    const firstWithCoords = countryListings.find((l) => l.latitude != null && l.longitude != null);
    if (firstWithCoords) {
      originLat = firstWithCoords.latitude!;
      originLng = firstWithCoords.longitude!;
      originCity = firstWithCoords.city || null;
    }
  }

  if (originLat == null || originLng == null) {
    return [];
  }

  const cityGroups = new Map<string, { city: string; country: string; listings: DiscoveryListing[]; lat: number; lng: number }>();
  for (const listing of countryListings) {
    const city = listing.city?.trim();
    if (!city || listing.latitude == null || listing.longitude == null) continue;
    if (city.toLowerCase() === originCity?.toLowerCase()) continue;

    const key = `${visitorCountryCode.toLowerCase()}:${city.toLowerCase()}`;
    const group = cityGroups.get(key) ?? { city, country: listing.country || visitorCountryCode, listings: [], lat: 0, lng: 0 };
    group.listings.push(listing);
    group.lat = group.listings.reduce((sum, l) => sum + (l.latitude as number), 0) / group.listings.length;
    group.lng = group.listings.reduce((sum, l) => sum + (l.longitude as number), 0) / group.listings.length;
    cityGroups.set(key, group);
  }

  const destinationItems: NearbyDestinationItem[] = [];
  for (const [, group] of cityGroups) {
    if (group.listings.length < minListingCount) continue;
    const distanceKm = calculateDistance(originLat, originLng, group.lat, group.lng);
    if (distanceKm < 5 || distanceKm > maxDistanceKm) continue;

    const sampleListing = group.listings[0];
    const countryObj = Country.getCountryByCode(visitorCountryCode);
    destinationItems.push({
      id: `nearby-${visitorCountryCode.toLowerCase()}-${group.city.toLowerCase().replace(/\s+/g, "-")}`,
      name: group.city,
      country: countryObj?.name || visitorCountryCode,
      countryCode: visitorCountryCode,
      city: group.city,
      imageUrl: sampleListing.photos[0] ?? "/images/home/hero-banner.png",
      listingCount: group.listings.length,
      distanceKm: Math.round(distanceKm),
      href: `/listings?city=${encodeURIComponent(group.city)}&destination=${encodeURIComponent(group.city)}&country=${encodeURIComponent(visitorCountryCode)}&countryCode=${visitorCountryCode}`,
    });
  }

  destinationItems.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  return destinationItems.slice(0, maxDestinations);
}

async function getMostBookedCitiesForCountry(
  visitorCountryCode: string | null,
  minBookingCount: number = 5,
  bookingWindowDays: number = 90,
  maxDestinations: number = 8,
): Promise<MostBookedCityItem[]> {
  if (!visitorCountryCode) return [];

  const { BookingStatus } = await import("@/generated/prisma/enums");
  const { getExpiryThresholdDate } = await import("@/lib/booking/booking-expiry");
  const { prisma } = await import("@/lib/db/prisma");

  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - bookingWindowDays);

  const bookings = await prisma.booking.findMany({
    where: {
      status: BookingStatus.CONFIRMED,
      createdAt: { gte: windowStart },
      listing: {
        country: { equals: visitorCountryCode, mode: "insensitive" },
        ...PUBLIC_LISTING_VISIBILITY_WHERE,
      },
    },
    select: {
      listing: { select: { city: true, country: true, photos: true } },
    },
  });

  const cityBookingCounts = new Map<string, { city: string; country: string; countryCode: string; count: number; samplePhotos: string[] }>();
  for (const booking of bookings) {
    const city = booking.listing.city?.trim();
    if (!city) continue;
    const key = `${visitorCountryCode.toLowerCase()}:${city.toLowerCase()}`;
    const current = cityBookingCounts.get(key) ?? { city, country: booking.listing.country || visitorCountryCode, countryCode: visitorCountryCode, count: 0, samplePhotos: booking.listing.photos || [] };
    current.count += 1;
    cityBookingCounts.set(key, current);
  }

  const qualifiedCities = [...cityBookingCounts.values()].filter((c) => c.count >= minBookingCount);
  if (!qualifiedCities.length) return [];

  qualifiedCities.sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));

  return qualifiedCities.slice(0, maxDestinations).map((c) => ({
    id: `most-booked-${c.countryCode.toLowerCase()}-${c.city.toLowerCase().replace(/\s+/g, "-")}`,
    name: c.city,
    country: c.country,
    countryCode: c.countryCode,
    city: c.city,
    imageUrl: c.samplePhotos[0] ?? "/images/home/hero-banner.png",
    bookingCount: c.count,
    href: `/listings?city=${encodeURIComponent(c.city)}&destination=${encodeURIComponent(c.city)}&country=${encodeURIComponent(c.countryCode)}&countryCode=${c.countryCode}`,
  }));
}

async function getTouristDestinationsForCountry(
  visitorCountryCode: string | null,
  minListingCount: number = 1,
  maxDestinations: number = 8,
  onlyVerified: boolean = true,
): Promise<TouristDestinationItem[]> {
  if (!visitorCountryCode) return [];

  const { prisma } = await import("@/lib/db/prisma");
  const { getListingStats } = await import("@/services/featured-destinations.service");

  const stats = await getListingStats();
  const countryStats = [...stats.entries()]
    .filter(([key]) => key.startsWith(`${visitorCountryCode.toUpperCase()}::`))
    .filter(([, stat]) => stat.count >= minListingCount);

  if (!countryStats.length) return [];

  const keys = countryStats.map(([key]) => key);
  const destinations = keys.length
    ? await prisma.destination.findMany({
        where: {
          cityName: { not: null },
          countryCode: visitorCountryCode,
          isActive: true,
          OR: keys.map((key) => {
            const [, normalizedName] = key.split("::");
            return { cityName: { equals: normalizedName.replace(/\b\w/g, (l) => l.toUpperCase()), mode: "insensitive" as const } };
          }),
        },
        select: { id: true, cityName: true, countryCode: true, coverImageUrl: true, slug: true, isActive: true },
      })
    : [];

  const destinationByKey = new Map<string, { id: string; coverImageUrl: string | null; slug: string; isActive: boolean }>();
  for (const d of destinations) {
    if (d.cityName) {
      const key = `destinationKey` in globalThis ? (globalThis as any).destinationKey(d.cityName, d.countryCode) : `${d.countryCode.toUpperCase()}::${d.cityName.toLowerCase().replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s*[-–]\s*[a-z]{2,3}$/i, "").split(",")[0].trim().toLocaleLowerCase()}`;
      destinationByKey.set(key, { id: d.id, coverImageUrl: d.coverImageUrl, slug: d.slug, isActive: d.isActive });
    }
  }

  const countryObj = Country.getCountryByCode(visitorCountryCode);
  const items: TouristDestinationItem[] = [];

  for (const [key, stat] of countryStats) {
    const [, normalizedName] = key.split("::");
    const name = normalizedName.replace(/\b\w/g, (l) => l.toUpperCase());
    const dest = destinationByKey.get(key);
    const isVerified = !!dest?.id;

    if (onlyVerified && !isVerified) continue;

    items.push({
      id: `tourist-${visitorCountryCode.toLowerCase()}-${normalizedName.replace(/\s+/g, "-")}`,
      name,
      country: countryObj?.name || visitorCountryCode,
      countryCode: visitorCountryCode,
      city: name,
      imageUrl: dest?.coverImageUrl || "/images/home/hero-banner.png",
      listingCount: stat.count,
      isVerified,
      href: `/listings?city=${encodeURIComponent(name)}&destination=${encodeURIComponent(name)}&country=${encodeURIComponent(visitorCountryCode)}&countryCode=${visitorCountryCode}`,
    });
  }

  items.sort((a, b) => b.listingCount - a.listingCount || a.name.localeCompare(b.name));
  return items.slice(0, maxDestinations);
}

async function resolvePublishedCmsHomepageRows(
  visitorCountryCode?: string | null,
): Promise<CmsHomepageRow[]> {
  const managedConfiguration = await homepageSectionsService.getPublishedConfiguration();
  if (managedConfiguration) {
    // Include all template IDs that support property queries
    const propertyQueryTemplates = [
      "LISTING_CARD_CAROUSEL",
      "FEATURED_PROPERTIES",
      "LUXURY_PREMIUM_STAYS",
      "BUDGET_FRIENDLY_PROPERTIES",
      "NEWLY_PUBLISHED_STAYS",
      "CATEGORY_BASED_STAYS",
      "AMENITY_BASED_STAYS",
      "DESTINATION_SPECIFIC_PROPERTIES",
      "SEASONAL_PROMOTIONAL_COLLECTIONS",
      "TRENDING_PROPERTIES",
      "TOP_RATED_STAYS",
      "NEARBY_PROPERTIES",
      // Discovery row types
      "GUEST_FAVOURITES",
      "POPULAR_HOMES",
      "LUXURY_VILLAS",
      "TOP_RATED_5_STAR_STAYS",
      "CITY_APARTMENTS",
      "COZY_CABINS",
      "FAMILY_FRIENDLY_HOMES",
      "RECOMMENDED_STAYS",
      "SUPERHOST_STAYS",
      "GREAT_VALUE_STAYS",
      "TRENDING_STAYS",
      // Country-aware property row types
      "POPULAR_HOMES_IN_COUNTRY",
      "NEWLY_ADDED_IN_COUNTRY",
      "RECOMMENDED_IN_COUNTRY",
    ] as const;

    const managedRows = await Promise.all(managedConfiguration.sections
      .filter((section) => section.isVisible && propertyQueryTemplates.includes(section.templateId as any) && section.propertyQuery)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.sectionKey.localeCompare(b.sectionKey))
      .map(async (section) => {
        // Resolve the complete published eligible collection once. The homepage
        // keeps its existing preview cap later, while this count and ordered ID
        // list remain the source of truth for View All and lazy pagination.
        const listings = await resolveCmsSectionListings(section.templateId, section.propertyQuery!, {
          limit: Number.POSITIVE_INFINITY,
          visitorCountryCode,
        });
        if (!listings.length) return null;
        const cmsSectionId = section.id || section.sectionKey;
        return {
          id: `cms-homepage-section-${cmsSectionId}`,
          cmsSectionId,
          templateId: section.templateId,
          title: section.title || section.sectionKey,
          subtitle: section.subtitle || section.description || "",
          type: "PROPERTY_COLLECTION" as const,
          priority: section.displayOrder,
          listings,
          totalCount: listings.length,
          listingIds: listings.map((listing) => listing.id),
          seeAllHref: cmsListingsHref(section.propertyQuery!, cmsSectionId),
        } satisfies CmsHomepageRow;
      }));
    return managedRows.flatMap((row) => (row === null ? [] : [row]));
  }

  // Fallback to legacy CMS content for backward compatibility
  const [featuredListings, propertyCollections] = await Promise.all([
    cmsPublicService.listPublishedContents(CmsContentTypeEnum.FEATURED_LISTINGS),
    cmsPublicService.listPublishedContents(CmsContentTypeEnum.PROPERTY_COLLECTION),
  ]);

  const contentRows = [
    ...featuredListings.map((content) => ({ content, type: "FEATURED_LISTINGS" as const })),
    ...propertyCollections.map((content) => ({ content, type: "PROPERTY_COLLECTION" as const })),
  ];
  const rows: (CmsHomepageRow | null)[] = await Promise.all(contentRows.map(async ({ content, type }) => {
    const parsed = FeaturedListingsPayloadSchema.safeParse(content.payload);
    if (!parsed.success) return null;
    const listings = await getCmsEligibleListings(parsed.data);
    if (!listings.length) return null;
    return {
      id: `cms-${type.toLowerCase()}-${content.id}`,
      title: parsed.data.title || content.title,
      subtitle: parsed.data.subtitle,
      type,
      listings,
      totalCount: listings.length,
      listingIds: listings.map((listing) => listing.id),
      seeAllHref: cmsListingsHref(parsed.data),
    } satisfies CmsHomepageRow;
  }));

  return rows.filter((row): row is CmsHomepageRow => row !== null);
}

/** Resolve the campaign and its listings once, then project the selected presentation. */
async function resolvePublishedCampaignHomepagePlacements(
  visitorCountryCode?: string | null,
): Promise<CampaignHomepagePlacementResolution> {
  const configuration = await homepageSectionsService.getPublishedConfiguration();
  if (!configuration) return { placements: [], nextLifecycleBoundary: null };

  const sections = configuration.sections
    .filter((section) => section.isVisible && isCampaignPresentationTemplate(section.templateId) && section.campaignId)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.sectionKey.localeCompare(b.sectionKey));
  if (!sections.length) return { placements: [], nextLifecycleBoundary: null };

  const campaignIds = [...new Set(sections.map((section) => section.campaignId!).filter(Boolean))];
  const campaigns = await prisma.cmsContent.findMany({
    where: { id: { in: campaignIds }, type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN, status: "PUBLISHED" },
    include: { publication: { include: { version: true } } },
  });
  const byId = new Map(campaigns.map((campaign) => [campaign.id, campaign]));
  const resolved = new Map<string, { payload: ReturnType<typeof validateCampaignPayload>; versionId: string; properties: HomepageProperty[]; propertyCount: number; appearanceConfigured: boolean }>();
  const now = Date.now();
  let nextLifecycleBoundary: Date | null = null;

  for (const campaignId of campaignIds) {
    const campaign = byId.get(campaignId);
    const version = campaign?.publication?.version;
    if (!campaign || !version) continue;
    const metadata = campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
      ? campaign.metadata as Record<string, unknown>
      : {};
    let payload: ReturnType<typeof validateCampaignPayload>;
    try {
      payload = validateCampaignPayload(version.payload);
    } catch {
      continue;
    }
    for (const lifecycleAt of [payload.schedule.startAt, payload.schedule.endAt]) {
      if (!lifecycleAt) continue;
      const boundary = new Date(lifecycleAt);
      if (boundary.getTime() > now && (!nextLifecycleBoundary || boundary < nextLifecycleBoundary)) {
        nextLifecycleBoundary = boundary;
      }
    }
    const lifecycle = getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (lifecycle !== "ACTIVE" || !payload.coverImageUrl.trim()) continue;
    if (payload.audience.audienceType !== "ALL") continue;
    if (payload.audience.visitorCountries.length && (!visitorCountryCode || !payload.audience.visitorCountries.includes(visitorCountryCode.toUpperCase()))) continue;
    if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) continue;

    const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
      ? metadata.hostParticipations as Record<string, HostParticipationRecord>
      : {};
    const campaignProperties = await campaignEligibilityService.resolveCampaignProperties({
      campaignPayload: payload,
      hostParticipations,
      campaignId,
      publishedVersionId: version.id,
      publicOnly: true,
      limit: 100,
    });
    const listings = await getEligibleDiscoveryListingsByIds(campaignProperties.properties.map((property) => property.id));
    resolved.set(campaignId, {
      payload,
      versionId: version.id,
      properties: listings.map((listing) => toProperty(listing)),
      propertyCount: campaignProperties.total,
      appearanceConfigured: hasCampaignAppearanceConfig(version.payload),
    });
  }

  // Resolve all canonical destination CTA references in one query. Accepting
  // `slug` as a lookup key preserves previously published campaigns while new
  // campaigns persist the immutable Destination id.
  const destinationReferences = [...resolved.values()]
    .flatMap(({ payload }) => payload.cta.targetType === "DESTINATION" && payload.cta.targetReference.trim()
      ? [payload.cta.targetReference.trim()]
      : []);
  const destinations = destinationReferences.length
    ? await prisma.destination.findMany({
        where: {
          isActive: true,
          OR: [
            { id: { in: destinationReferences } },
            { slug: { in: destinationReferences } },
          ],
        },
        select: { id: true, slug: true, cityName: true, countryName: true, countryCode: true },
      })
    : [];
  const destinationsByReference = new Map<string, (typeof destinations)[number]>();
  for (const destination of destinations) {
    destinationsByReference.set(destination.id, destination);
    destinationsByReference.set(destination.slug, destination);
  }

  const placements = sections.flatMap((section) => {
    const campaign = resolved.get(section.campaignId!);
    if (!campaign) return [];
    const requiresProperties = section.templateId === "CAMPAIGN_PROPERTY_CAROUSEL" || section.templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
    const maxProperties = section.maxProperties ?? 12;
    const properties = campaign.properties.slice(0, maxProperties);
    if (requiresProperties && !properties.length) return [];
    if (section.templateId === "CAMPAIGN_DESTINATION_SPOTLIGHT" && campaign.payload.cta.targetType !== "DESTINATION") return [];

    const title = section.title?.trim() || campaign.payload.publicHeading;
    const subtitle = section.subtitle?.trim() || campaign.payload.subtitle;
    const destination = campaign.payload.cta.targetType === "DESTINATION"
      ? destinationsByReference.get(campaign.payload.cta.targetReference.trim())
      : undefined;
    const cta = campaign.payload.cta.label.trim()
      ? { label: campaign.payload.cta.label, href: buildCampaignCtaHref(section.campaignId!, campaign.payload.cta.targetType, campaign.payload.cta.targetReference, destination) }
      : undefined;
    return [{
      id: section.id || section.sectionKey,
      campaignId: section.campaignId!,
      campaignVersionId: campaign.versionId,
      presentation: section.templateId as CampaignHomepagePlacement["presentation"],
      title,
      subtitle,
      description: campaign.payload.description,
      coverImageUrl: campaign.payload.coverImageUrl,
      coverImageAlt: campaign.payload.coverImageAlt || title,
      appearance: resolveCampaignAppearance(campaign.payload.appearance),
      appearanceConfigured: campaign.appearanceConfigured,
      promotionalLabel: campaign.payload.promotionalLabel || undefined,
      offerDescription: campaign.payload.campaignType === "MARKETING"
        ? undefined
        : campaign.payload.campaignType === "COUPON"
          ? `${formatDiscountSummary(campaign.payload.offer, campaign.payload.campaignType)} with coupon`
          : `${formatDiscountSummary(campaign.payload.offer, campaign.payload.campaignType)} eligible stays`,
      campaignType: campaign.payload.campaignType,
      couponCode: campaign.payload.campaignType === "COUPON" ? campaign.payload.offer.couponCode || undefined : undefined,
      cta,
      destinationReference: section.templateId === "CAMPAIGN_DESTINATION_SPOTLIGHT"
        ? destination?.cityName || campaign.payload.cta.targetReference
        : undefined,
      properties,
      propertyCount: campaign.propertyCount,
      priority: section.displayOrder,
    } satisfies CampaignHomepagePlacement];
  });
  return { placements, nextLifecycleBoundary };
}

/**
 * Resolves published editorial marketing sections exclusively from the
 * committed homepage publication revision, enforcing server schedule windows
 * and verifying live review, listing, and destination dependencies.
 */
async function resolvePublishedMarketingHomepageSections(): Promise<MarketingHomepageSectionResolution> {
  const configuration = await homepageSectionsService.getPublishedConfiguration();
  if (!configuration) return { sections: [], nextLifecycleBoundary: null };

  const candidateSections = configuration.sections
    .filter((section) => section.isVisible && isMarketingSectionTemplate(section.templateId))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.sectionKey.localeCompare(b.sectionKey));
  if (!candidateSections.length) return { sections: [], nextLifecycleBoundary: null };

  const nowMs = Date.now();
  let nextLifecycleBoundary: Date | null = null;
  const activeCandidates: Array<{
    section: (typeof candidateSections)[number];
    templateId: MarketingSectionTemplateId;
    config: ReturnType<typeof createDefaultMarketingConfig>;
  }> = [];

  for (const section of candidateSections) {
    const templateId = section.templateId as MarketingSectionTemplateId;
    const defaults = createDefaultMarketingConfig(templateId);
    const parsedConfig = MarketingConfigSchema.safeParse(section.marketingConfig ?? defaults);
    if (!parsedConfig.success) continue;
    const config = parsedConfig.data;

    for (const boundaryAt of [config.schedule.startAt, config.schedule.endAt]) {
      if (!boundaryAt) continue;
      const boundaryDate = new Date(boundaryAt);
      if (!Number.isNaN(boundaryDate.getTime()) && boundaryDate.getTime() > nowMs) {
        if (!nextLifecycleBoundary || boundaryDate < nextLifecycleBoundary) {
          nextLifecycleBoundary = boundaryDate;
        }
      }
    }

    const startMs = config.schedule.startAt ? new Date(config.schedule.startAt).getTime() : null;
    const endMs = config.schedule.endAt ? new Date(config.schedule.endAt).getTime() : null;
    if (startMs !== null && !Number.isNaN(startMs) && nowMs < startMs) continue;
    if (endMs !== null && !Number.isNaN(endMs) && nowMs >= endMs) continue;

    activeCandidates.push({ section, templateId, config });
  }

  if (!activeCandidates.length) return { sections: [], nextLifecycleBoundary };

  const reviewIds = [
    ...new Set(
      activeCandidates.flatMap(({ templateId, config }) =>
        templateId === "MARKETING_TESTIMONIALS" ? config.selectedReviews.map((r) => r.id) : [],
      ),
    ),
  ];
  const listingIds = [
    ...new Set(
      activeCandidates.flatMap(({ config }) =>
        config.cta.enabled && config.cta.targetType === "PROPERTY" && config.cta.targetReference.trim()
          ? [config.cta.targetReference.trim()]
          : [],
      ),
    ),
  ];
  const destinationRefs = [
    ...new Set(
      activeCandidates.flatMap(({ config }) =>
        config.cta.enabled && config.cta.targetType === "DESTINATION" && config.cta.targetReference.trim()
          ? [config.cta.targetReference.trim()]
          : [],
      ),
    ),
  ];
  const internalStaticSlugs = [
    ...new Set(
      activeCandidates.flatMap(({ config }) => {
        if (!config.cta.enabled || config.cta.targetType !== "INTERNAL_PAGE") return [];
        const slug = extractCmsStaticPageSlug(config.cta.targetReference);
        return slug ? [slug] : [];
      }),
    ),
  ];

  const [approvedReviews, activeListings, activeDestinations, publishedStaticPages] = await Promise.all([
    reviewIds.length
      ? prisma.review.findMany({
          where: {
            id: { in: reviewIds },
            status: ReviewStatus.PUBLISHED,
            direction: ReviewDirection.GUEST_TO_PROPERTY,
          },
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            author: { select: { name: true, image: true } },
            listing: { select: { title: true } },
          },
        })
      : Promise.resolve([]),
    listingIds.length
      ? prisma.listing.findMany({
          where: {
            id: { in: listingIds },
            ...PUBLIC_LISTING_VISIBILITY_WHERE,
          },
          select: { id: true, customSlug: true },
        })
      : Promise.resolve([]),
    destinationRefs.length
      ? prisma.destination.findMany({
          where: {
            isActive: true,
            OR: [{ id: { in: destinationRefs } }, { slug: { in: destinationRefs } }],
          },
          select: { id: true, slug: true, cityName: true, countryName: true, countryCode: true },
        })
      : Promise.resolve([]),
    internalStaticSlugs.length
      ? prisma.cmsContent.findMany({
          where: {
            type: CmsContentTypeEnum.STATIC_PAGE,
            status: CmsContentStatus.PUBLISHED,
            slug: { in: internalStaticSlugs },
          },
          select: { slug: true },
        })
      : Promise.resolve([]),
  ]);

  const reviewsById = new Map(approvedReviews.map((r) => [r.id, r]));
  const listingsById = new Map(activeListings.map((l) => [l.id, l]));
  const destinationsByRef = new Map<string, (typeof activeDestinations)[number]>();
  for (const dest of activeDestinations) {
    destinationsByRef.set(dest.id, dest);
    destinationsByRef.set(dest.slug, dest);
  }
  const publishedStaticSlugs = publishedStaticPages
    .map((page) => page.slug)
    .filter((slug): slug is string => Boolean(slug));

  const sections: MarketingHomepagePlacement[] = [];
  for (const { section, templateId, config } of activeCandidates) {
    const defaultAppearance = getDefaultMarketingAppearance(templateId);
    const parsedAppearance = MarketingAppearanceSchema.safeParse(config.appearance ?? defaultAppearance);
    const safeAppearance = parsedAppearance.success ? parsedAppearance.data : defaultAppearance;

    const validFeatures = config.features.filter((feat) => feat.title.trim().length > 0);
    if (templateId === "MARKETING_FEATURES_BENEFITS" && validFeatures.length === 0) {
      continue;
    }

    let resolvedReviews: MarketingRenderedReview[] | undefined;
    if (templateId === "MARKETING_TESTIMONIALS") {
      resolvedReviews = config.selectedReviews.flatMap((selected) => {
        const live = reviewsById.get(selected.id);
        if (!live) return [];
        return [{
          id: live.id,
          rating: live.rating,
          comment: live.comment || selected.comment,
          authorName: formatTestimonialReviewerName(live.author?.name || selected.authorName),
          authorAvatar: live.author?.image && isSafeMediaUrl(live.author.image) ? live.author.image : null,
          listingTitle: live.listing?.title || selected.listingTitle || "",
          createdAt: live.createdAt ? live.createdAt.toISOString() : selected.createdAt || null,
        }];
      });
      if (resolvedReviews.length === 0) continue;
    }

    if (
      templateId === "MARKETING_APP_DOWNLOAD" &&
      !isValidHttpUrl(config.appleAppStoreUrl) &&
      !isValidHttpUrl(config.googlePlayStoreUrl)
    ) {
      continue;
    }

    const ctaRef = config.cta.targetReference.trim();
    const resolvedCtaHref =
      buildMarketingCtaHref(config.cta, {
        listing: config.cta.targetType === "PROPERTY" ? listingsById.get(ctaRef) ?? null : null,
        destination: config.cta.targetType === "DESTINATION" ? destinationsByRef.get(ctaRef) ?? null : null,
        publishedStaticSlugs,
      }) || null;

    sections.push({
      id: section.id || section.sectionKey,
      priority: section.displayOrder,
      templateId,
      title: section.title?.trim() || config.internalName?.trim() || "",
      subtitle: section.subtitle?.trim() || "",
      description: section.description?.trim() || "",
      resolvedCtaHref,
      resolvedReviews,
      marketingConfig: {
        ...config,
        image: {
          ...config.image,
          url: isSafeMediaUrl(config.image.url) ? config.image.url : "",
        },
        qrImage: {
          ...config.qrImage,
          url: isSafeMediaUrl(config.qrImage.url) ? config.qrImage.url : "",
        },
        features: validFeatures,
        appearance: safeAppearance,
      },
    });
  }

  return { sections, nextLifecycleBoundary };
}

export interface CmsSectionResults {
  sectionId: string;
  title: string;
  listingIds: string[];
  page: number;
  limit: number;
  totalCount: number;
  hasMore: boolean;
}

/**
 * Resolves a public CMS collection exclusively from its latest published
 * configuration. This is deliberately separate from query-string search: a
 * public URL carries only the stable section ID, so manual, hybrid, rule-based,
 * and template-specific collections cannot lose any of their constraints.
 */
export async function getPublishedCmsSectionResults(input: {
  sectionId: string;
  page?: number;
  limit?: number;
  /** The request-scoped country keeps dynamic country rows dynamic on View all. */
  visitorCountryCode?: string | null;
  requestHeaders?: Headers;
}): Promise<CmsSectionResults | null> {
  const configuration = await homepageSectionsService.getPublishedConfiguration();
  const section = configuration?.sections.find((candidate) =>
    (candidate.id === input.sectionId || candidate.sectionKey === input.sectionId) &&
      candidate.isVisible && Boolean(candidate.propertyQuery),
  );
  if (!section?.propertyQuery || !(section.templateId in SECTION_TEMPLATE_REGISTRY)) return null;

  const visitorCountryCode = input.visitorCountryCode ?? (
    await getVisitorCountryFromRequest(input.requestHeaders)
  ).countryCode;

  const page = Math.max(1, input.page || 1);
  const limit = Math.max(1, Math.min(100, input.limit || 20));
  const listings = await resolveCmsSectionListings(section.templateId, section.propertyQuery, {
    limit: Number.POSITIVE_INFINITY,
    visitorCountryCode,
  });
  const listingIds = listings.map((listing) => listing.id);
  const skip = (page - 1) * limit;

  return {
    sectionId: section.id || section.sectionKey,
    title: section.title || section.sectionKey,
    listingIds: listingIds.slice(skip, skip + limit),
    page,
    limit,
    totalCount: listingIds.length,
    hasMore: skip + limit < listingIds.length,
  };
}

export async function getDiscoveryCandidateListings(): Promise<DiscoveryListing[]> {
  const version = await getCounter(CACHE_KEYS.LISTINGS_PUBLIC_VER());
  const cacheKey = `homyz:discovery:candidates:v2:${version}`;
  const cachedCandidates = await getOrSetCache<DiscoveryListing[]>(
    cacheKey,
    async () => {
      const expiryThreshold = getExpiryThresholdDate();
      const listings = (await prisma.listing.findMany({
        where: DISCOVERY_ELIGIBILITY_WHERE,
        select: {
          ...DISCOVERY_LISTING_SELECT,
          bookings: {
            where: {
              OR: [
                { status: BookingStatus.CONFIRMED },
                { status: BookingStatus.PENDING, createdAt: { gt: expiryThreshold } },
              ],
            },
            select: DISCOVERY_LISTING_SELECT.bookings.select,
          },
        },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        take: CANDIDATE_LIMIT,
      })) as Omit<DiscoveryListing, "rating" | "reviewsCount">[];
      return enrichDiscoveryListings(listings);
    },
    { ttl: CACHE_TTL.HOMEPAGE_DISCOVERY },
  );

  // Qualification flags are intentionally persisted by their server-side
  // evaluators. Refresh volatile flags through a bounded cache tier so badge
  // updates propagate promptly without hammering the database on every page view.
  if (!cachedCandidates.length) return cachedCandidates;

  const qualificationByListingId = await loadVolatileQualifications(
    cachedCandidates.map((listing) => listing.id),
    version,
  );

  return cachedCandidates.map((listing) => {
    const current = qualificationByListingId.get(listing.id);
    if (!current) return listing;
    return {
      ...listing,
      isGuestFavorite: current.isGuestFavorite,
      host: listing.host
        ? { ...listing.host, isSuperhost: current.host?.isSuperhost ?? listing.host.isSuperhost }
        : listing.host,
    };
  });
}

async function loadTrendingLocations(): Promise<TrendingLocation[]> {
  const version = await getCounter(CACHE_KEYS.LISTINGS_PUBLIC_VER());
  const cacheKey = `homyz:discovery:trending_locations:v2:${version}`;
  return getOrSetCache(
    cacheKey,
    async () => {
      const searchAnalyticsKey = CACHE_KEYS.SEARCH_ANALYTICS();
      const recentSearches: Array<{
        destination?: string | null;
        city?: string | null;
        country?: string | null;
        placeName?: string | null;
      }> = ((await getOrSetCache(searchAnalyticsKey, async () => [], { ttl: CACHE_TTL.HOMEPAGE_DISCOVERY })) as Array<{
        destination?: string | null;
        city?: string | null;
        country?: string | null;
        placeName?: string | null;
      }> | null) ?? [];

      const cityCounts = new Map<string, { city: string; country: string; count: number }>();
      for (const item of recentSearches) {
        const city = (item.city || item.destination || item.placeName || "").trim();
        if (!city) continue;
        const country = item.country?.trim() || "";
        const entry = cityCounts.get(city.toLowerCase()) ?? { city, country, count: 0 };
        entry.count += 1;
        cityCounts.set(city.toLowerCase(), entry);
      }

      if (cityCounts.size === 0) {
        const fallbackCities = await prisma.listing.findMany({
          where: {
            ...PUBLIC_LISTING_VISIBILITY_WHERE,
            photos: { isEmpty: false },
          },
          select: { city: true, country: true, photos: true },
          distinct: ["city"],
          take: 6,
          orderBy: { city: "asc" },
        });

        return fallbackCities
          .filter((entry: { city: string | null; country: string | null; photos: string[] }) => Boolean(entry.city))
          .map((entry: { city: string | null; country: string | null; photos: string[] }) => ({
            id: `trend-${entry.city}`,
            name: entry.city as string,
            subtitle: entry.country || "Popular destination",
            imageUrl: entry.photos[0] ?? "/images/home/hero-banner.png",
            href: `/listings?city=${encodeURIComponent(entry.city as string)}&destination=${encodeURIComponent(entry.city as string)}`,
            count: 1,
          }));
      }

      const rankedCities = [...cityCounts.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      const cityDetails: Array<{ id: string; city: string | null; country: string | null; photos: string[]; title: string }> = await prisma.listing.findMany({
        where: {
          ...PUBLIC_LISTING_VISIBILITY_WHERE,
          photos: { isEmpty: false },
          OR: rankedCities.map((entry) => ({ city: { equals: entry.city, mode: "insensitive" } })),
        },
        select: { id: true, city: true, country: true, photos: true, title: true },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      });

      return rankedCities.map((entry) => {
        const item = cityDetails.find((listing: { city: string | null; country: string | null; photos: string[]; title: string }) => listing.city?.toLowerCase() === entry.city.toLowerCase());
        const city = entry.city;
        return {
          id: `trend-${city}`,
          name: city,
          subtitle: entry.country || item?.country || "Popular destination",
          imageUrl: item?.photos[0] ?? "/images/home/hero-banner.png",
          href: `/listings?city=${encodeURIComponent(city)}&destination=${encodeURIComponent(city)}`,
          count: entry.count,
        };
      });
    },
    { ttl: CACHE_TTL.HOMEPAGE_DISCOVERY },
  );
}

/**
 * Priority Hierarchy Reference for Discovery & Search-Aware Engine:
 * - priority: 20 -> Based on search ("Based on your {location} search" or "Homes near {landmark}")
 * - priority: 30 -> Available for selected dates (exact match)
 * - priority: 40 -> Available for similar dates
 * - priority: 50 -> Guest favourites in searched location
 * - priority: 60 -> Popular stays in searched location
 * - priority: 70 -> Child areas/neighborhoods (group.length >= 5)
 * - priority: 80 -> Nearby destinations (d >= 20 && d <= 250)
 * - priority: 100 -> Current location stays
 * - priority: 110 -> Current country trending
 * - priority: 120 -> Global trending discovery
 * - priority: 150 -> Recommended for you
 *
 * Builds the complete dynamic discovery rows.
 * Seamlessly handles DEFAULT mode and SEARCH-AWARE mode with exact priority ordering.
 */
async function assembleHomepageData(params: {
  searchContext?: SearchContext | null;
  requestContext?: HomepageRequestContext;
  userId?: string;
  visitorCountryCode?: string | null;
  visitorCity?: string | null;
  visitorLat?: number | null;
  visitorLng?: number | null;
}): Promise<HomepageData> {
  const { searchContext, requestContext, visitorCountryCode, visitorCity, visitorLat, visitorLng } = params;
  const isSearchAware = Boolean(
    searchContext &&
    (searchContext.query || searchContext.city || (searchContext.latitude != null && searchContext.longitude != null)),
  );

  // Detect user current location (distinct from searched location)
  const userLocation: UserLocationContext = {
    city: normalizeCityName(requestContext?.city),
    country: requestContext?.country || null,
    latitude: requestContext?.lat ?? null,
    longitude: requestContext?.lng ?? null,
  };

  const sections: HomepageSection[] = [];
  const seenListingIds = new Set<string>();
  const addSection = createSectionBuilder(seenListingIds, sections);
  let campaignPlacements: CampaignHomepagePlacement[] = [];
  let marketingSections: MarketingHomepagePlacement[] = [];

  // Candidate listings and published sources are independent. Resolve them
  // together so the initial listing read does not precede every CMS query.
  const [listingsResult, cmsResult, campaignResult, marketingResult] = await Promise.allSettled([
    getDiscoveryCandidateListings(),
    resolvePublishedCmsHomepageRows(visitorCountryCode),
    resolvePublishedCampaignHomepagePlacements(visitorCountryCode),
    resolvePublishedMarketingHomepageSections(),
  ]);
  if (listingsResult.status === "rejected") throw listingsResult.reason;
  const allListings = listingsResult.value;

  // Load published CMS configuration - render each row exactly once in displayOrder
  if (cmsResult.status === "fulfilled") {
    const cmsRows = cmsResult.value;
    // Sort by displayOrder, then by sectionKey for stable ordering
    const sortedRows = [...cmsRows].sort((a, b) => 
      (a.priority ?? 0) - (b.priority ?? 0) || a.id.localeCompare(b.id)
    );

    for (const row of sortedRows) {
      if (row.listings.length) {
        addSection({
          id: row.id,
          title: row.title,
          subtitle: row.subtitle || undefined,
          type: "FEATURED",
          source: "RECOMMENDATION",
          priority: row.priority ?? 0,
          candidates: row.listings.map((listing) => ({ listing })),
          seeAllHref: row.seeAllHref,
          minItems: 1,
          totalCount: row.listings.length,
          listingIds: row.listingIds,
        });
      }
    }
  } else {
    console.warn("[homepage] Unable to resolve CMS property rows:", cmsResult.reason);
  }

  let earliestBoundary: Date | null = null;
  if (campaignResult.status === "fulfilled") {
    const campaignResolution = campaignResult.value;
    campaignPlacements = campaignResolution.placements;
    earliestBoundary = campaignResolution.nextLifecycleBoundary;
  } else {
    console.warn("[homepage] Unable to resolve campaign placements:", campaignResult.reason);
  }

  if (marketingResult.status === "fulfilled") {
    const marketingResolution = marketingResult.value;
    marketingSections = marketingResolution.sections;
    if (
      marketingResolution.nextLifecycleBoundary &&
      (!earliestBoundary || marketingResolution.nextLifecycleBoundary < earliestBoundary)
    ) {
      earliestBoundary = marketingResolution.nextLifecycleBoundary;
    }
  } else {
    console.warn("[homepage] Unable to resolve marketing sections:", marketingResult.reason);
  }
  const nextCampaignLifecycleAt = earliestBoundary?.toISOString();

  // Add country-aware destination sections (NEARBY_DESTINATIONS, MOST_BOOKED_CITIES, TOURIST_DESTINATIONS)
  // These are not property rows but destination carousels - add them separately
  if (!isSearchAware && visitorCountryCode) {
    const config = await homepageSectionsService.getPublishedConfiguration();
    if (config) {
      const destinationSections = config.sections.filter(
        (s) => s.isVisible && s.propertyQuery && ["NEARBY_DESTINATIONS", "MOST_BOOKED_CITIES", "TOURIST_DESTINATIONS"].includes(s.templateId)
      );

      for (const section of destinationSections.sort((a, b) => a.displayOrder - b.displayOrder)) {
        const query = section.propertyQuery!;
        let destinationItems: Array<{ id: string; name: string; imageUrl: string; href: string; count?: number; distanceKm?: number; bookingCount?: number; isVerified?: boolean }> = [];

        if (section.templateId === "NEARBY_DESTINATIONS") {
          const maxDistanceKm = (query as any).maxDistanceKm ?? 300;
          const minListingCount = (query as any).minListingCount ?? 1;
          const maxDestinations = (query as any).maxDestinations ?? 8;
          const nearby = await getNearbyDestinationsForCountry(
            visitorCountryCode,
            visitorCity ?? null,
            visitorLat ?? null,
            visitorLng ?? null,
            maxDistanceKm,
            minListingCount,
            maxDestinations,
          );
          destinationItems = nearby.map((d) => ({
            id: d.id,
            name: d.name,
            imageUrl: d.imageUrl,
            href: d.href,
            count: d.listingCount,
            distanceKm: d.distanceKm,
          }));
        } else if (section.templateId === "MOST_BOOKED_CITIES") {
          const minBookingCount = (query as any).minBookingCount ?? 5;
          const bookingWindowDays = (query as any).bookingWindowDays ?? 90;
          const maxDestinations = (query as any).maxDestinations ?? 8;
          const mostBooked = await getMostBookedCitiesForCountry(
            visitorCountryCode,
            minBookingCount,
            bookingWindowDays,
            maxDestinations,
          );
          destinationItems = mostBooked.map((d) => ({
            id: d.id,
            name: d.name,
            imageUrl: d.imageUrl,
            href: d.href,
            bookingCount: d.bookingCount,
          }));
        } else if (section.templateId === "TOURIST_DESTINATIONS") {
          const minListingCount = (query as any).minListingCount ?? 1;
          const maxDestinations = (query as any).maxDestinations ?? 8;
          const onlyVerified = (query as any).onlyVerified ?? true;
          const tourist = await getTouristDestinationsForCountry(
            visitorCountryCode,
            minListingCount,
            maxDestinations,
            onlyVerified,
          );
          destinationItems = tourist.map((d) => ({
            id: d.id,
            name: d.name,
            imageUrl: d.imageUrl,
            href: d.href,
            count: d.listingCount,
            isVerified: d.isVerified,
          }));
        }

        if (destinationItems.length >= 3) {
          sections.push({
            id: `cms-homepage-section-${section.id || section.sectionKey}`,
            title: section.title || section.sectionKey,
            subtitle: section.subtitle || section.description || "",
            type: "DESTINATION",
            source: "RECOMMENDATION",
            priority: section.displayOrder,
            properties: [],
            items: [],
            seeAllHref: `/listings?country=${encodeURIComponent(visitorCountryCode)}&countryCode=${visitorCountryCode}`,
            previewImages: destinationItems.slice(0, 3).map((d) => d.imageUrl),
            totalCount: destinationItems.length,
            hasMore: destinationItems.length > 8,
            page: 1,
            listingIds: [],
          } as any);
        }
      }
    }
  }

  if (isSearchAware && searchContext) {
    // =========================================================================
    // SEARCH-AWARE HOMEPAGE ENGINE
    // =========================================================================
    const searchedCity = searchContext.city?.trim() || "";
    const searchedCountry = searchContext.country?.trim() || "";
    const searchedLat = searchContext.latitude;
    const searchedLng = searchContext.longitude;
    const isLandmark = searchContext.placeType === "landmark";
    const displayName = searchContext.displayName || searchedCity || searchContext.query;
    const searchNeighborhood = (searchContext.neighborhood || searchContext.district || "").trim().toLowerCase();

    const parsedIn = searchContext.checkIn ? new Date(searchContext.checkIn) : null;
    const parsedOut = searchContext.checkOut ? new Date(searchContext.checkOut) : null;
    const hasDates = Boolean(parsedIn && parsedOut && !isNaN(parsedIn.getTime()) && !isNaN(parsedOut.getTime()) && parsedOut > parsedIn);
    const guestCount = searchContext.guests || 1;

    // Strict maximum proximity radius:
    // Landmark or neighborhood: max 20km
    // City or general: max 35km (or searchContext.radiusKm if provided and realistic)
    const maxRadiusKm =
      searchContext.radiusKm && searchContext.radiusKm > 0 && searchContext.radiusKm <= 50
        ? searchContext.radiusKm
        : isLandmark || searchNeighborhood
        ? 20
        : 35;

    // Filter destination candidates strictly matching the searched location
    const destinationCandidates: Array<{ listing: DiscoveryListing; distanceKm?: number }> = [];

    for (const l of allListings) {
      // Discard listings from a different country if country is known
      if (searchedCountry && l.country && l.country.toLowerCase() !== searchedCountry.toLowerCase()) {
        continue;
      }

      let isMatch = false;
      let dist: number | undefined = undefined;

      // 1. Geographic distance check (must be within maxRadiusKm)
      if (searchedLat != null && searchedLng != null && l.latitude != null && l.longitude != null) {
        dist = calculateDistance(searchedLat, searchedLng, l.latitude, l.longitude);
        if (dist <= maxRadiusKm) {
          isMatch = true;
        }
      }

      // 2. City match
      if (!isMatch && searchedCity && l.city) {
        const normCity = l.city.trim().toLowerCase();
        const normSearchCity = searchedCity.trim().toLowerCase();
        if (
          normCity === normSearchCity ||
          (normCity.length >= 4 && normSearchCity.includes(normCity)) ||
          (normSearchCity.length >= 4 && normCity.includes(normSearchCity))
        ) {
          if (dist == null || dist <= 80) {
            isMatch = true;
            dist = dist ?? 10;
          }
        }
      }

      // 3. District / Neighborhood match
      if (!isMatch && searchNeighborhood && l.district) {
        const normDist = l.district.trim().toLowerCase();
        if (
          normDist === searchNeighborhood ||
          (normDist.length >= 4 && searchNeighborhood.includes(normDist)) ||
          (searchNeighborhood.length >= 4 && normDist.includes(searchNeighborhood))
        ) {
          if (dist == null || dist <= 50) {
            isMatch = true;
            dist = dist ?? 10;
          }
        }
      }

      // 4. Query text match if city was not explicitly extracted
      if (!isMatch && !searchedCity && searchContext.query) {
        const q = searchContext.query.trim().toLowerCase();
        const normCity = (l.city || "").toLowerCase();
        const normDist = (l.district || "").toLowerCase();
        const matchesQuery =
          (normCity && (normCity === q || (normCity.length >= 4 && (normCity.includes(q) || q.includes(normCity))))) ||
          (normDist && (normDist === q || (normDist.length >= 4 && (normDist.includes(q) || q.includes(normDist)))));
        if (matchesQuery && (dist == null || dist <= 80)) {
          isMatch = true;
          dist = dist ?? 15;
        }
      }

      if (isMatch) {
        destinationCandidates.push({ listing: l, distanceKm: dist });
      }
    }

    destinationCandidates.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    const searchHrefBase = `/listings?destination=${encodeURIComponent(displayName)}${searchedCity ? `&city=${encodeURIComponent(searchedCity)}` : ""}${hasDates ? `&checkIn=${dateKey(parsedIn!)}&checkOut=${dateKey(parsedOut!)}` : ""}&guests=${guestCount}`;

    // 1. Priority 20: Based on your {location} search (or "Homes near {landmark}")
    const basedOnSearchTitle = isLandmark ? `Homes near ${displayName}` : `Based on your ${displayName} search`;
    addSection({
      id: `based-on-search-${displayName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      title: basedOnSearchTitle,
      type: "LOCATION",
      source: "SEARCH",
      priority: 20,
      candidates: destinationCandidates.map((c) => ({
        listing: c.listing,
        extra: { distanceKm: c.distanceKm },
      })),
      seeAllHref: searchHrefBase,
    });

    // 2. Section 2 & 3 for the searched destination (capped strictly to 2–3 sections total for this location)
    let locationSectionCount = 1; // Section 1 (Based on your search) is already added

    // If user searched with checkIn and checkOut dates, prioritize date availability as Section 2
    if (hasDates) {
      const exactAvailable = destinationCandidates.filter((c) =>
        isListingAvailable(c.listing, parsedIn!, parsedOut!, guestCount),
      );
      if (exactAvailable.length >= MIN_PROPERTY_CAROUSEL) {
        addSection({
          id: "available-selected-dates",
          title: `Available for your dates in ${displayName}`,
          type: "LOCATION",
          source: "DATE",
          priority: 30,
          candidates: exactAvailable.map((c) => ({ listing: c.listing })),
          seeAllHref: `${searchHrefBase}&sortBy=recommended`,
        });
        locationSectionCount++;
      }
    }

    // Guest favourites in {location}
    const guestFavourites = destinationCandidates.filter((c) =>
      qualificationService.isGuestFavorite(c.listing),
    );
    if (locationSectionCount < 3 && guestFavourites.length >= MIN_PROPERTY_CAROUSEL) {
      addSection({
        id: "guest-favourites-search",
        title: `Guest favourites in ${displayName}`,
        type: "PROPERTY",
        source: "SEARCH",
        priority: 50,
        candidates: guestFavourites.map((c) => ({ listing: c.listing })),
        seeAllHref: `${searchHrefBase}&featured=true`,
      });
      locationSectionCount++;
    }

    // Popular stays in {location} (to reach 2–3 sections for this destination)
    if (locationSectionCount < 3 && destinationCandidates.length >= MIN_PROPERTY_CAROUSEL) {
      addSection({
        id: "popular-stays-search",
        title: `Popular stays in ${displayName}`,
        type: "LOCATION",
        source: "SEARCH",
        priority: 60,
        candidates: destinationCandidates.map((c) => ({ listing: c.listing })),
        seeAllHref: `${searchHrefBase}&sortBy=top_rated`,
      });
      locationSectionCount++;
    }

    // Search-aware discovery rows (Based on search, Available for dates, Guest favourites, Popular stays)
    // These are location-specific and not managed by CMS - they remain as before
    // No additional CMS-managed discovery rows are added here since they're now rendered from CMS config above

} else {
    // =========================================================================
    // DEFAULT HOMEPAGE ENGINE (User has not searched anything yet)
    // =========================================================================
    // CMS-managed discovery rows are now rendered from published config above.
    // Location-aware rows (Popular homes in city, Popular near you, Trending in country)
    // are intentionally NOT added here - they should be created as CMS sections if needed.
    // This ensures only Admin-approved sections appear on the homepage.

    // No hardcoded discovery rows - all property rows come from published CMS configuration
  }

  // Sort all sections strictly by priority
  sections.sort((a, b) => a.priority - b.priority);

  // Keep the established visual section and resolve it from live eligible
  // inventory. Publishing a CMS revision customizes this default resolver.
  const featuredDestinations = await resolveFeaturedDestinations();
  const { trendingLocations, featuredDestinations: featuredDestinationMetadata } =
    toFeaturedDestinationHomepageData(featuredDestinations);
  const fallbackCity = searchContext?.city || userLocation.city || allListings.find((l) => l.city)?.city || null;

  return {
    mode: isSearchAware ? "SEARCH" : "DEFAULT",
    searchContext: searchContext || null,
    currentLocation: userLocation,
    location: { city: fallbackCity },
    sections,
    campaignPlacements,
    marketingSections,
    trendingLocations,
    featuredDestinations: featuredDestinationMetadata,
    nextCampaignLifecycleAt,
  } as CachedHomepageData;
}

function resolveHomepageCacheTtl(data: CachedHomepageData): number {
  if (!data.nextCampaignLifecycleAt) return CACHE_TTL.HOMEPAGE_DISCOVERY;
  const millisecondsUntilBoundary = new Date(data.nextCampaignLifecycleAt).getTime() - Date.now();
  // Expire before the transition whenever whole-second cache TTLs allow it.
  // A one-second minimum covers sub-second race windows without retaining the
  // normal two-minute discovery response beyond a campaign lifecycle change.
  return Math.max(1, Math.min(CACHE_TTL.HOMEPAGE_DISCOVERY, Math.floor(millisecondsUntilBoundary / 1000)));
}

async function getHomepageData(input: {
  city?: string;
  userId?: string;
  searchContext?: SearchContext | null;
  requestContext?: HomepageRequestContext;
  requestHeaders?: Headers;
  deferOffscreenProperties?: boolean;
  initialLoadedSectionsCount?: number;
} = {}): Promise<HomepageData> {
  const [version, featuredDestinationsVersion, homepageCmsVersion] = await Promise.all([
    getCounter(CACHE_KEYS.LISTINGS_PUBLIC_VER()),
    getCounter(CACHE_KEYS.FEATURED_DESTINATIONS_VER()),
    getCounter(CACHE_KEYS.HOMEPAGE_CMS_VER()),
  ]);
  const cacheKeyCity = input.searchContext?.city?.toLowerCase() || input.city?.trim().toLowerCase() || "all";
  const cacheMode = input.searchContext ? "search" : "default";
  const cacheQuery = input.searchContext?.query?.toLowerCase().replace(/[^a-z0-9]/g, "_") || "";
  // Location-aware rows are public but must not reuse a city-specific result
  // for another visitor. Only coarse city-level context participates here;
  // an IP address itself never becomes part of a cache key.
  const cacheLocationCity = normalizeCityName(
    input.requestContext?.city || input.requestContext?.destination || input.requestContext?.placeName || input.requestContext?.ipCity,
  )?.toLocaleLowerCase().replace(/[^a-z0-9]/g, "_") || "none";

  // Resolve visitor country for country-aware sections (before cache key)
  const visitorLocation = await getVisitorCountryFromRequest(
    input.requestHeaders,
    input.requestContext?.country,
    input.requestContext?.lat != null && input.requestContext?.lng != null
      ? { lat: input.requestContext.lat, lng: input.requestContext.lng }
      : null,
  );

  // Partition cache by resolved visitor country for country-aware sections
  const cacheCountryCode = visitorLocation.countryCode?.toLocaleLowerCase() || "none";
  const cacheKey = `${CACHE_KEYS.HOMEPAGE_DISCOVERY(version, cacheKeyCity)}:${cacheMode}:${cacheQuery}:location:${cacheLocationCity}:country:${cacheCountryCode}:destinations:${featuredDestinationsVersion}:cms:${homepageCmsVersion}:elig2`;

  // Cache public discovery response
  const cachedHomepageData = await getOrSetCache<CachedHomepageData>(
    cacheKey,
    () => assembleHomepageData({
      searchContext: input.searchContext,
      requestContext: input.requestContext,
      userId: input.userId,
      visitorCountryCode: visitorLocation.countryCode,
      visitorCity: visitorLocation.city,
      visitorLat: visitorLocation.latitude,
      visitorLng: visitorLocation.longitude,
    }),
    { ttl: CACHE_TTL.HOMEPAGE_DISCOVERY, resolveTtl: resolveHomepageCacheTtl },
  );
  const { nextCampaignLifecycleAt: _nextCampaignLifecycleAt, ...publicData } = cachedHomepageData;
  // The metadata controls cache expiry only and must never become homepage UI data.
  void _nextCampaignLifecycleAt;

  // Property discovery is cached, but the destination section has an
  // independent CMS lifecycle. Resolve it after the cached read so a publish
  // is visible even if a process still holds a pre-publish homepage payload.
  const liveFeaturedDestinations = await resolveFeaturedDestinations();
  let currentPublicData: HomepageData = {
    ...publicData,
    ...toFeaturedDestinationHomepageData(liveFeaturedDestinations),
  };

  // Personalization is deliberately applied after the shared public cache.
  // This prevents private search/booking affinity from being stored in or
  // accidentally served through a public homepage payload.
  currentPublicData = await applyPersonalizedRecommendations(currentPublicData, input.userId);

  // Rehydrate the volatile qualification flags after personalization so all
  // card DTOs reflect current Guest Favorite and Superhost eligibility.
  const listingIds = [...new Set(currentPublicData.sections.flatMap((section) =>
    section.properties.map((property) => property.id),
  ))];
  const qualificationByListingId = await loadVolatileQualifications(listingIds, version);
  const withCurrentQualifications = (property: HomepageProperty): HomepageProperty => {
    const qualification = qualificationByListingId.get(property.id);
    if (!qualification) return property;
    const isGuestFavorite = qualification.isGuestFavorite;
    const isSuperhost = qualification.host?.isSuperhost === true;
    return {
      ...property,
      isGuestFavorite,
      isSuperhost,
      badge: getPrimaryListingBadge({ isGuestFavorite, isSuperhost }) ??
        (property.badge === "featured" ? "featured" : null),
    };
  };
  currentPublicData = {
    ...currentPublicData,
    sections: currentPublicData.sections.map((section) => {
      const properties = section.properties.map(withCurrentQualifications);
      return { ...section, properties, items: section.items?.map(withCurrentQualifications) };
    }),
  };

  let resolvedData = currentPublicData;

  if (input.userId) {
    try {
      const favoriteIds = await favoriteService.getFavoriteListingIds(input.userId, listingIds);

      resolvedData = {
        ...currentPublicData,
        sections: currentPublicData.sections.map((section) => ({
          ...section,
          properties: section.properties.map((property) => ({
            ...property,
            favoriteStatus: favoriteIds.has(property.id),
            isFavorite: favoriteIds.has(property.id),
          })),
          items: section.properties.map((property) => ({
            ...property,
            favoriteStatus: favoriteIds.has(property.id),
            isFavorite: favoriteIds.has(property.id),
          })),
        })),
      };
    } catch {
      resolvedData = currentPublicData;
    }
  }

  if (input.deferOffscreenProperties) {
    const initialCount = input.initialLoadedSectionsCount ?? 2;
    const deferredSections = resolvedData.sections.map((section, idx) => {
      if (idx < initialCount) {
        return {
          ...section,
          hasMore: section.totalCount > section.properties.length,
          page: 1,
        };
      }
      return {
        ...section,
        properties: [],
        items: [],
        hasMore: section.totalCount > 0,
        page: 1,
      };
    });

    return {
      ...resolvedData,
      sections: deferredSections,
    };
  }

  return resolvedData;
}

export interface GetSectionPropertiesOptions {
  sectionId: string;
  page?: number;
  limit?: number;
  city?: string;
  destination?: string;
  searchContext?: SearchContext | null;
  requestContext?: HomepageRequestContext;
  requestHeaders?: Headers;
  userId?: string;
}

export interface SectionPropertiesResult {
  sectionId: string;
  title: string;
  properties: HomepageProperty[];
  page: number;
  limit: number;
  totalCount: number;
  hasMore: boolean;
}

async function getSectionProperties(
  input: GetSectionPropertiesOptions,
): Promise<SectionPropertiesResult> {
  const page = Math.max(1, input.page || 1);
  const limit = Math.max(1, Math.min(24, input.limit || 8));
  const skip = (page - 1) * limit;

  // Retrieve complete cached homepage dataset
  const fullData = await getHomepageData({
    city: input.city || input.destination,
    userId: input.userId,
    searchContext: input.searchContext,
    requestContext: input.requestContext,
    requestHeaders: input.requestHeaders,
    deferOffscreenProperties: false,
  });

  const section = fullData.sections.find((s) => s.id === input.sectionId);
  if (section) {
    // Rows only ship their first SECTION_LIMIT cards in the homepage payload.
    // Re-resolve the row's ordered candidate IDs from the eligibility query so
    // later pages are real pages, not slices of that initial 12-card preview.
    const candidates = section.listingIds?.length
      ? await getEligibleDiscoveryListingsByIds(section.listingIds)
      : [];
    let allItems = candidates.length
      ? candidates.map((listing) => toProperty(listing))
      : section.properties || [];

    if (input.userId && allItems.length) {
      try {
        const favoriteIds = await favoriteService.getFavoriteListingIds(
          input.userId,
          allItems.map((property) => property.id),
        );
        allItems = allItems.map((property) => ({
          ...property,
          favoriteStatus: favoriteIds.has(property.id),
          isFavorite: favoriteIds.has(property.id),
        }));
      } catch {
        // Favourites are supplementary to public discovery and must not make a
        // valid page unavailable if a user-scoped read fails.
      }
    }

    const totalCount = allItems.length;
    const pagedItems = allItems.slice(skip, skip + limit);
    const hasMore = skip + pagedItems.length < totalCount;

    return {
      sectionId: section.id,
      title: section.title,
      properties: pagedItems,
      page,
      limit,
      totalCount,
      hasMore,
    };
  }

  return {
    sectionId: input.sectionId,
    title: input.sectionId,
    properties: [],
    page,
    limit,
    totalCount: 0,
    hasMore: false,
  };
}

export interface RecentSearchCandidate {
  city?: string | null;
  displayName?: string | null;
  query?: string | null;
  country?: string | null;
  placeType?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  district?: string | null;
  neighborhood?: string | null;
  state?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  guests?: number | null;
}

async function getRecentSearchSections(params: {
  searches: Array<RecentSearchCandidate>;
  userId?: string;
  currentLocationQuery?: string | null;
  /** The user's highest-scoring, private search affinity for this request. */
  primaryLocationQuery?: string | null;
  limit?: number;
}): Promise<HomepageSection[]> {
  const { searches = [], userId, currentLocationQuery, primaryLocationQuery, limit = 4 } = params;
  if (!searches.length) return [];

  const normCurrent = currentLocationQuery?.trim().toLowerCase() || "";
  const normPrimary = primaryLocationQuery?.trim().toLowerCase() || "";
  const seenLocations = new Set<string>();
  if (normCurrent) {
    seenLocations.add(normCurrent);
  }

  // Filter valid, unique past searches
  const uniqueSearches: RecentSearchCandidate[] = [];
  for (const s of searches) {
    const locName = (s.city || s.displayName || s.query || "").trim();
    if (!locName || locName === "Stays" || locName === "All") continue;
    const norm = locName.toLowerCase();
    if (seenLocations.has(norm)) continue;
    seenLocations.add(norm);
    uniqueSearches.push(s);
    if (uniqueSearches.length >= limit) break;
  }

  if (!uniqueSearches.length) return [];

  // Fetch candidate active listings (reusing cached discovery listings)
  const allListings = await getDiscoveryCandidateListings();

  // For user favorites if logged in
  let favoriteIds = new Set<string>();
  if (userId) {
    try {
      const allIds = allListings.map((l) => l.id);
      favoriteIds = await favoriteService.getFavoriteListingIds(userId, allIds);
    } catch {}
  }

  const sections: HomepageSection[] = [];

  for (const s of uniqueSearches) {
    const locName = (s.city || s.displayName || s.query || "").trim();
    const isLandmark = s.placeType === "landmark";
    const searchedLat = typeof s.latitude === "number" ? s.latitude : null;
    const searchedLng = typeof s.longitude === "number" ? s.longitude : null;
    const searchedCountry = s.country?.trim().toLowerCase() || "";
    const normCity = (s.city || "").trim().toLowerCase();
    const normQuery = (s.query || s.displayName || "").trim().toLowerCase();

    // Match listings strictly to this searched location across multi-level entities:
    // landmark / coordinates, city, area/district, neighborhood, state, country
    const matched = allListings.filter((l) => {
      // 1. Proximity match for landmarks or coordinates
      if (searchedLat != null && searchedLng != null && l.latitude != null && l.longitude != null) {
        const dist = calculateDistance(searchedLat, searchedLng, l.latitude, l.longitude);
        if (dist <= 35) return true;
      }

      // 2. Country-level filter
      if (searchedCountry && l.country) {
        const lcCountry = l.country.trim().toLowerCase();
        if (searchedCountry === lcCountry) {
          if (normQuery === searchedCountry || normCity === searchedCountry || s.placeType === "country") {
            return true;
          }
        } else if (normQuery !== searchedCountry && normCity !== searchedCountry) {
          // If searching a specific city in a known country, prevent cross-country false positives
          return false;
        }
      }

      // 3. Multi-level text matching: city, district, neighborhood, state, address, locationSearch
      const searchTokens = [
        normCity,
        normQuery,
        s.district?.trim().toLowerCase(),
        s.neighborhood?.trim().toLowerCase(),
        s.state?.trim().toLowerCase(),
      ].filter(Boolean) as string[];

      for (const token of searchTokens) {
        if (!token || token.length < 2) continue;
        if (l.city) {
          const lc = l.city.trim().toLowerCase();
          if (lc === token || lc.includes(token) || token.includes(lc)) return true;
        }
        if (l.district) {
          const ld = l.district.trim().toLowerCase();
          if (ld === token || ld.includes(token) || token.includes(ld)) return true;
        }
        if (l.title) {
          const lt = l.title.trim().toLowerCase();
          if (lt.includes(token)) return true;
        }
        if (l.country) {
          const lco = l.country.trim().toLowerCase();
          if (lco === token) return true;
        }
      }

      return false;
    });

    if (matched.length === 0) continue; // Do not render empty carousel rows

    const isPrimaryInterest = Boolean(normPrimary && normPrimary === locName.toLowerCase());
    const title = isPrimaryInterest
      ? `Based on your ${locName} search`
      : isLandmark
        ? `Stays near ${s.displayName || locName}`
        : `Stays in ${locName}`;
    const sp = new URLSearchParams();
    const destParam = s.displayName || s.query;
    if (destParam) sp.set("destination", destParam);
    if (s.city) sp.set("city", s.city);
    if (s.placeType) sp.set("locationType", s.placeType);
    if (searchedLat != null) sp.set("lat", String(searchedLat));
    if (searchedLng != null) sp.set("lng", String(searchedLng));
    if (s.checkIn) sp.set("checkIn", s.checkIn);
    if (s.checkOut) sp.set("checkOut", s.checkOut);
    if (s.guests && s.guests > 1) sp.set("guests", String(s.guests));

    const properties = matched.slice(0, 10).map((l) => {
      const prop = toProperty(l);
      if (favoriteIds.has(l.id)) {
        prop.favoriteStatus = true;
        prop.isFavorite = true;
      }
      return prop;
    });

    sections.push({
      id: `recent-search-${locName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      title,
      subtitle: s.checkIn && s.checkOut ? `Available stays for your dates` : undefined,
      type: "PROPERTY",
      source: "RECOMMENDATION",
      priority: isPrimaryInterest ? 15 : 105,
      properties,
      items: properties,
      seeAllHref: `/listings?${sp.toString()}`,
      previewImages: matched.slice(0, 3).flatMap((l) => l.photos || []).filter(Boolean),
      totalCount: matched.length,
    });

    // The primary destination can surface a small number of geographically
    // adjacent city rows. These are calculated from real listing coordinates,
    // not a hardcoded city map, and only appear when each city has inventory.
    if (isPrimaryInterest && sections.length < limit) {
      const nearbyCities = findNearbyCityGroups({
        listings: allListings,
        anchorCity: s.city || locName,
        anchorCountry: s.country,
        latitude: searchedLat,
        longitude: searchedLng,
        limit: Math.min(2, limit - sections.length),
      });

      for (const nearby of nearbyCities) {
        const nearbyParams = new URLSearchParams({
          destination: nearby.city,
          city: nearby.city,
        });
        const properties = nearby.listings.slice(0, 10).map((listing) => {
          const property = toProperty(listing, { distanceKm: nearby.distanceKm });
          if (favoriteIds.has(listing.id)) {
            property.favoriteStatus = true;
            property.isFavorite = true;
          }
          return property;
        });
        sections.push({
          id: `nearby-city-${nearby.city.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
          title: `Discover homes in ${nearby.city}`,
          subtitle: `${Math.round(nearby.distanceKm)} km from ${locName}`,
          type: "LOCATION",
          source: "NEARBY",
          priority: 80 + sections.length,
          properties,
          items: properties,
          seeAllHref: `/listings?${nearbyParams.toString()}`,
          previewImages: nearby.listings.slice(0, 3).flatMap((listing) => listing.photos || []).filter(Boolean),
          totalCount: nearby.listings.length,
        });
      }
    }

    if (sections.length >= limit) break;
  }

  return sections;
}

export const homepageService = {
  getHomepageData,
  getRecentSearchSections,
  resolvePopularHomesCity,
  getSectionProperties,
  getPublishedCmsSectionResults,
};

export { enrichDiscoveryListings, getEligibleDiscoveryListingsByIds, sortCmsListings };
