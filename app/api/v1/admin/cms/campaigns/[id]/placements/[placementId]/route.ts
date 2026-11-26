import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homepageSectionsService } from "@/services/homepage-sections.service";

// POST mutates exactly one existing campaign placement. It intentionally does
// not route through /cms/sections/publish, which publishes all pending drafts.
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id, placementId } = await params;
  const body = await req.json();
  const expectedRevisionNumber = typeof body.expectedRevisionNumber === "number"
    ? body.expectedRevisionNumber
    : undefined;

  if (body.action === "UNPUBLISH") {
    await requireApiPermission(req, PERMISSIONS.CMS_UNPUBLISH);
    return ok(await homepageSectionsService.unpublishCampaignPlacement(actor, id, placementId, { expectedRevisionNumber }));
  }
  if (body.action === "REMOVE") {
    return ok(await homepageSectionsService.removeCampaignPlacement(actor, id, placementId, { expectedRevisionNumber }));
  }
  throw AppError.validation("Placement action must be UNPUBLISH or REMOVE.");
});
