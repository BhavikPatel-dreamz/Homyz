import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { hostReferralService } from "@/services/host-referral.service";

// Records an externally approved settlement; it never initiates a payout.
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.REFERRALS_REVIEW);
  const { id } = await params;
  return ok(await hostReferralService.review(actor, id, "MARK_PAID"));
});
