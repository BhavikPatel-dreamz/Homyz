import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// GET /api/v1/admin/cms/campaigns/[id]/participation
export const GET = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  return ok(await campaignEligibilityService.getCampaignParticipationDetails(id));
});
