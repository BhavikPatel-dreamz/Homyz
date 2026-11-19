import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsService } from "@/services/cms.service";
import {
  FEATURED_DESTINATIONS_SLUG,
  normalizeFeaturedDestinationConfig,
  materializeFeaturedDestinationConfig,
} from "@/services/featured-destinations.service";

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json().catch(() => ({}));
  const configurationInput = body.configuration;
  if (!configurationInput) {
    throw AppError.badRequest("A featured-destinations configuration is required to publish.");
  }
  const changeSummary = typeof body.changeSummary === "string" && body.changeSummary.trim()
    ? body.changeSummary.trim()
    : "Published featured destinations";
  const normalizedConfig = normalizeFeaturedDestinationConfig(configurationInput);
  const configuration = await materializeFeaturedDestinationConfig({
    ...normalizedConfig,
    cities: normalizedConfig.selectionMode === "AUTOMATIC" ? [] : normalizedConfig.cities,
  });
  const expectedVersionNumber = typeof body.expectedVersionNumber === "number"
    ? body.expectedVersionNumber
    : undefined;

  return ok(await cmsService.saveAndPublish(actor, {
    type: CmsContentTypeEnum.FEATURED_CITIES,
    title: "Homepage featured destinations",
    slug: FEATURED_DESTINATIONS_SLUG,
    locale: "en",
    payload: configuration,
    changeSummary,
    expectedVersionNumber,
  }));
});
