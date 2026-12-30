import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

const reverseSchema = z.object({
  entryId: z.string().min(1),
  reason: z.string().trim().min(5).max(500),
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.LOYALTY_POINTS_ADJUST);
  const input = reverseSchema.parse(await req.json());
  return ok(await homyzRewardsService.reverseTransaction(actor, input));
});

