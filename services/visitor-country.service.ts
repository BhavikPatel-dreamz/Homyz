import { headers } from "next/headers";
import { getOrSetCache } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";
import { CACHE_TTL } from "@/lib/redis/ttl";
import { reverseGeocodeLocation } from "@/lib/location/geocoding";
import { Country } from "country-state-city";

export interface VisitorLocationContext {
  country: string | null;
  countryCode: string | null;
  city: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  source: "explicit" | "geolocation" | "edge-headers" | "fallback" | "development" | "none";
}

const COUNTRY_COOKIE_NAME = "homyz_visitor_country";
const COUNTRY_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const GEOLOCATION_CACHE_TTL = 60 * 60 * 24;
const DEV_COUNTRY_OVERRIDE_COOKIE = "homyz_dev_country_override";

const EDGE_COUNTRY_HEADERS = [
  "x-vercel-ip-country",
  "cf-ipcountry",
  "x-cloudfront-viewer-country",
  "x-forwarded-country",
  "x-country-code",
];

const SUPPORTED_DEV_COUNTRIES = ["IN", "GB", "AU", "AE", "SA", "US"] as const;

function isDevelopmentMode(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_DEV_MODE === "true";
}

async function getDevCountryOverride(requestHeaders?: Headers): Promise<string | null> {
  if (!isDevelopmentMode()) return null;
  
  // Check cookie first (persisted preference)
  try {
    const headersInstance = requestHeaders || (await headers());
    const cookieHeader = headersInstance.get("cookie") || "";
    const match = cookieHeader.match(new RegExp(`${DEV_COUNTRY_OVERRIDE_COOKIE}=([^;]+)`));
    if (match) {
      const value = decodeURIComponent(match[1]).toUpperCase();
      if (SUPPORTED_DEV_COUNTRIES.includes(value as any)) {
        return value;
      }
    }
  } catch {}
  
  // Check header for temporary override (testing)
  const headerValue = requestHeaders?.get("x-dev-country-override")?.toUpperCase();
  if (headerValue && SUPPORTED_DEV_COUNTRIES.includes(headerValue as any)) {
    return headerValue;
  }
  
  return null;
}

function normalizeCountryCode(code: string | null): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  if (upper.length !== 2) return null;
  const country = Country.getCountryByCode(upper);
  return country ? country.isoCode : null;
}

async function resolveFromGeolocation(
  lat: number,
  lng: number,
): Promise<VisitorLocationContext | null> {
  try {
    const resolved = await reverseGeocodeLocation(lat, lng);
    if (!resolved) return null;
    const countryCode = normalizeCountryCode(resolved.countryCode ?? null);
    if (!countryCode) return null;
    const country = Country.getCountryByCode(countryCode);
    return {
      country: country?.name || resolved.country || null,
      countryCode,
      city: resolved.city || null,
      state: resolved.state || null,
      latitude: lat,
      longitude: lng,
      source: "geolocation",
    };
  } catch {
    return null;
  }
}

async function resolveFromEdgeHeaders(): Promise<VisitorLocationContext | null> {
  try {
    const headersList = await headers();
    for (const headerName of EDGE_COUNTRY_HEADERS) {
      const value = headersList.get(headerName);
      if (value) {
        const countryCode = normalizeCountryCode(value);
        if (countryCode) {
          const country = Country.getCountryByCode(countryCode);
          return {
            country: country?.name || countryCode,
            countryCode,
            city: null,
            state: null,
            latitude: null,
            longitude: null,
            source: "edge-headers",
          };
        }
      }
    }
  } catch {
  }
  return null;
}

function getConfiguredFallback(): VisitorLocationContext {
  const fallbackCountryCode = process.env.DEFAULT_VISITOR_COUNTRY_CODE || "US";
  const normalized = normalizeCountryCode(fallbackCountryCode);
  if (normalized) {
    const country = Country.getCountryByCode(normalized);
    return {
      country: country?.name || normalized,
      countryCode: normalized,
      city: null,
      state: null,
      latitude: null,
      longitude: null,
      source: "fallback",
    };
  }
  return {
    country: "United States",
    countryCode: "US",
    city: null,
    state: null,
    latitude: null,
    longitude: null,
    source: "fallback",
  };
}

