import { RewardsAdminClient } from "@/components/admin/rewards/rewards-admin-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const metadata = {
  title: "Homyz Rewards | Admin",
};

export default async function AdminRewardsPage() {
  await requirePagePermission(PERMISSIONS.LOYALTY_OVERVIEW_VIEW, "/admin");
  return <RewardsAdminClient />;
}

