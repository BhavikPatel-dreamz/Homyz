import {
  isAllowedInternalRoute,
  isValidHttpsUrl,
  type MarketingCta,
} from "@/lib/cms/marketing-sections";

/**
 * Builds guest-facing CTA URLs from an already validated campaign payload.
 * Destination references are canonical IDs and must be resolved by the caller
 * before a URL is emitted.
 */
export function buildCampaignCtaHref(
  campaignId: string,
  targetType: string,
  targetReference: string,
  destination?: { cityName: string | null; countryName: string; countryCode: string } | null,
): string | undefined {
  const campaignQuery = `campaign=${encodeURIComponent(campaignId)}`;
  if (targetType === "CAMPAIGN_PROPERTIES") return `/listings?${campaignQuery}`;
  if (targetType === "INTERNAL_PAGE" && targetReference.startsWith("/") && !targetReference.startsWith("//")) {
    return targetReference;
  }
  if (targetType === "PROPERTY" && targetReference.trim()) {
    return `/listings/${encodeURIComponent(targetReference.trim())}?${campaignQuery}`;
  }
  if (targetType === "DESTINATION" && destination?.cityName) {
    const params = new URLSearchParams({
      campaign: campaignId,
      destination: destination.cityName,
      city: destination.cityName,
      country: destination.countryName,
      countryCode: destination.countryCode,
    });
    return `/listings?${params.toString()}`;
  }
  return undefined;
}

/**
 * Resolves a safe guest-facing CTA URL for a published marketing section using
 * server-verified listing, destination, internal route, or HTTPS references.
 */
export function buildMarketingCtaHref(
  cta: Pick<MarketingCta, "enabled" | "label" | "targetType" | "targetReference">,
  resolvedTarget?: {
    listing?: { id: string; customSlug: string | null } | null;
    destination?: { cityName: string | null; countryName: string; countryCode: string } | null;
    publishedStaticSlugs?: Iterable<string>;
  },
): string | undefined {
  if (!cta.enabled || !cta.label.trim()) return undefined;
  const ref = cta.targetReference.trim();
  if (!ref) return undefined;

  if (cta.targetType === "INTERNAL_PAGE") {
    return isAllowedInternalRoute(ref, resolvedTarget?.publishedStaticSlugs) ? ref : undefined;
  }
  if (cta.targetType === "PROPERTY") {
    const listing = resolvedTarget?.listing;
    if (!listing) return undefined;
    return `/listings/${encodeURIComponent(listing.customSlug || listing.id)}`;
  }
  if (cta.targetType === "DESTINATION") {
    const dest = resolvedTarget?.destination;
    if (!dest?.cityName) return undefined;
    const params = new URLSearchParams({
      destination: dest.cityName,
      city: dest.cityName,
      country: dest.countryName,
      countryCode: dest.countryCode,
    });
    return `/listings?${params.toString()}`;
  }
  if (cta.targetType === "EXTERNAL_URL") {
    return isValidHttpsUrl(ref) ? ref : undefined;
  }
  return undefined;
}
