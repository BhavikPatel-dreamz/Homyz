import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// GET /api/v1/host/campaign-invitations/[id]
// Validates access and resolves deep-linked campaign/invitation details for the authenticated Host.
export const GET = apiHandler(async (req, { params }) => {
  const actor = await requireApiRole(req, [Role.HOST]);
  const { id } = await params;

  const resolution = await campaignEligibilityService.resolveHostCampaignInvitation(actor.id, id);

  return ok(resolution);
});

