import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

const adjustSchema = z.object({
  userId: z.string().min(1),
  delta: z.number().int().refine((n) => n !== 0, "Adjustment must be non-zero"),
  reason: z.string().trim().min(5).max(500),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.LOYALTY_POINTS_ADJUST);
  const input = adjustSchema.parse(await req.json());
  return ok(await homyzRewardsService.adjustPoints(actor, input));
});

