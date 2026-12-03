import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostReportingService } from "@/services/host-reporting.service";
import { EarningsReportsPageClient } from "./earnings-reports-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface EarningsReportsSettingsPageProps {
  searchParams?: Promise<{
    year?: string;
    propertyId?: string;
    listingId?: string;
    currency?: string;
  }>;
}

export default async function EarningsReportsSettingsPage({
  searchParams,
}: EarningsReportsSettingsPageProps) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const resolvedSearchParams = searchParams ? await searchParams : {};

  const yearNum = resolvedSearchParams.year
    ? parseInt(resolvedSearchParams.year, 10)
    : undefined;
  const listingId = resolvedSearchParams.propertyId || resolvedSearchParams.listingId;
  const currency = resolvedSearchParams.currency;

  const initialData = await hostReportingService.getReportsLanding(actor.id, {
    year: !isNaN(Number(yearNum)) ? yearNum : undefined,
    listingId: listingId || undefined,
    currency: currency || undefined,
  });

  return <EarningsReportsPageClient initialData={initialData} hostId={actor.id} />;
}
