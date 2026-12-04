import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { HostKpiOverview } from "@/components/host/dashboard/host-kpi-overview";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { getHostDashboardData } from "@/services/host-dashboard.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS } from "@/components/host/dashboard/host-reporting-layout";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Financial and performance reporting is intentionally separate from the
 * operational Today workspace (arrivals, stays, and reservation actions). */
export default async function HostDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const params = await searchParams;
  const single = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const initialStartDate = single(params.startDate);
  const initialEndDate = single(params.endDate);
  const dashboardData = await getHostDashboardData(actor, {
    listingId: single(params.propertyId) || single(params.listingId),
    period: single(params.period),
    startDate: initialStartDate,
    endDate: initialEndDate,
    currency: single(params.currency),
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f6] pb-0 font-sans text-[#1F1F1F] selection:bg-[#FCDF9C]">
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostKpiOverview
            initialData={dashboardData}
            appliedPropertyId={single(params.propertyId) || single(params.listingId)}
            initialStartDate={initialStartDate}
            initialEndDate={initialEndDate}
          />
        </Container>
      </main>
    </div>
  );
}
