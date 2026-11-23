import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homepageSectionsService } from "@/services/homepage-sections.service";
import { resolveCmsSectionListings } from "@/services/homepage.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";

const COUNTRY_AWARE_PROPERTY_TEMPLATES = new Set([
  "POPULAR_HOMES_IN_COUNTRY",
  "NEWLY_ADDED_IN_COUNTRY",
  "RECOMMENDED_IN_COUNTRY",
]);

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const configuration = await homepageSectionsService.getPublishedConfiguration();
  if (!configuration) {
    return ok({ counts: {} });
  }

  const counts: Record<string, number> = {};
  const previews: Record<string, {
    status: "ready" | "unavailable" | "error";
    countryCode: string | null;
    count?: number;
  }> = {};
  const visitorLocation = await getVisitorCountryFromRequest(req.headers);

  for (const section of configuration.sections) {
    if (!section.isVisible || !section.propertyQuery || !section.templateId) {
      counts[section.id || section.sectionKey] = 0;
      continue;
    }

    try {
      const isCountryAware = COUNTRY_AWARE_PROPERTY_TEMPLATES.has(section.templateId);
      if (isCountryAware && !visitorLocation.countryCode) {
        previews[section.id || section.sectionKey] = {
          status: "unavailable",
          countryCode: null,
        };
        continue;
      }
      const listings = await resolveCmsSectionListings(section.templateId, section.propertyQuery, {
        limit: Number.POSITIVE_INFINITY,
        visitorCountryCode: isCountryAware ? visitorLocation.countryCode : undefined,
      });
      counts[section.id || section.sectionKey] = listings.length;
      if (isCountryAware) {
        previews[section.id || section.sectionKey] = {
          status: "ready",
          countryCode: visitorLocation.countryCode,
          count: listings.length,
        };
      }
    } catch (error) {
      console.warn(`[cms-sections-counts] Failed to resolve count for ${section.id}:`, error);
      counts[section.id || section.sectionKey] = 0;
      if (COUNTRY_AWARE_PROPERTY_TEMPLATES.has(section.templateId)) {
        previews[section.id || section.sectionKey] = {
          status: "error",
          countryCode: visitorLocation.countryCode,
        };
      }
    }
  }

  return ok({ counts, previews, previewCountryCode: visitorLocation.countryCode });
});
