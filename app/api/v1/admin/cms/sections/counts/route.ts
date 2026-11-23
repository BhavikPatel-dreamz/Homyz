import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homepageSectionsService } from "@/services/homepage-sections.service";
import { resolveCmsSectionListings } from "@/services/homepage.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const configuration = await homepageSectionsService.getPublishedConfiguration();
  if (!configuration) {
    return ok({ counts: {} });
  }

  const counts: Record<string, number> = {};

  for (const section of configuration.sections) {
    if (!section.isVisible || !section.propertyQuery || !section.templateId) {
      counts[section.id || section.sectionKey] = 0;
      continue;
    }

    try {
      const listings = await resolveCmsSectionListings(section.templateId, section.propertyQuery, {
        limit: Number.POSITIVE_INFINITY,
      });
      counts[section.id || section.sectionKey] = listings.length;
    } catch (error) {
      console.warn(`[cms-sections-counts] Failed to resolve count for ${section.id}:`, error);
      counts[section.id || section.sectionKey] = 0;
    }
  }

  return ok({ counts });
});