import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.LOYALTY_POINTS_VIEW);
  const sp = req.nextUrl.searchParams;
  return ok(
    await homyzRewardsService.listGuests({
      q: sp.get("q") ?? undefined,
      tier: sp.get("tier") ?? undefined,
      page: Number(sp.get("page") || 1),
      limit: Number(sp.get("limit") || 20),
    }),
  );
});

