import { requirePageRole } from "@/lib/permissions/page-guards";
import { Role, ListingStatus, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { adminAnalyticsOverviewService } from "@/services/admin-analytics/overview.service";
import { revenueAnalyticsService } from "@/services/admin-analytics/revenue.service";
import { occupancyAnalyticsService } from "@/services/admin-analytics/occupancy.service";
import { operationsAnalyticsService } from "@/services/admin-analytics/operations.service";
import { AdminAnalyticsHubClient, type TabKey } from "@/components/admin/analytics/admin-analytics-hub-client";
import type { AnalyticsFilterInput } from "@/services/admin-analytics/analytics-contracts";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Analytics & Reports | Homyz Admin",
  description: "Executive marketplace reporting across revenue cash flow, hospitality occupancy, ADR/RevPAR, and support operations.",
};

export default async function AdminAnalyticsPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requirePageRole([Role.ADMIN]);

  const searchParams = props.searchParams ? await props.searchParams : {};
  if (searchParams.tab === "pricing") {
    const retainedParams = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) {
      if (key === "tab" || value === undefined) continue;
      for (const entry of Array.isArray(value) ? value : [value]) retainedParams.append(key, entry);
    }
    redirect(retainedParams.size ? `/admin/analytics?${retainedParams}` : "/admin/analytics");
  }

  const period = typeof searchParams.period === "string" ? searchParams.period : "30d";
  const startDate = typeof searchParams.startDate === "string" ? searchParams.startDate : undefined;
  const endDate = typeof searchParams.endDate === "string" ? searchParams.endDate : undefined;
  const comparisonMode = typeof searchParams.comparison === "string" ? (searchParams.comparison as any) : undefined;
  const listingId = typeof searchParams.listingId === "string" ? searchParams.listingId : undefined;
  const hostId = typeof searchParams.hostId === "string" ? searchParams.hostId : undefined;
  const city = typeof searchParams.city === "string" ? searchParams.city : undefined;
  const currency = typeof searchParams.currency === "string" ? searchParams.currency : undefined;
  const initialTab: TabKey = typeof searchParams.tab === "string" ? (searchParams.tab as TabKey) : "overview";

  const filterInput: AnalyticsFilterInput = {
    period: (period as any) || "30d",
    startDate,
    endDate,
    comparisonMode,
    listingId,
    hostId,
    city,
    currency,
  };

  // 1. Fetch metadata and options in parallel
  const listingWhere: any = { status: ListingStatus.ACTIVE, deletedAt: null };
  if (city) {
    listingWhere.city = { contains: city, mode: "insensitive" };
  }

  const [listings, hosts, cityRecords] = await Promise.all([
    prisma.listing.findMany({
      where: listingWhere,
      select: { id: true, title: true, city: true, hostId: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.user.findMany({
      where: { role: Role.HOST, status: UserStatus.ACTIVE },
      select: { id: true, name: true, email: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.listing.findMany({
      where: { status: ListingStatus.ACTIVE, deletedAt: null, city: { not: null } },
      select: { city: true },
      distinct: ["city"],
    }),
  ]);

  const cities = cityRecords
    .map((c) => c.city)
    .filter((c): c is string => Boolean(c && c.trim()))
    .sort();

  const filterOptions = {
    listings,
    hosts,
    cities,
    currencies: ["SAR", "USD", "EUR"],
  };

  // 2. Optimized Active-Tab-Only SSR Data Fetching (Zero duplicate database calls)
  let overviewRes: any = null;
  let revenueRes: any = null;
  let occupancyRes: any = null;
  let operationsRes: any = null;

  if (initialTab === "overview") {
    const [r, o, op] = await Promise.all([
      revenueAnalyticsService.getRevenueAnalytics(filterInput),
      occupancyAnalyticsService.getOccupancyAnalytics(filterInput),
      operationsAnalyticsService.getOperationsAnalytics(filterInput),
    ]);
    revenueRes = r;
    occupancyRes = o;
    operationsRes = op;
    overviewRes = await adminAnalyticsOverviewService.getUnifiedOverview(filterInput, {
      revRes: r,
      occRes: o,
      opsRes: op,
    });
  } else if (initialTab === "revenue") {
    revenueRes = await revenueAnalyticsService.getRevenueAnalytics(filterInput);
  } else if (initialTab === "occupancy") {
    occupancyRes = await occupancyAnalyticsService.getOccupancyAnalytics(filterInput);
  } else if (initialTab === "operations") {
    operationsRes = await operationsAnalyticsService.getOperationsAnalytics(filterInput);
  }
  // If initialTab === "reports" or "forecast", we avoid slow SSR queries and load immediately

  return (
    <AdminAnalyticsHubClient
      initialOverview={overviewRes}
      initialRevenue={revenueRes}
      initialOccupancy={occupancyRes}
      initialOperations={operationsRes}
      initialFilterOptions={filterOptions}
      initialTab={initialTab}
      initialPeriod={period}
      initialStartDate={startDate}
      initialEndDate={endDate}
      initialComparison={comparisonMode}
      initialCurrency={currency}
      initialCity={city}
      initialListingId={listingId}
    />
  );
}
