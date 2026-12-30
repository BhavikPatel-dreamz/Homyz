import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.LOYALTY_HISTORY_VIEW);
  const sp = req.nextUrl.searchParams;
  return ok(
    await homyzRewardsService.listTransactions({
      q: sp.get("q") ?? undefined,
      userId: sp.get("userId") ?? undefined,
      type: sp.get("type") ?? undefined,
      startDate: sp.get("startDate") ?? undefined,
      endDate: sp.get("endDate") ?? undefined,
      page: Number(sp.get("page") || 1),
      limit: Number(sp.get("limit") || 25),
    }),
  );
});

