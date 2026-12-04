import { Role } from "@/generated/prisma/enums";
import { Container } from "@/components/ui";
import { HostHeader } from "@/components/host/host-header";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { getHostDashboardEntitlements } from "@/lib/entitlements/host-dashboard";
import { forbidden } from "next/navigation";
import { hostOperationalRecordsService } from "@/services/host-operational-records.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { HostOperationsClient } from "./host-operations-client";

export const dynamic = "force-dynamic";

export default async function HostOperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  if (!(await getHostDashboardEntitlements(actor)).features.OPERATIONS_AND_PROFITABILITY) {
    forbidden();
  }

  const params = await searchParams;
  const single = (val: string | string[] | undefined) => (Array.isArray(val) ? val[0] : val);
  const selectedListingId = single(params.propertyId) || single(params.listingId);
  const currency = single(params.currency) || "SAR";
  const period = single(params.period) || undefined;
  const startDate = single(params.startDate) || undefined;
  const endDate = single(params.endDate) || undefined;

  const data = await hostOperationalRecordsService.overview(actor, {
    listingId: selectedListingId,
    currency,
    period,
    startDate,
    endDate,
  });

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostOperationsClient
            initialData={data}
            initialListingId={selectedListingId || ""}
            initialCurrency={currency}
          />
        </Container>
      </main>
    </div>
  );
}
