import { apiHandler } from "@/lib/api/handler";
import { created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

// POST /api/v1/admin/cms/campaigns/[id]/duplicate
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  const { id } = await params;
  const campaign = await campaignsService.duplicateCampaign(actor, id);
  return created(campaign);
});

