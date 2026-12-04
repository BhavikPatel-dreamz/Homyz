import React from "react";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostGuestInsightsService } from "@/services/host-guest-insights.service";
import type { DateRangePreset } from "@/lib/dashboard/reporting-filter";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { HostCheckInEngagementClient } from "./host-checkin-engagement-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostCheckInEngagementPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const sp = await searchParams;

  const single = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const propertyId = single(sp.propertyId) || single(sp.listingId);
  const period = single(sp.period) as DateRangePreset | undefined;
  const startDate = single(sp.startDate);
  const endDate = single(sp.endDate);

  const initialData = await hostGuestInsightsService.getGuestInsightsOverview(actor, {
    propertyId,
    period,
    startDate,
    endDate,
  });

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostCheckInEngagementClient initialData={initialData} />
        </Container>
      </main>
    </div>
  );
}