export async function resolveVisitorCountry(
  explicitCountryCode?: string | null,
  geolocation?: { lat: number; lng: number } | null,
): Promise<VisitorLocationContext> {
  if (explicitCountryCode) {
    const normalized = normalizeCountryCode(explicitCountryCode);
    if (normalized) {
      const country = Country.getCountryByCode(normalized);
      return {
        country: country?.name || normalized,
        countryCode: normalized,
        city: null,
        state: null,
        latitude: null,
        longitude: null,
        source: "explicit",
      };
    }
  }

  if (geolocation?.lat != null && geolocation?.lng != null) {
    const fromGeo = await resolveFromGeolocation(geolocation.lat, geolocation.lng);
    if (fromGeo) return fromGeo;
  }

  const fromHeaders = await resolveFromEdgeHeaders();
  if (fromHeaders) return fromHeaders;

  return getConfiguredFallback();
}

export async function getVisitorCountryFromRequest(
  requestHeaders?: Headers,
  explicitCountryCode?: string | null,
  geolocation?: { lat: number; lng: number } | null,
): Promise<VisitorLocationContext> {
  // 1. Development mode country override (highest priority in dev)
  const devOverride = await getDevCountryOverride(requestHeaders);
  if (devOverride) {
    const country = Country.getCountryByCode(devOverride);
    return {
      country: country?.name || devOverride,
      countryCode: devOverride,
      city: null,
      state: null,
      latitude: null,
      longitude: null,
      source: "development",
    };
  }

  // 2. Explicit country code from request context (e.g., URL param, user preference)
  if (explicitCountryCode) {
    const normalized = normalizeCountryCode(explicitCountryCode);
    if (normalized) {
      const country = Country.getCountryByCode(normalized);
      return {
        country: country?.name || normalized,
        countryCode: normalized,
        city: null,
        state: null,
        latitude: null,
        longitude: null,
        source: "explicit",
      };
    }
  }

  // 3. Country cookie (user's explicit preference)
  try {
    const cookieHeader = requestHeaders?.get("cookie") || (await headers()).get("cookie") || "";
    const match = cookieHeader.match(new RegExp(`${COUNTRY_COOKIE_NAME}=([^;]+)`));
    if (match) {
      const cookieValue = decodeURIComponent(match[1]);
      const parsed = parseCountryCookie(cookieValue);
      if (parsed) return parsed;
    }
  } catch {}

  // 4. Browser geolocation (if provided)
  if (geolocation?.lat != null && geolocation?.lng != null) {
    const cacheKey = `homyz:visitor:geo:${Math.round(geolocation.lat * 1000)}:${Math.round(geolocation.lng * 1000)}`;
    const fromGeo = await getOrSetCache<VisitorLocationContext | null>(
      cacheKey,
      () => resolveFromGeolocation(geolocation.lat, geolocation.lng),
      { ttl: GEOLOCATION_CACHE_TTL },
    );
    if (fromGeo) return fromGeo;
  }

  // 5. Trusted edge headers (Vercel, Cloudflare, etc.)
  const headersToCheck = requestHeaders || (await headers());
  for (const headerName of EDGE_COUNTRY_HEADERS) {
    const value = headersToCheck.get(headerName);
    if (value) {
      const countryCode = normalizeCountryCode(value);
      if (countryCode) {
        const country = Country.getCountryByCode(countryCode);
        return {
          country: country?.name || countryCode,
          countryCode,
          city: null,
          state: null,
          latitude: null,
          longitude: null,
          source: "edge-headers",
        };
      }
    }
  }

  // 6. Configured fallback
  return getConfiguredFallback();
}

export function createCountryCookieValue(context: VisitorLocationContext): string {
  return JSON.stringify({
    countryCode: context.countryCode,
    country: context.country,
    city: context.city,
    source: context.source,
    timestamp: Date.now(),
  });
}

export function parseCountryCookie(cookieValue: string | undefined): VisitorLocationContext | null {
  if (!cookieValue) return null;
  try {
    const parsed = JSON.parse(cookieValue);
    if (!parsed.countryCode) return null;
    const normalized = normalizeCountryCode(parsed.countryCode);
    if (!normalized) return null;
    const country = Country.getCountryByCode(normalized);
    return {
      country: country?.name || parsed.country || normalized,
      countryCode: normalized,
      city: parsed.city || null,
      state: null,
      latitude: null,
      longitude: null,
      source: "explicit",
    };
  } catch {
    return null;
  }
}

export { COUNTRY_COOKIE_NAME, COUNTRY_COOKIE_MAX_AGE };