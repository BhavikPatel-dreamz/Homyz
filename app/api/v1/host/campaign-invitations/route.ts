import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// GET /api/v1/host/campaign-invitations
export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.HOST]);

  const invitations = await campaignEligibilityService.getHostCampaignInvitations(actor.id);

  return ok(invitations);
});
