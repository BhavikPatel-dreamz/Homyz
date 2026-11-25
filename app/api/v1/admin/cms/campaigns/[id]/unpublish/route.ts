import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

// POST /api/v1/admin/cms/campaigns/[id]/unpublish
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_UNPUBLISH);
  const { id } = await params;
  const campaign = await campaignsService.unpublishCampaign(actor, id);
  return ok(campaign);
});

