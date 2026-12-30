import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireAuth } from "@/lib/permissions/guards";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

export const GET = apiHandler(async (req) => {
  const actor = await requireAuth(req);
  const profile = await homyzRewardsService.getGuestProfile(actor.id);
  return ok(profile);
});

