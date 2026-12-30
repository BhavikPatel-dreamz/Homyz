import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

const processSchema = z.object({
  action: z.enum(["credit_eligible", "expire_inactive"]),
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.LOYALTY_POINTS_ADJUST);
  const { action } = processSchema.parse(await req.json());
  if (action === "credit_eligible") {
    return ok(await homyzRewardsService.creditEligibleBookings(actor));
  }
  return ok(await homyzRewardsService.expireInactivePoints(actor));
});

