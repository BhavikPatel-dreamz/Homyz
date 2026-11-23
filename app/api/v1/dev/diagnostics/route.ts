import { apiHandler } from "@/lib/api/handler";
import { ok, fail } from "@/lib/api/response";
import { getVisitorCountryFromRequest, parseCountryCookie } from "@/services/visitor-country.service";
import { homepageSectionsService } from "@/services/homepage-sections.service";
import { getDiscoveryCandidateListings, resolveCmsSectionListings } from "@/services/homepage.service";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";

function isDevAllowed(req: Request): boolean {
  const isDev = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_DEV_MODE === "true";
  if (!isDev) return false;
  
  const authHeader = req.headers.get("authorization");
  const devToken = process.env.DEV_DIAGNOSTICS_TOKEN;
  if (devToken && authHeader === `Bearer ${devToken}`) return true;
  
  const cookieHeader = req.headers.get("cookie") || "";
  const hasDevCookie = cookieHeader.includes("homyz_dev_access=true");
  return hasDevCookie;
}

export const GET = apiHandler(async (req) => {
  if (!isDevAllowed(req)) {
    return fail({ code: "UNAUTHORIZED", message: "Development diagnostics only available in development mode with valid token" }, 401);
  }

  const city = req.nextUrl.searchParams.get("city") || req.nextUrl.searchParams.get("destination") || undefined;
  const meta = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const vercelIpCountry = req.headers.get("x-vercel-ip-country");
  const cfIpCountry = req.headers.get("cf-ipcountry");

  // Resolve visitor country
  const visitorLocation = await getVisitorCountryFromRequest(req.headers);

  // Get published CMS config
  const cmsConfig = await homepageSectionsService.getPublishedConfiguration();
  const countryAwareSectionTypes = [
    "POPULAR_HOMES_IN_COUNTRY",
    "NEWLY_ADDED_IN_COUNTRY", 
    "RECOMMENDED_IN_COUNTRY",
    "NEARBY_DESTINATIONS",
    "MOST_BOOKED_CITIES",
    "TOURIST_DESTINATIONS"
  ];
  
  const countryAwareSections = cmsConfig?.sections.filter(s => 
    s.isVisible && s.propertyQuery && countryAwareSectionTypes.includes(s.templateId)
  ) || [];

  // Get discovery candidates for eligible count checks
  const allListings = await getDiscoveryCandidateListings();

  // Check each country-aware section
  const sectionDiagnostics = await Promise.all(countryAwareSections.map(async (section) => {
    const query = section.propertyQuery!;
    const countryFilter = visitorLocation.countryCode;
    
    let eligibleCount = 0;
    let rendered = false;
    let reason = "";

    if (["POPULAR_HOMES_IN_COUNTRY", "NEWLY_ADDED_IN_COUNTRY", "RECOMMENDED_IN_COUNTRY"].includes(section.templateId)) {
      if (!countryFilter) {
        reason = "No visitor country resolved";
      } else {
        const listings = await resolveCmsSectionListings(section.templateId, query, {
          limit: Number.POSITIVE_INFINITY,
          visitorCountryCode: countryFilter,
        });
        eligibleCount = listings.length;
        rendered = eligibleCount > 0;
        if (!rendered) reason = `No eligible listings in ${visitorLocation.country || countryFilter}`;
      }
    } else if (section.templateId === "NEARBY_DESTINATIONS") {
      if (!countryFilter) {
        reason = "No visitor country resolved";
      } else {
        const countryListings = allListings.filter(l => l.country?.toLowerCase() === countryFilter.toLowerCase());
        const citiesWithCoords = new Set(
          countryListings
            .filter(l => l.city && l.latitude != null && l.longitude != null)
            .map(l => l.city!.toLowerCase())
        );
        eligibleCount = citiesWithCoords.size;
        rendered = eligibleCount >= 1;
        if (!rendered) reason = `No other cities with coordinates in ${countryFilter}`;
      }
    } else if (section.templateId === "MOST_BOOKED_CITIES") {
      if (!countryFilter) {
        reason = "No visitor country resolved";
      } else {
        // We can't easily check booking counts without DB query, so mark as unknown
        eligibleCount = -1;
        rendered = true;
        reason = "Booking data check requires DB query";
      }
    } else if (section.templateId === "TOURIST_DESTINATIONS") {
      if (!countryFilter) {
        reason = "No visitor country resolved";
      } else {
        const featured = await resolveFeaturedDestinations();
        const countryFeatured = featured?.locations.filter(l => l.countryCode === countryFilter) || [];
        eligibleCount = countryFeatured.length;
        rendered = eligibleCount >= 1;
        if (!rendered) reason = `No verified tourist destinations in ${countryFilter}`;
      }
    }

    // Check audience targeting
    if (query.audience) {
      const aud = query.audience;
      if (aud.countries && aud.countries.length > 0 && countryFilter) {
        if (!aud.countries.map(c => c.toUpperCase()).includes(countryFilter.toUpperCase())) {
          rendered = false;
          reason = `Audience restriction: country ${countryFilter} not in allowed list`;
        }
      }
    }

    return {
      type: section.templateId,
      sectionKey: section.sectionKey,
      title: section.title,
      countryFilter: countryFilter ? `${countryFilter} (${visitorLocation.country || countryFilter})` : "none",
      eligibleCount: eligibleCount >= 0 ? eligibleCount : "unknown",
      rendered,
      reason: reason || (rendered ? "OK" : "Hidden"),
      audience: query.audience || null,
      query: {
        sortBy: query.sortBy,
        limit: query.limit,
        category: query.category,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
      }
    };
  }));

  // Country cookie info
  const cookieHeader = req.headers.get("cookie") || "";
  const countryCookieMatch = cookieHeader.match(/homyz_visitor_country=([^;]+)/);
  const devOverrideMatch = cookieHeader.match(/homyz_dev_country_override=([^;]+)/);

  return ok({
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    resolvedCountry: visitorLocation.country,
    countryCode: visitorLocation.countryCode,
    countrySource: visitorLocation.source,
    resolvedCity: visitorLocation.city,
    resolvedCoordinates: visitorLocation.latitude != null ? { lat: visitorLocation.latitude, lng: visitorLocation.longitude } : null,
    edgeHeaders: {
      "x-vercel-ip-country": vercelIpCountry,
      "cf-ipcountry": cfIpCountry,
      "x-forwarded-for": meta,
      "x-real-ip": realIp,
    },
    countryCookie: countryCookieMatch ? JSON.parse(decodeURIComponent(countryCookieMatch[1])) : null,
    devOverrideCookie: devOverrideMatch ? decodeURIComponent(devOverrideMatch[1]) : null,
    sections: sectionDiagnostics,
    totalCountryAwareSections: countryAwareSections.length,
    featuredDestinations: (await resolveFeaturedDestinations())?.locations.map(l => ({
      city: l.name,
      countryCode: l.countryCode,
      listingCount: l.listingCount,
      isActive: l.isActive,
    })) || [],
  });
});
