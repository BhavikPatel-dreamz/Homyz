import type { GlobalSettingsPayload } from "@/lib/cms/content-types";
import {
  buildDestinationCanonicalPath,
  sanitizeSeoText,
  toAbsoluteSeoUrl,
} from "@/lib/seo/seo-config";
import type { PublishedSeoBundle } from "@/services/seo.service";

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function cleanSocialUrls(social: GlobalSettingsPayload["socialMedia"]): string[] {
  const candidates = [
    social?.facebook,
    social?.twitter,
    social?.instagram,
    social?.linkedin,
    social?.youtube,
  ];
  const valid: string[] = [];
  for (const url of candidates) {
    const trimmed = typeof url === "string" ? url.trim() : "";
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        valid.push(parsed.toString());
      }
    } catch {
      // Ignore malformed social links
    }
  }
  return valid;
}

export function buildHomepageJsonLd(
  bundle: PublishedSeoBundle,
  settings: GlobalSettingsPayload,
): Array<Record<string, unknown>> {
  const siteName = sanitizeSeoText(settings.siteName) || bundle.siteName || "Homyz";
  const siteUrl = bundle.siteUrl;
  const logoUrl = toAbsoluteSeoUrl(
    settings.globalLogoUrl || settings.logoUrl,
    siteUrl,
  );
  const sameAs = cleanSocialUrls(settings.socialMedia);
  const supportEmail = sanitizeSeoText(settings.supportEmail);
  const supportPhone = sanitizeSeoText(settings.supportPhone);

  const organization: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl}/#organization`,
    name: siteName,
    url: siteUrl,
    ...(logoUrl ? { logo: logoUrl } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(supportEmail || supportPhone
      ? {
          contactPoint: [
            {
              "@type": "ContactPoint",
              contactType: "customer support",
              ...(supportEmail ? { email: supportEmail } : {}),
              ...(supportPhone ? { telephone: supportPhone } : {}),
            },
          ],
        }
      : {}),
  };

  const website: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}/#website`,
    name: siteName,
    url: siteUrl,
    publisher: { "@id": `${siteUrl}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteUrl}/listings?destination={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  return [organization, website];
}

export function buildBreadcrumbJsonLd(
  siteUrl: string,
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: sanitizeSeoText(item.name),
      item: toAbsoluteSeoUrl(item.path, siteUrl) || `${siteUrl}${item.path}`,
    })),
  };
}

export function buildListingJsonLd(params: {
  bundle: PublishedSeoBundle;
  listing: {
    id: string;
    customSlug?: string | null;
    title: string;
    description?: string | null;
    propertyType?: string | null;
    listingType?: string | null;
    city?: string | null;
    country?: string | null;
    guests?: number | null;
    bedrooms?: number | null;
    bathrooms?: number | null;
    photos?: string[] | null;
    amenities?: string[] | null;
    rating?: number | null;
    reviewsCount?: number | null;
  };
}): Array<Record<string, unknown>> {
  const { bundle, listing } = params;
  const siteUrl = bundle.siteUrl;
  const canonicalPath = `/listings/${listing.customSlug || listing.id}`;
  const canonicalUrl = toAbsoluteSeoUrl(canonicalPath, siteUrl) || `${siteUrl}${canonicalPath}`;

  const images = (Array.isArray(listing.photos) ? listing.photos : [])
    .slice(0, 8)
    .map((photo) => toAbsoluteSeoUrl(photo, siteUrl))
    .filter((url): url is string => Boolean(url));

  const city = sanitizeSeoText(listing.city);
  const country = sanitizeSeoText(listing.country);

  const amenityFeatures = (Array.isArray(listing.amenities) ? listing.amenities : [])
    .slice(0, 20)
    .map((amenity) => sanitizeSeoText(amenity))
    .filter(Boolean)
    .map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    }));

  // Use standard LodgingBusiness public fields only; never fabricate prices or
  // expose private street addresses, exact geo coordinates, or host PII.
  const lodging: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": canonicalUrl,
    url: canonicalUrl,
    name: sanitizeSeoText(listing.title),
    ...(listing.description ? { description: sanitizeSeoText(listing.description).slice(0, 500) } : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(city || country
      ? {
          address: {
            "@type": "PostalAddress",
            ...(city ? { addressLocality: city } : {}),
            ...(country ? { addressCountry: country } : {}),
          },
        }
      : {}),
    ...(typeof listing.guests === "number" && listing.guests > 0
      ? {
          occupancy: {
            "@type": "QuantitativeValue",
            maxValue: listing.guests,
          },
        }
      : {}),
    ...(typeof listing.bedrooms === "number" && listing.bedrooms >= 0
      ? { numberOfBedrooms: listing.bedrooms }
      : {}),
    ...(typeof listing.bathrooms === "number" && listing.bathrooms > 0
      ? { numberOfBathroomsTotal: listing.bathrooms }
      : {}),
    ...(amenityFeatures.length > 0 ? { amenityFeature: amenityFeatures } : {}),
    ...(typeof listing.rating === "number" &&
    listing.rating > 0 &&
    typeof listing.reviewsCount === "number" &&
    listing.reviewsCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(listing.rating.toFixed(2)),
            reviewCount: listing.reviewsCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };

  const breadcrumbs: Array<{ name: string; path: string }> = [
    { name: "Home", path: "/" },
    { name: "Stays", path: "/listings" },
  ];
  if (city) {
    breadcrumbs.push({
      name: country ? `${city}, ${country}` : city,
      path: buildDestinationCanonicalPath({ city, country: country || undefined }),
    });
  }
  breadcrumbs.push({
    name: listing.title,
    path: canonicalPath,
  });

  return [lodging, buildBreadcrumbJsonLd(siteUrl, breadcrumbs)];
}

export function buildListingsCollectionJsonLd(params: {
  bundle: PublishedSeoBundle;
  canonicalPath: string;
  title: string;
  description: string;
  destinationCity?: string | null;
  campaign?: { id: string; heading: string } | null;
  listings: Array<{
    id: string;
    customSlug?: string | null;
    title: string;
  }>;
}): Array<Record<string, unknown>> {
  const { bundle, canonicalPath, title, description, destinationCity, campaign, listings } = params;
  const siteUrl = bundle.siteUrl;
  const pageUrl = toAbsoluteSeoUrl(canonicalPath, siteUrl) || `${siteUrl}${canonicalPath}`;

  const collectionPage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": pageUrl,
    url: pageUrl,
    name: sanitizeSeoText(title),
    description: sanitizeSeoText(description),
    mainEntity: {
      "@type": "ItemList",
      itemListElement: listings.slice(0, 20).map((item, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: sanitizeSeoText(item.title),
        url: toAbsoluteSeoUrl(`/listings/${item.customSlug || item.id}`, siteUrl),
      })),
    },
  };

  const breadcrumbs: Array<{ name: string; path: string }> = [
    { name: "Home", path: "/" },
    { name: "Stays", path: "/listings" },
  ];
  if (campaign) {
    breadcrumbs.push({
      name: campaign.heading,
      path: `/listings?campaign=${encodeURIComponent(campaign.id)}`,
    });
  } else if (destinationCity) {
    breadcrumbs.push({
      name: destinationCity,
      path: canonicalPath,
    });
  }

  return [collectionPage, buildBreadcrumbJsonLd(siteUrl, breadcrumbs)];
}

export function buildStaticPageJsonLd(params: {
  bundle: PublishedSeoBundle;
  path: string;
  title: string;
  description: string;
}): Array<Record<string, unknown>> {
  const { bundle, path, title, description } = params;
  const siteUrl = bundle.siteUrl;
  const pageUrl = toAbsoluteSeoUrl(path, siteUrl) || `${siteUrl}${path}`;

  const webPage: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl,
    url: pageUrl,
    name: sanitizeSeoText(title),
    description: sanitizeSeoText(description),
  };

  return [
    webPage,
    buildBreadcrumbJsonLd(siteUrl, [
      { name: "Home", path: "/" },
      { name: title, path },
    ]),
  ];
}

