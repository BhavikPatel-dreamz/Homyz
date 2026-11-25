import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

// POST /api/v1/admin/cms/campaigns/[id]/publish
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
  const { id } = await params;

  let body: Record<string, unknown> | null = null;
  try {
    body = await req.json();
  } catch {
    // Body is optional if publishing the existing draft
  }

  if (body && (body.payload || body.campaignName)) {
    const payload = body.payload ?? body;
    const expectedVersionNumber =
      typeof body.expectedVersionNumber === "number" ? body.expectedVersionNumber : undefined;
    const campaign = await campaignsService.saveAndPublishCampaign(
      actor,
      id,
      payload,
      expectedVersionNumber
    );
    return ok(campaign);
  }

  const campaign = await campaignsService.publishCampaign(actor, id);
  return ok(campaign);
});

