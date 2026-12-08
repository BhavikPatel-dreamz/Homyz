import { AdminSupportManagement } from "@/components/admin/support/admin-support-management";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { supportAnalyticsService, type SupportAnalyticsQuery } from "@/services/support-analytics.service";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePagePermission(PERMISSIONS.DISPUTES_VIEW);
  const raw = await searchParams;
  const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const requestedView = single(raw.view) || single(raw.tab);
  const initialTab = requestedView === "analytics" ? "analytics" : "cases";

  const analyticsFilters = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  ) as SupportAnalyticsQuery;

  const initialAnalytics = initialTab === "analytics"
    ? await supportAnalyticsService.getSupportAnalytics(actor, analyticsFilters)
    : null;

  return (
    <AdminSupportManagement
      initialTab={initialTab}
      initialAnalytics={initialAnalytics}
      initialAnalyticsFilters={analyticsFilters}
    />
  );
}
