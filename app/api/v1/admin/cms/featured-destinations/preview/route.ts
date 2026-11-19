import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  resolveFeaturedDestinations,
  getFeaturedDestinationCandidates,
  type FeaturedDestinationConfig,
  normalizeFeaturedDestinationConfig,
} from "@/services/featured-destinations.service";

export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const body = await req.json().catch(() => ({}));
  const configurationInput = body.configuration as FeaturedDestinationConfig | undefined;
  const configuration = configurationInput ? normalizeFeaturedDestinationConfig(configurationInput) : null;

  if (!configuration || configuration.selectionMode !== "AUTOMATIC") {
    return ok({ locations: [], message: "Automatic preview only available for AUTOMATIC selection mode." });
  }

  // Get the automatic candidates that would be displayed with current draft settings
  const maxDestinations = configuration.maxDestinations || 6;
  const minListingCount = configuration.minListingCount || 1;

  const automatic = (await getFeaturedDestinationCandidates(250)).filter((item) => item.listingCount >= minListingCount);
  const previewLocations = automatic.slice(0, maxDestinations).map((item) => ({
    name: item.name,
    country: item.country,
    countryCode: item.countryCode,
    listingCount: item.listingCount,
    imageUrl: item.imageUrl,
    slug: item.slug,
    href: `/listings?${new URLSearchParams({ city: item.name, destination: item.name, country: item.country, countryCode: item.countryCode }).toString()}`,
  }));

  return ok({
    title: configuration.title || "Trending destinations",
    subtitle: configuration.subtitle || "",
    locations: previewLocations,
    appliedFilters: { maxDestinations, minListingCount },
  });
});
