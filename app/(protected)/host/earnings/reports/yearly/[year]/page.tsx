import React from "react";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostReportingService } from "@/services/host-reporting.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { HostYearlyReportClient } from "./host-yearly-report-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostYearlyReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ year: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const [{ year: rawYear }, urlParams] = await Promise.all([params, searchParams]);

  const year = parseInt(rawYear, 10);
  const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const listingId = single(urlParams.propertyId) || single(urlParams.listingId);
  const currency = single(urlParams.currency);

  const initialData = await hostReportingService.getYearlyReport(actor.id, year, {
    listingId,
    currency,
  });

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostYearlyReportClient initialData={initialData} />
        </Container>
      </main>
    </div>
  );
}

