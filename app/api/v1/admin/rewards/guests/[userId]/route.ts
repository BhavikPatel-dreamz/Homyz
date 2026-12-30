import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homyzRewardsService } from "@/services/homyz-rewards.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ userId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.LOYALTY_POINTS_VIEW);
  const { userId } = await params;
  return ok(await homyzRewardsService.getGuestProfile(userId));
});

