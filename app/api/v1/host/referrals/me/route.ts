import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/permissions/guards";
import { hostReferralService } from "@/services/host-referral.service";

export const GET = apiHandler(async (req) => {
  const actor = await requireApiAuth(req);
  const referral = await hostReferralService.getDashboard(actor.id);
  return ok({
    ...referral,
    referralUrl: new URL(`/host-ref/${referral.referralCode}`, req.nextUrl.origin).toString(),
  });
});
