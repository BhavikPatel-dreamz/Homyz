"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";

interface ReportingNavItem {
  id: string;
  label: string;
  href: string;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: ReportingNavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/host/dashboard",
    match: (p) => p === "/host/dashboard" || p.startsWith("/host/dashboard/"),
  },
  {
    id: "earnings",
    label: "Earnings",
    href: "/host/earnings",
    match: (p) =>
      p === "/host/earnings" ||
      p.startsWith("/host/earnings/upcoming") ||
      p.startsWith("/host/earnings/paid"),
  },
  {
    id: "reports",
    label: "Reports",
    href: "/host/earnings/reports",
    match: (p) => p.startsWith("/host/earnings/reports"),
  },
  {
    id: "transactions",
    label: "Transactions",
    href: "/host/earnings/transactions",
    match: (p) => p.startsWith("/host/earnings/transactions"),
  },
  {
    id: "analytics",
    label: "Advanced Analytics",
    href: "/host/earnings/analytics",
    match: (p) => p.startsWith("/host/earnings/analytics"),
  },
  {
    id: "insights",
    label: "Insights",
    href: "/host/insights",
    match: (p) => p === "/host/insights" || p.startsWith("/host/insights/"),
  },
  {
    id: "operations",
    label: "Operations",
    href: "/host/operations",
    match: (p) => p === "/host/operations" || p.startsWith("/host/operations/"),
  },
];

export interface HostReportingNavProps {
  activeSection?: string;
  listingId?: string | null;
  period?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  currency?: string | null;
  hasAdvancedEarnings?: boolean;
  hasOperations?: boolean;
  contextOverride?: {
    propertyId?: string | null;
    period?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    currency?: string | null;
  };
  className?: string;
}

/**
 * Consistent secondary navigation bar across all Host Reporting surfaces.
 * Preserves property, reporting-period, and currency parameters across views.
 */
export function HostReportingNav({
  activeSection,
  listingId,
  period: directPeriod,
  startDate: directStartDate,
  endDate: directEndDate,
  currency: directCurrency,
  hasAdvancedEarnings = true,
  hasOperations = true,
  contextOverride,
  className = "",
}: HostReportingNavProps) {
  const pathname = usePathname() || "";
  const searchParams = useSearchParams();

  const preservedQuery = useMemo(() => {
    const next = new URLSearchParams();
    const propertyId =
      contextOverride?.propertyId !== undefined
        ? contextOverride.propertyId
        : listingId !== undefined
          ? listingId
          : searchParams.get("propertyId") || searchParams.get("listingId");
    const period =
      contextOverride?.period !== undefined
        ? contextOverride.period
        : directPeriod !== undefined
          ? directPeriod
          : searchParams.get("period");
    const startDate =
      contextOverride?.startDate !== undefined
        ? contextOverride.startDate
        : directStartDate !== undefined
          ? directStartDate
          : searchParams.get("startDate");
    const endDate =
      contextOverride?.endDate !== undefined
        ? contextOverride.endDate
        : directEndDate !== undefined
          ? directEndDate
          : searchParams.get("endDate");
    const currency =
      contextOverride?.currency !== undefined
        ? contextOverride.currency
        : directCurrency !== undefined
          ? directCurrency
          : searchParams.get("currency");

    if (propertyId) next.set("propertyId", propertyId);
    if (period) next.set("period", period);
    if (startDate) next.set("startDate", startDate);
    if (endDate) next.set("endDate", endDate);
    if (currency) next.set("currency", currency);

    return next.toString();
  }, [contextOverride, directCurrency, directEndDate, directPeriod, directStartDate, listingId, searchParams]);

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.id === "analytics" && !hasAdvancedEarnings) return false;
    if (item.id === "operations" && !hasOperations) return false;
    return true;
  });

  return (
    <nav
      aria-label="Host reporting navigation"
      className={`scrollbar-none mb-5 overflow-x-auto ${className}`}
    >
      <div className="inline-flex min-w-max items-center gap-1 rounded-full border border-zinc-200/80 bg-white p-1">
        {visibleItems.map((item) => {
          const isActive = activeSection ? activeSection === item.id : item.match(pathname);
          const targetHref = preservedQuery ? `${item.href}?${preservedQuery}` : item.href;
          return (
            <Link
              key={item.id}
              href={targetHref}
              aria-current={isActive ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1F1F] sm:text-sm ${
                isActive
                  ? "bg-[#1F1F1F] text-white"
                  : "text-[#727272] hover:bg-zinc-100 hover:text-[#1F1F1F]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
