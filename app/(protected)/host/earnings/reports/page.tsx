import React from "react";
import { cookies } from "next/headers";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostReportingService } from "@/services/host-reporting.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { HostEarningsReportsClient } from "./host-earnings-reports-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostEarningsReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const params = await searchParams;
  const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const rawYear = single(params.year);
  const year = rawYear ? parseInt(rawYear, 10) : undefined;
  const listingId = single(params.propertyId) || single(params.listingId);
  const cookieStore = await cookies();
  const displayCurrency = cookieStore.get("homyz_display_currency")?.value;
  const currency = single(params.currency) || displayCurrency || "SAR";

  const initialData = await hostReportingService.getReportsLanding(actor.id, {
    year: Number.isInteger(year) ? year : undefined,
    listingId,
    currency,
  });

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostEarningsReportsClient initialData={initialData} />
        </Container>
      </main>
    </div>
  );
}

