import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok, created } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsService } from "@/services/cms.service";
import {
  FEATURED_DESTINATIONS_SLUG,
  getFeaturedDestinationsAdminState,
  materializeFeaturedDestinationConfig,
  normalizeFeaturedDestinationConfig,
} from "@/services/featured-destinations.service";

// GET /api/v1/admin/cms/featured-destinations — configuration plus live inventory-backed city choices.
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  return ok(await getFeaturedDestinationsAdminState());
});

// POST creates the singleton on first save, then appends an immutable draft revision.
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  const normalizedConfig = normalizeFeaturedDestinationConfig(body.configuration);
  // In AUTOMATIC mode, cities are not manually selected; clear them to avoid stale Manual/Hybrid selections.
  const configuration = await materializeFeaturedDestinationConfig({
    ...normalizedConfig,
    cities: normalizedConfig.selectionMode === "AUTOMATIC" ? [] : normalizedConfig.cities,
  });
  const expectedVersionNumber = typeof body.expectedVersionNumber === "number"
    ? body.expectedVersionNumber
    : undefined;
  const changeSummary = typeof body.changeSummary === "string" && body.changeSummary.trim()
    ? body.changeSummary.trim()
    : "Updated featured destinations";

  const existing = await prisma.cmsContent.findFirst({
    where: {
      type: CmsContentTypeEnum.FEATURED_CITIES,
      slug: FEATURED_DESTINATIONS_SLUG,
      locale: "en",
    },
    select: { id: true },
  });

  if (!existing) {
    const content = await cmsService.createContent(actor, {
      type: CmsContentTypeEnum.FEATURED_CITIES,
      title: "Homepage featured destinations",
      slug: FEATURED_DESTINATIONS_SLUG,
      payload: configuration,
      changeSummary,
    });
    return created(content);
  }

  const content = await cmsService.updateDraft(actor, existing.id, {
    title: "Homepage featured destinations",
    payload: configuration,
    changeSummary,
    expectedVersionNumber,
  });
  return ok(content);
});
