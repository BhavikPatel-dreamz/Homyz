import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

// GET /api/v1/admin/cms/campaigns/[id]
export const GET = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  const campaign = await campaignsService.getCampaign(id);
  return ok(campaign);
});

// PUT /api/v1/admin/cms/campaigns/[id] (update draft)
export const PUT = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const body = await req.json();

  const payload = body.payload ?? body;
  const expectedVersionNumber =
    typeof body.expectedVersionNumber === "number" ? body.expectedVersionNumber : undefined;

  const campaign = await campaignsService.updateCampaignDraft(actor, id, payload, expectedVersionNumber);
  return ok(campaign);
});

// DELETE /api/v1/admin/cms/campaigns/[id] (delete or archive)
export const DELETE = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const result = await campaignsService.deleteCampaign(actor, id);
  return ok(result);
});

