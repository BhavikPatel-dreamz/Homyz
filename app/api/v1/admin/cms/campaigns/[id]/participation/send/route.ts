import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { invalidateCmsCache, invalidateHomepagePropertySectionsCache } from "@/lib/cms/cache";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// POST /api/v1/admin/cms/campaigns/[id]/participation/send
export const POST = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  let body: { hostIds?: unknown; resend?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // Sending all pending invitations does not require a request body.
  }
  const hostIds = Array.isArray(body.hostIds)
    ? body.hostIds.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : undefined;
  const result = await campaignEligibilityService.syncCampaignHostInvitations({
    campaignId: id,
    hostIds,
    resend: body.resend === true,
  });
  await Promise.all([
    invalidateCmsCache("PROMOTIONAL_CAMPAIGN"),
    invalidateHomepagePropertySectionsCache(),
  ]);
  return ok(result);
});
