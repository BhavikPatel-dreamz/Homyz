import { isBookingDatePast, parseBookingDate } from "@/lib/booking/booking-date";
import { CURATED_LOCATION_COUNTRIES } from "@/data/locations.seed";

/**
 * Builds the public `/listings` URL for a published CMS homepage row.
 *
 * Precedence policy (mirrored by `app/listings/page.tsx` and the listings API):
 * - `cmsSection` is authoritative. The published section configuration decides
 *   membership and every mandatory filter (manual picks, hybrid pins, advanced
 *   rules, template constraints).
 * - The remaining parameters are a human-readable projection of that same
 *   configuration so the destination is shareable, reviewable and shows the
 *   correct active filters. Editing them in the address bar never widens or
 *   narrows the section result set.
 * - Only parameters the `/listings` route actually understands are emitted,
 *   and only when the section configuration provides them.
 */

export type CmsSectionHrefSource = {
  cmsSectionId?: string;
  city?: string;
  country?: string;
  category?: string;
  sortBy?: "POPULARITY" | "NEWEST" | "RATING" | "PRICE_ASC" | "PRICE_DESC";
  amenities?: string[];
  bedrooms?: number;
  bathrooms?: number;
  guests?: number;
  minPrice?: number;
  maxPrice?: number;
  instantBook?: boolean;
  featuredOnly?: boolean;
  /** Optional explicit guest context; invalid or past dates are dropped. */
  checkIn?: string;
  checkOut?: string;
};

const SECTION_SORT_TO_SEARCH_SORT: Record<NonNullable<CmsSectionHrefSource["sortBy"]>, string | null> = {
  POPULARITY: "recommended",
  RATING: "top_rated",
  PRICE_ASC: "price_low",
  PRICE_DESC: "price_high",
  // The public search has no date-created sort; omit instead of inventing one.
  NEWEST: null,
};

function clean(value?: string | null): string {
  return (value ?? "").trim();
}

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Country values persisted by older imports may carry a trailing `- XX` code. */
function countryLookupKey(value: string): string {
  return value.trim().replace(/\s*-\s*[A-Za-z]{2}$/, "").trim();
}

export type CanonicalCmsLocation = {
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
};

/**
 * Resolves the Admin-configured city/country against the canonical location
 * catalogue. Coordinates come from that catalogue, never from the section
 * payload or the URL.
 */
export function resolveCanonicalCmsLocation(
  cityInput?: string,
  countryInput?: string,
): CanonicalCmsLocation | null {
  const city = clean(cityInput).split(",")[0]!.trim();
  const countryKey = countryLookupKey(clean(countryInput));
  if (!city && !countryKey) return null;

  const countries = CURATED_LOCATION_COUNTRIES.filter((entry) => {
    if (!countryKey) return true;
    return (
      sameText(entry.name, countryKey) ||
      sameText(entry.code, countryKey)
    );
  });

  if (city) {
    for (const entry of countries) {
      const match = entry.locations.find(
        (location) => sameText(location.name, city) || sameText(location.slug, city),
      );
      if (match) {
        return {
          city: match.name,
          country: entry.name,
          latitude: match.latitude,
          longitude: match.longitude,
        };
      }
    }
  }

  if (countryKey && countries[0]) {
    return { country: countries[0].name };
  }
  return null;
}

function isValidStayDate(value: string | undefined, reference: Date): value is string {
  if (!value) return false;
  const parsed = parseBookingDate(value);
  return !Number.isNaN(parsed.getTime()) && !isBookingDatePast(parsed, reference);
}

function positiveInt(value?: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 1
    ? Math.trunc(value)
    : undefined;
}

function nonNegativeAmount(value?: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : undefined;
}

export function buildCmsSectionHref(
  source: CmsSectionHrefSource,
  options: { now?: Date } = {},
): string {
  const params = new URLSearchParams();
  const configuredCity = clean(source.city);
  const configuredCountry = clean(source.country);
  const canonical = resolveCanonicalCmsLocation(configuredCity, configuredCountry);

  const city = canonical?.city ?? configuredCity;
  const country = canonical?.country ?? configuredCountry;

  if (city) params.set("destination", city);
  else if (country) params.set("destination", country);
  if (city) params.set("city", city);
  if (country) params.set("country", country);

  if (city || country) {
    params.set("locationType", "general");
    if (canonical?.latitude !== undefined && canonical?.longitude !== undefined) {
      params.set("lat", String(canonical.latitude));
      params.set("lng", String(canonical.longitude));
    }
  }

  const propertyType = clean(source.category);
  if (propertyType) params.set("propertyType", propertyType);

  const minPrice = nonNegativeAmount(source.minPrice);
  const maxPrice = nonNegativeAmount(source.maxPrice);
  if (minPrice !== undefined) params.set("minPrice", String(minPrice));
  if (maxPrice !== undefined && (minPrice === undefined || maxPrice >= minPrice)) {
    params.set("maxPrice", String(maxPrice));
  }

  const amenities = [...new Set((source.amenities ?? []).map(clean).filter(Boolean))];
  if (amenities.length) params.set("amenities", amenities.join(","));

  const bedrooms = positiveInt(source.bedrooms);
  const bathrooms = positiveInt(source.bathrooms);
  const guests = positiveInt(source.guests);
  if (bedrooms !== undefined) params.set("bedrooms", String(bedrooms));
  if (bathrooms !== undefined) params.set("bathrooms", String(bathrooms));
  if (guests !== undefined && guests > 1) params.set("guests", String(guests));

  if (source.instantBook === true) params.set("instantBook", "true");
  if (source.featuredOnly === true) params.set("featured", "true");

  const sortBy = source.sortBy ? SECTION_SORT_TO_SEARCH_SORT[source.sortBy] : null;
  if (sortBy) params.set("sortBy", sortBy);

  const reference = options.now ?? new Date();
  if (isValidStayDate(source.checkIn, reference) && isValidStayDate(source.checkOut, reference)) {
    const checkIn = parseBookingDate(source.checkIn);
    const checkOut = parseBookingDate(source.checkOut);
    if (checkOut.getTime() > checkIn.getTime()) {
      params.set("checkIn", source.checkIn);
      params.set("checkOut", source.checkOut);
    }
  }

  const sectionId = clean(source.cmsSectionId);
  if (sectionId) params.set("cmsSection", sectionId);

  const query = params.toString();
  return query ? `/listings?${query}` : "/listings";
}
