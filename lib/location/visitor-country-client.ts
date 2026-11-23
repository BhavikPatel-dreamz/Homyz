const VISITOR_COUNTRY_COOKIE = "homyz_visitor_country";
const VISITOR_COUNTRY_MAX_AGE = 60 * 60 * 24 * 30;

export type ClientVisitorCountry = {
  countryCode?: string | null;
  country?: string | null;
  city?: string | null;
};

type PublicCountryResponse = {
  country?: unknown;
};

/**
 * Resolves the country of the browser's public connection. This is used only
 * on local development: a request to localhost never reaches a deployment
 * edge, so server-side IP headers cannot reflect an active browser VPN.
 */
export async function getBrowserPublicCountry(): Promise<ClientVisitorCountry | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4_000);

  try {
    const response = await fetch("https://api.country.is/", {
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = await response.json() as PublicCountryResponse;
    const countryCode = typeof data.country === "string" ? data.country : null;
    if (!countryCode || !/^[a-z]{2}$/i.test(countryCode)) return null;

    return {
      countryCode,
    };
  } catch {
    // The locally saved/device location remains a graceful fallback.
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Stores only the visitor's coarse, explicitly selected/device-resolved
 * country. This lets the server render country-aware homepage rows correctly
 * on the next refresh, including on localhost where an edge IP header is not
 * available.
 */
export function persistVisitorCountry(context: ClientVisitorCountry): boolean {
  if (typeof document === "undefined") return false;
  const countryCode = context.countryCode?.trim().toUpperCase();
  if (!countryCode || !/^[A-Z]{2}$/.test(countryCode)) return false;

  const next = JSON.stringify({
    countryCode,
    country: context.country?.trim() || null,
    city: context.city?.trim() || null,
    source: "explicit",
    timestamp: Date.now(),
  });
  const existing = document.cookie.match(new RegExp(`(?:^|; )${VISITOR_COUNTRY_COOKIE}=([^;]*)`));
  if (existing) {
    try {
      const previous = JSON.parse(decodeURIComponent(existing[1]));
      if (previous?.countryCode?.toUpperCase() === countryCode && previous?.city === (context.city?.trim() || null)) {
        return false;
      }
    } catch {
      // Replace malformed legacy data with the normalized value below.
    }
  }

  document.cookie = `${VISITOR_COUNTRY_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=${VISITOR_COUNTRY_MAX_AGE}; SameSite=Lax`;
  window.dispatchEvent(new Event("homyz:visitor-country-change"));
  return true;
}
