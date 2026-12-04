import React from "react";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { getHostDashboardEntitlements } from "@/lib/entitlements/host-dashboard";
import { hostListingPerformanceService } from "@/services/host-listing-performance.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { HostListingPerformanceClient, HostListingPerformanceEmpty } from "./host-listing-performance-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostListingPerformancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const entitlements = await getHostDashboardEntitlements(actor);
  const params = await searchParams;
  const single = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const data = await hostListingPerformanceService.getListingPerformance(actor, {
    listingId: single(params.propertyId) || single(params.listingId),
    checkIn: single(params.checkIn),
    checkOut: single(params.checkOut),
    guests: Number(single(params.guests)) || undefined,
    includeAdvancedComparisons: entitlements.features.ADVANCED_PROPERTY_COMPARISON,
  });

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          {data ? <HostListingPerformanceClient initialData={data} /> : <HostListingPerformanceEmpty />}
        </Container>
      </main>
    </div>
  );
}
