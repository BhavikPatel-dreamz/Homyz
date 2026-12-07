import { HostReferralRewardStatus } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { buildPagination, parsePagination } from "@/lib/api/pagination";
import { paginated } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { hostReferralService } from "@/services/host-referral.service";

const STATUSES = new Set(Object.values(HostReferralRewardStatus));

// GET /api/v1/admin/host-referrals — separate review queue for host referrals.
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.REFERRALS_VIEW);
  const { page, limit, skip, take } = parsePagination(req.nextUrl.searchParams);
  const value = req.nextUrl.searchParams.get("status");
  const rewardStatus = value && STATUSES.has(value as HostReferralRewardStatus)
    ? value as HostReferralRewardStatus
    : undefined;
  const { items, total } = await hostReferralService.list({
    skip,
    take,
    rewardStatus,
    search: req.nextUrl.searchParams.get("search") || undefined,
  });
  return paginated(items, buildPagination(page, limit, total));
});
