import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { ListingStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { getExpiryThresholdDate } from "@/lib/booking/booking-expiry";
import { resolveCmsSectionListings, sortCmsListings, type ListingSelectionPayload, enrichDiscoveryListings, getEligibleDiscoveryListingsByIds } from "@/services/homepage.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { expandPropertyTypeFilterTerms } from "@/lib/constants/property-classification";

export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const body = await req.json();
  const templateId = body.templateId as string;
  const payload: ListingSelectionPayload = {
    city: body.city,
    country: body.country,
    category: body.category,
    featuredOnly: body.featuredOnly ?? false,
    limit: Math.min(body.limit ?? 12, 20),
    sortBy: body.sortBy ?? "POPULARITY",
    manualListingIds: body.manualListingIds ?? [],
    selectionMethod: body.selectionMethod ?? "AUTOMATIC",
    // Advanced filters
    amenities: body.amenities,
    bedrooms: body.bedrooms,
    bathrooms: body.bathrooms,
    guests: body.guests,
    minPrice: body.minPrice,
    maxPrice: body.maxPrice,
    minRating: body.minRating,
    minReviewsCount: body.minReviewsCount,
    instantBook: body.instantBook,
    isGuestFavorite: body.isGuestFavorite,
    rules: body.rules,
  };

  const visitorLocation = await getVisitorCountryFromRequest(req.headers);
  const listings = await resolveCmsSectionListings(templateId || "LISTING_CARD_CAROUSEL", payload, {
    visitorCountryCode: visitorLocation.countryCode,
  });

  const enriched = await enrichDiscoveryListings(listings);

  return ok(
    enriched.map((listing) => ({
      id: listing.id,
      title: listing.title,
      city: listing.city,
      district: listing.district,
      country: listing.country,
      price: listing.price,
      weekdayBasePrice: listing.weekdayBasePrice,
      currency: listing.country ? getCurrencyForCountry(listing.country) : "USD",
      photos: listing.photos,
      isFeatured: listing.isFeatured,
      isGuestFavorite: listing.isGuestFavorite,
      host: listing.host
        ? {
            name: listing.host.name,
            isSuperhost: listing.host.isSuperhost,
          }
        : null,
      rating: listing.rating,
      reviewsCount: listing.reviewsCount,
      propertyType: listing.propertyType,
    }))
  );
});

async function getAutomaticCmsEligibleListings(
  payload: ListingSelectionPayload,
  take: number,
) {
  const category = payload.category?.trim();
  const where: any = {
    published: true,
    status: ListingStatus.ACTIVE,
    isPaused: false,
    deletedAt: null,
    photos: { isEmpty: false },
    ...(payload.city ? { city: { equals: payload.city, mode: "insensitive" } } : {}),
    ...(payload.country ? { country: { equals: payload.country, mode: "insensitive" } } : {}),
    ...(payload.featuredOnly ? { isFeatured: true } : {}),
    ...(category
      ? (() => {
          const { categoryCodes, propertyTypeValues } = expandPropertyTypeFilterTerms(category);
          return {
            OR: [
              ...(propertyTypeValues.length
                ? [{ propertyType: { in: propertyTypeValues, mode: "insensitive" } }]
                : [{ propertyType: { equals: category, mode: "insensitive" } }]),
              ...(categoryCodes.length
                ? [{ placeCategory: { in: categoryCodes, mode: "insensitive" } }]
                : [{ placeCategory: { equals: category, mode: "insensitive" } }]),
            ],
          };
        })()
      : {}),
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
  };

  // Apply rule builder filters if present
  if (payload.rules) {
    const ruleWhere = buildRuleWhereClause(payload.rules);
    Object.assign(where, ruleWhere);
  }

  // Fetch more listings to account for post-filtering by rating/reviewsCount
  const fetchTake = Math.min(100, take * 3);

  const listings = await prisma.listing.findMany({
    where,
    select: {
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
        where: {
          OR: [
            { status: "CONFIRMED" },
            { status: "PENDING", createdAt: { gt: getExpiryThresholdDate() } },
          ],
        },
        select: { startDate: true, endDate: true, status: true, createdAt: true },
      },
    },
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: fetchTake,
  });

  // Enrich with rating and reviewsCount from review summaries
  const enriched = await enrichDiscoveryListings(listings as any);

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

function getCurrencyForCountry(country?: string | null): string {
  if (!country) return "USD";
  const map: Record<string, string> = {
    "United States": "USD",
    "Saudi Arabia": "SAR",
    "United Arab Emirates": "AED",
    "United Kingdom": "GBP",
    "Germany": "EUR",
    "France": "EUR",
    "Italy": "EUR",
    "Spain": "EUR",
    "Japan": "JPY",
    "Australia": "AUD",
    "Canada": "CAD",
    "Singapore": "SGD",
    "Hong Kong": "HKD",
    "Switzerland": "CHF",
  };
  return map[country] || "USD";
}

