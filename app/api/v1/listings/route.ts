import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { buildPagination, parsePagination } from "@/lib/api/pagination";
import { created, paginated } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { createListingSchema } from "@/lib/validation/listing";
import { listingService } from "@/services/listing.service";
import { moderationService } from "@/services/moderation.service";
import { Role } from "@/generated/prisma/enums";
import { parsePublicListingSort } from "@/lib/listings/public-sort";
import { validatePublicListingSearchFilters } from "@/lib/validation/public-listing-search";
import { AppError } from "@/lib/api/errors";
import { homepageService } from "@/services/homepage.service";
import { campaignPublicService } from "@/services/campaign-public.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { getAuthContext } from "@/lib/auth/context";

// GET /api/v1/listings — public catalogue & search of published listings (paginated).
export const GET = apiHandler(async (req) => {
  const sp = req.nextUrl.searchParams;
  const firstQueryValue = (...keys: string[]): string | null => {
    for (const key of keys) {
      if (sp.has(key)) return sp.get(key);
    }
    return null;
  };
  const numberParam = (key: string): number | undefined => {
    if (!sp.has(key)) return undefined;
    const value = sp.get(key)?.trim();
    return value ? Number(value) : Number.NaN;
  };
  const { page, limit, skip, take } = parsePagination(sp);
  const countOnly = sp.get("countOnly") === "true";
  const cmsSectionId = sp.get("cmsSection")?.trim();
  const campaignId = sp.get("campaign")?.trim();

  if (campaignId) {
    const [actor, visitor] = await Promise.all([
      getAuthContext(req),
      getVisitorCountryFromRequest(req.headers),
    ]);
    const campaign = await campaignPublicService.getPublishedCampaignResults({
      campaignId,
      guestId: actor?.id,
      visitorCountry: visitor.countryCode,
      destination: firstQueryValue("destination", "location"),
      country: firstQueryValue("country", "countryCode"),
      page,
      limit,
    });
    const items = campaign ? await listingService.getPublicCardsByIds(campaign.listingIds, limit) : [];
    const total = campaign?.total ?? 0;
    const pagination = buildPagination(page, limit, total);
    return NextResponse.json({
      success: true,
      data: items,
      items,
      pagination,
      total,
      totalPages: pagination.totalPages,
      locationContextName: campaign?.campaign.heading,
    });
  }

  // CMS collection pagination must use the published section resolver. Search
  // parameters cannot faithfully encode manual IDs, hybrid ordering, or rules.
  // Precedence policy: `cmsSection` is authoritative for membership and
  // mandatory filters; the other query parameters are a readable projection of
  // the same published configuration and can never widen or narrow this set.
  // An unknown or unpublished section yields an empty result, never a fallback
  // to unconstrained search.
  if (cmsSectionId) {
    const section = await homepageService.getPublishedCmsSectionResults({
      sectionId: cmsSectionId,
      page,
      limit,
      requestHeaders: req.headers,
    });
    const items = section
      ? await listingService.getPublicCardsByIds(section.listingIds, limit)
      : [];
    const total = section?.totalCount ?? 0;
    const pagination = buildPagination(page, limit, total);
    return NextResponse.json({
      success: true,
      data: items,
      items,
      pagination,
      total,
      totalPages: pagination.totalPages,
      locationContextName: section?.title,
    });
  }

  const destination = firstQueryValue("destination", "location") || undefined;
  const city = firstQueryValue("city") || destination;
  const country = firstQueryValue("country", "countryCode") ?? undefined;
  const placeName = firstQueryValue("placeName") || destination || city || undefined;
  const lat = numberParam("lat");
  const lng = numberParam("lng");
  const radiusKm = numberParam("radius");
  const placeId = sp.get("placeId") || undefined;
  const locationType = sp.get("locationType") || undefined;
  const guests = numberParam("guests");
  const adults = numberParam("adults");
  const children = numberParam("children");
  const infants = numberParam("infants");
  const placeCategory = sp.get("placeCategory") || sp.get("category") || undefined;
  const propertyType = sp.get("propertyType") || undefined;
  const propertyTypesParam = sp.get("propertyTypes");
  const propertyTypes = propertyTypesParam
    ? propertyTypesParam.split(",").map((value) => value.trim()).filter(Boolean)
    : undefined;
  const listingType = sp.get("listingType") || undefined;
  const minPrice = numberParam("minPrice");
  const maxPrice = numberParam("maxPrice");
  const checkIn = firstQueryValue("checkIn", "checkin", "startDate") ?? undefined;
  const checkOut = firstQueryValue("checkOut", "checkout", "endDate") ?? undefined;
  const rawDateMode = sp.get("dateMode");
  // `months` was emitted by an earlier search bar; retain its shared links.
  const dateMode = rawDateMode === "months" ? "flexible" : rawDateMode || undefined;
  const dateFlexibility = numberParam("dateFlex") ?? numberParam("dateFlexibility");
  const flexibleDuration = sp.get("stay") || sp.get("flexibleDuration") || undefined;
  const flexibleMonthsParam = sp.get("months") || sp.get("flexibleMonths");
  const flexibleMonths = flexibleMonthsParam
    ? flexibleMonthsParam.split(",").map((value) => value.trim()).filter(Boolean)
    : undefined;
  const amenitiesParam = sp.get("amenities");
  const amenities = amenitiesParam ? amenitiesParam.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  // Extended filters
  const bedrooms = numberParam("bedrooms");
  const bathrooms = numberParam("bathrooms");
  const beds = numberParam("beds");
  const instantBook = sp.get("instantBook") === "true" ? true : undefined;
  const featured = sp.get("featured") === "true" ? true : undefined;
  const pets = numberParam("pets");
  const accessibilityParam = sp.get("accessibility");
  const accessibilityFeatures = accessibilityParam
    ? accessibilityParam.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;
  const languagesParam = sp.get("languages");
  const languages = languagesParam
    ? languagesParam.split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;
  const sortBy = parsePublicListingSort(sp.get("sortBy"));
  // Map bounds (supports both neLat/neLng/swLat/swLng and north/east/south/west)
  const rawNorth = firstQueryValue("neLat", "north");
  const rawEast = firstQueryValue("neLng", "east");
  const rawSouth = firstQueryValue("swLat", "south");
  const rawWest = firstQueryValue("swLng", "west");
  const hasSomeMapBounds = [rawNorth, rawEast, rawSouth, rawWest].some((value) => value !== null);
  const hasAllMapBounds = [rawNorth, rawEast, rawSouth, rawWest].every((value) => value !== null);
  if (hasSomeMapBounds && !hasAllMapBounds) {
    throw AppError.validation("All four map bounds must be provided together.");
  }
  const neLat = rawNorth !== null ? Number(rawNorth) : undefined;
  const neLng = rawEast !== null ? Number(rawEast) : undefined;
  const swLat = rawSouth !== null ? Number(rawSouth) : undefined;
  const swLng = rawWest !== null ? Number(rawWest) : undefined;
  const mapBounds = neLat !== undefined && neLng !== undefined && swLat !== undefined && swLng !== undefined
    ? { neLat, neLng, swLat, swLng }
    : undefined;

  const validated = validatePublicListingSearchFilters({
    city,
    country,
    destination,
    placeName,
    lat,
    lng,
    radiusKm,
    placeId,
    locationType,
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
    checkIn,
    checkOut,
    dateMode,
    dateFlexibility,
    flexibleDuration,
    flexibleMonths,
    amenities,
    accessibilityFeatures,
    languages,
    bedrooms,
    bathrooms,
    beds,
    instantBook,
    featured,
    sortBy,
    mapBounds,
    page: numberParam("page"),
    limit: numberParam("limit"),
  });

  const includePriceRange = sp.get("includePriceRange") === "true" && !countOnly;
  const hasFilters = Boolean(
    countOnly || includePriceRange || validated.city || validated.country || destination || placeName || lat !== undefined || lng !== undefined || guests || adults || children || infants || placeCategory || propertyType || propertyTypes?.length || listingType || minPrice !== undefined || maxPrice !== undefined ||
    checkIn || checkOut || dateMode || dateFlexibility !== undefined || flexibleDuration || flexibleMonths?.length || amenities || bedrooms || bathrooms || beds ||
    instantBook || featured || pets || accessibilityFeatures || languages ||
    sortBy || mapBounds,
  );

  const result = hasFilters
    ? await listingService.searchPublicListings({
        ...validated,
        destination,
        countOnly,
        includePriceRange,
        skip,
        take,
      })
    : await listingService.list({ skip, take });

  const total = result.total;
  const items = result.items;
  const pagination = buildPagination(page, limit, total);
  return NextResponse.json({
    success: true,
    data: items,
    items,
    pagination,
    total,
    totalPages: pagination.totalPages,
    priceRange: (result as any).priceRange,
    locationContextName: (result as any).locationContextName,
    targetCoords: (result as any).targetCoords,
    appliedRadiusKm: (result as any).appliedRadiusKm,
    isRadiusExpanded: (result as any).isRadiusExpanded,
  });
});

// POST /api/v1/listings — create a listing draft (USER, HOST or ADMIN).
export const POST = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.USER, Role.HOST, Role.ADMIN]);
  await moderationService.assertUserNotRestricted(actor.id, "RESTRICT_LISTING_CREATION");
  const body = createListingSchema.parse(await req.json());
  const listing = await listingService.create(actor, body);
  return created(listing);
});
