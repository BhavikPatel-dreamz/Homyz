import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { rewardsConfigUpdateSchema } from "@/lib/rewards/rewards-config";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.LOYALTY_OVERVIEW_VIEW);
  return ok(await homyzRewardsService.getConfig());
});

export const PUT = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.LOYALTY_TIERS_MANAGE);
  const input = rewardsConfigUpdateSchema.parse(await req.json());
  return ok(await homyzRewardsService.updateConfig(actor, input));
});