async function getTypeSpecificListings(
  templateId: string,
  payload: ListingSelectionPayload
) {
  switch (templateId) {
    case "FEATURED_PROPERTIES":
      return getFeaturedPropertiesListings(payload);
    case "LUXURY_PREMIUM_STAYS":
      return getLuxuryPremiumListings(payload);
    case "BUDGET_FRIENDLY_PROPERTIES":
      return getBudgetFriendlyListings(payload);
    case "NEWLY_PUBLISHED_STAYS":
      return getNewlyPublishedListings(payload);
    case "CATEGORY_BASED_STAYS":
      return getCategoryBasedListings(payload);
    case "AMENITY_BASED_STAYS":
      return getAmenityBasedListings(payload);
    case "DESTINATION_SPECIFIC_PROPERTIES":
      return getDestinationSpecificListings(payload);
    case "SEASONAL_PROMOTIONAL_COLLECTIONS":
      return getSeasonalPromotionalListings(payload);
    case "TRENDING_PROPERTIES":
      return getTrendingListings(payload);
    case "TOP_RATED_STAYS":
      return getTopRatedListings(payload);
    case "NEARBY_PROPERTIES":
      return getNearbyListings(payload);
    case "LISTING_CARD_CAROUSEL":
    default:
      // Generic resolver for custom collections
      if (payload.selectionMethod === "MANUAL" || payload.selectionMethod === "HYBRID") {
        const manual = payload.manualListingIds?.length
          ? await getEligibleDiscoveryListingsByIds(payload.manualListingIds)
          : [];
        if (payload.selectionMethod === "MANUAL") {
          return manual.slice(0, payload.limit);
        } else {
          const automatic = await getAutomaticCmsEligibleListings(payload, Math.min(50, payload.limit + manual.length));
          const selectedIds = new Set(manual.map((l) => l.id));
          return [...manual, ...automatic.filter((l) => !selectedIds.has(l.id))].slice(0, payload.limit);
        }
      } else {
        return getAutomaticCmsEligibleListings(payload, payload.limit);
      }
  }
}

async function getFeaturedPropertiesListings(payload: ListingSelectionPayload) {
  // Featured properties only
  const featuredPayload = { ...payload, featuredOnly: true };
  if (payload.selectionMethod === "MANUAL" || payload.selectionMethod === "HYBRID") {
    const manual = payload.manualListingIds?.length
      ? await getEligibleDiscoveryListingsByIds(payload.manualListingIds)
      : [];
    if (payload.selectionMethod === "MANUAL") {
      return manual.slice(0, payload.limit);
    } else {
      const automatic = await getAutomaticCmsEligibleListings(featuredPayload, Math.min(50, payload.limit + manual.length));
      const selectedIds = new Set(manual.map((l) => l.id));
      return [...manual, ...automatic.filter((l) => !selectedIds.has(l.id))].slice(0, payload.limit);
    }
  } else {
    return getAutomaticCmsEligibleListings(featuredPayload, payload.limit);
  }
}

async function getLuxuryPremiumListings(payload: ListingSelectionPayload) {
  // High minPrice for luxury
  const luxuryPayload = { ...payload, minPrice: payload.minPrice ?? 50000, sortBy: payload.sortBy ?? "PRICE_DESC" };
  return getAutomaticCmsEligibleListings(luxuryPayload, payload.limit);
}

async function getBudgetFriendlyListings(payload: ListingSelectionPayload) {
  // Low maxPrice for budget
  const budgetPayload = { ...payload, maxPrice: payload.maxPrice ?? 15000, sortBy: payload.sortBy ?? "PRICE_ASC" };
  return getAutomaticCmsEligibleListings(budgetPayload, payload.limit);
}

async function getNewlyPublishedListings(payload: ListingSelectionPayload) {
  // Sort by newest
  const newPayload: ListingSelectionPayload = { ...payload, sortBy: "NEWEST" };
  return getAutomaticCmsEligibleListings(newPayload, payload.limit);
}

async function getCategoryBasedListings(payload: ListingSelectionPayload) {
  // Category is required
  if (!payload.category) return [];
  return getAutomaticCmsEligibleListings(payload, payload.limit);
}

async function getAmenityBasedListings(payload: ListingSelectionPayload) {
  // Amenities are required
  if (!payload.amenities || payload.amenities.length === 0) return [];
  return getAutomaticCmsEligibleListings(payload, payload.limit);
}

async function getDestinationSpecificListings(payload: ListingSelectionPayload) {
  // City and country are required
  if (!payload.city || !payload.country) return [];
  return getAutomaticCmsEligibleListings(payload, payload.limit);
}

async function getSeasonalPromotionalListings(payload: ListingSelectionPayload) {
  // Use generic resolver with potential promotion filtering in the future
  if (payload.selectionMethod === "MANUAL" || payload.selectionMethod === "HYBRID") {
    const manual = payload.manualListingIds?.length
      ? await getEligibleDiscoveryListingsByIds(payload.manualListingIds)
      : [];
    if (payload.selectionMethod === "MANUAL") {
      return manual.slice(0, payload.limit);
    } else {
      const automatic = await getAutomaticCmsEligibleListings(payload, Math.min(50, payload.limit + manual.length));
      const selectedIds = new Set(manual.map((l) => l.id));
      return [...manual, ...automatic.filter((l) => !selectedIds.has(l.id))].slice(0, payload.limit);
    }
  } else {
    return getAutomaticCmsEligibleListings(payload, payload.limit);
  }
}

async function getTrendingListings(payload: ListingSelectionPayload) {
  // Sort by popularity for trending
  const trendingPayload = { ...payload, sortBy: payload.sortBy ?? "POPULARITY" };
  return getAutomaticCmsEligibleListings(trendingPayload, payload.limit);
}

async function getTopRatedListings(payload: ListingSelectionPayload) {
  // High minRating and minReviewsCount
  const topRatedPayload: ListingSelectionPayload = {
    ...payload,
    sortBy: "RATING",
    minRating: payload.minRating ?? 4.5,
    minReviewsCount: payload.minReviewsCount ?? 10,
  };
  return getAutomaticCmsEligibleListings(topRatedPayload, payload.limit);
}

async function getNearbyListings(payload: ListingSelectionPayload) {
  // Nearby properties - use location from payload or fallback to generic
  // In a real implementation, this would use the user's search context
  return getAutomaticCmsEligibleListings(payload, payload.limit);
}
