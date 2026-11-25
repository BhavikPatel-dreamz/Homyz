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
