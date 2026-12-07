import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { hostReferralService } from "@/services/host-referral.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.REFERRALS_REVIEW);
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  return ok(await hostReferralService.review(actor, id, "REJECT", typeof body.reason === "string" ? body.reason : undefined));
});
