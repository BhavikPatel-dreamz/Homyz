"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";

type DisputeRow = {
  id: string;
  caseReference: string;
  category: string;
  status: string;
  disputeWorkflowStatus: string;
  responseRequired: boolean;
  reporterRole: string;
  createdAt: string;
  updatedAt: string;
  listing: {
    id: string;
    title: string;
    photos?: string[];
    city?: string | null;
    country?: string | null;
  };
  booking: {
    id: string;
    startDate?: string | null;
    endDate?: string | null;
    status?: string | null;
    totalPrice?: number | null;
    currency?: string | null;
  } | null;
};

type Props = {
  data: {
    disputes: DisputeRow[];
    summary: { totalCases: number; responseRequired: number; underReview: number; resolved: number };
    pagination: { page: number; totalPages: number; total: number };
  };
  listings: { id: string; title: string }[];
};

const tabs = [
  ["all", "host_res_center_tab_all", "All Disputes"],
  ["response_required", "host_res_center_tab_response_req", "Response Required"],
  ["open", "host_res_center_tab_open", "Under Review"],
  ["resolved", "host_res_center_tab_resolved", "Resolved & Closed"],
] as const;

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(value));
  } catch {
    return value;
  }
}

function formatCategory(category: string) {
  return category
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildQuery(params: URLSearchParams, patch: Record<string, string | undefined>) {
  const next = new URLSearchParams(params.toString());
  for (const [key, value] of Object.entries(patch)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  next.delete("page");
  return next.toString();
}

export function HostResolutionCenterClient({ data, listings }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const activeTab = searchParams.get("tab") || "all";

  useEffect(() => {
    const current = searchParams.get("search") || "";
    if (search === current) return;
    const timeout = window.setTimeout(
      () => router.replace(`${pathname}?${buildQuery(searchParams, { search })}`),
      350,
    );
    return () => window.clearTimeout(timeout);
  }, [search, searchParams, router, pathname]);

  const navigate = (patch: Record<string, string | undefined>) => {
    const query = buildQuery(searchParams, patch);
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  const hasActiveFilters = Boolean(
    searchParams.get("search") ||
    searchParams.get("propertyId") ||
    searchParams.get("status") ||
    searchParams.get("startDate") ||
    searchParams.get("endDate") ||
    searchParams.get("tab"),
  );

  return (
    <div className="w-full space-y-8 font-sans text-[#1F1F1F]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-[#727272]">
              {t("host_res_center_breadcrumb_ops", "Host Operations")}
            </span>
            <span className="text-zinc-300">/</span>
            <span className="text-sm sm:text-sm text-[#727272]">{t("host_res_center_title", "Resolution Center")}</span>
          </div>
          <h1 className="mt-1.5">
            {t("host_res_center_title", "Help & Resolution Center")}
          </h1>
          <p className="mt-1.5 text-sm text-[#727272] max-w-2xl leading-relaxed">
            {t("host_res_center_desc", "Manage support requests, booking issues, guest complaints, and resolutions in one place.")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/host/support"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-5 text-sm font-medium text-white hover:bg-black transition-colors"
          >
            {t("host_res_center_help_link", "Help & Resolution Center")}
          </Link>
          <Link
            href="/host/support?view=direct"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-[#1F1F1F] hover:border-zinc-900"
          >
            {t("host_res_center_direct_link", "Direct resolutions")}
          </Link>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:rounded-[20px] rounded-lg  border border-zinc-200 bg-white p-5 sm:p-6 shadow-xs">
          <span className="text-sm font-medium text-[#727272]">
            {t("host_res_center_kpi_total", "Total Disputes")}
          </span>
          <p className="mt-2 text-3xl sm:text-4xl font-medium text-[#1F1F1F]">
            {data.summary.totalCases.toLocaleString()}
          </p>
        </div>

        <div className="sm:rounded-[20px] rounded-lg border border-amber-300 bg-amber-50/70 p-5 sm:p-6 shadow-xs">
          <span className="text-sm font-medium text-amber-900">
            {t("host_res_center_kpi_response_req", "Response Required")}
          </span>
          <p className="mt-2 text-3xl sm:text-4xl font-medium text-amber-900">
            {data.summary.responseRequired.toLocaleString()}
          </p>
        </div>

        <div className="sm:rounded-[20px] rounded-lg border border-blue-200 bg-blue-50/70 p-5 sm:p-6 shadow-xs">
          <span className="text-sm font-medium text-blue-900">
            {t("host_res_center_kpi_under_review", "Under Review")}
          </span>
          <p className="mt-2 text-3xl sm:text-4xl font-medium text-blue-900">
            {data.summary.underReview.toLocaleString()}
          </p>
        </div>

        <div className="sm:rounded-[20px] rounded-lg border border-emerald-200 bg-emerald-50/70 p-5 sm:p-6 shadow-xs">
          <span className="text-sm font-medium text-emerald-900">
            {t("host_res_center_kpi_resolved", "Resolved")}
          </span>
          <p className="mt-2 text-3xl sm:text-4xl font-medium text-emerald-900">
            {data.summary.resolved.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-none">
        {tabs.map(([id, key, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate({ tab: id === "all" ? undefined : id })}
            className={`min-h-11 shrink-0 rounded-full px-5 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${activeTab === id
              ? "bg-[#1F1F1F] text-white shadow-xs"
              : "border border-zinc-200 bg-white text-[#555] hover:border-zinc-400 hover:text-[#1F1F1F]"
              }`}
          >
            {t(key, label)}
          </button>
        ))}
      </div>

      {/* Filter Controls Panel */}
      <div className="grid gap-3.5 sm:rounded-[20px] rounded-[10px] border border-zinc-200 bg-zinc-50/80 p-5 md:grid-cols-6 text-sm">
        <label className="md:col-span-2">
          <span className="sr-only">
            {t("host_res_center_search_sr", "Search disputes")}
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              "host_res_center_search_placeholder",
              "Search case #, booking #, or property title..."
            )}
            className="min-h-11 w-full rounded-full border border-zinc-300 bg-white px-4 text-sm outline-none focus:border-zinc-900"
          />
        </label>

        <div className="relative">
          <label htmlFor="filter-property-select" className="sr-only">
            {t("host_res_center_filter_property_sr", "Filter by property")}
          </label>
          <select
            id="filter-property-select"
            value={searchParams.get("propertyId") || ""}
            onChange={(e) =>
              navigate({ propertyId: e.target.value || undefined })
            }
            className="min-h-11 w-full appearance-none rounded-full border border-zinc-300 bg-white pl-3.5 pr-10 text-sm text-[#1F1F1F] outline-none transition focus:border-zinc-900 cursor-pointer"
          >
            <option value="">
              {t("host_res_center_all_properties", "All Properties")}
            </option>
            {listings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.title}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#1F1F1F]">
            <svg
              className="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>

        <div className="relative">
          <label htmlFor="filter-status-select" className="sr-only">
            {t("host_res_center_filter_status_sr", "Filter by status")}
          </label>
          <select
            id="filter-status-select"
            value={searchParams.get("status") || ""}
            onChange={(e) =>
              navigate({ status: e.target.value || undefined })
            }
            className="min-h-11 w-full appearance-none rounded-full border border-zinc-300 bg-white pl-3.5 pr-10 text-sm text-[#1F1F1F] outline-none transition focus:border-zinc-900 cursor-pointer"
          >
            <option value="">
              {t("host_res_center_all_statuses", "All Statuses")}
            </option>
            <option value="PENDING">
              {t("host_res_center_status_open", "Open")}
            </option>
            <option value="CONFIRMED">
              {t("host_res_center_status_under_review", "Under Review")}
            </option>
            <option value="RESOLVED">
              {t("host_res_center_status_resolved", "Resolved")}
            </option>
          </select>
          <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#1F1F1F]">
            <svg
              className="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>
      </div>


      {/* Disputes List */}
      {data.disputes.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-zinc-300 bg-zinc-50 px-6 py-20 text-center text-sm text-[#727272] space-y-3">
          <p className="font-medium text-base sm:text-lg text-[#1F1F1F]">{t("host_res_center_empty_title", "No dispute cases found")}</p>
          <p className="max-w-md mx-auto text-xs sm:text-sm">{t("host_res_center_empty_desc", "There are no cases matching the selected filter criteria.")}</p>
          {hasActiveFilters && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => router.push(pathname)}
                className="rounded-full border border-zinc-300 bg-white px-5 py-2 text-sm font-medium text-[#1F1F1F] hover:bg-zinc-100 cursor-pointer"
              >
                {t("host_res_center_btn_clear_filters", "Clear All Filters")}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden sm:rounded-[20px] rounded-lg border border-zinc-200 bg-white shadow-xs">
          <div className="divide-y divide-zinc-100">
            {data.disputes.map((dispute) => {
              const isResolved = dispute.status === "RESOLVED" || dispute.disputeWorkflowStatus === "RESOLVED";
              const isClosed = dispute.disputeWorkflowStatus === "CLOSED";
              const isOpen = !isResolved && !isClosed;

              const statusBadge = (
                <span
                  className={`rounded-full px-2.5 sm:px-3 py-0.5 text-xs font-normal whitespace-nowrap ${
                    isResolved
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                      : isClosed
                        ? "bg-zinc-100 text-zinc-700 border border-zinc-200"
                        : dispute.disputeWorkflowStatus === "UNDER_REVIEW"
                          ? "bg-blue-100 text-blue-800 border border-blue-200"
                          : "bg-amber-100 text-amber-800 border border-amber-200"
                  }`}
                >
                  {isResolved
                    ? "Resolved"
                    : isClosed
                      ? "Closed"
                      : dispute.disputeWorkflowStatus.replaceAll("_", " ")}
                </span>
              );

              const responseRequiredBadge = isOpen && dispute.responseRequired ? (
                <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 sm:px-3 py-0.5 text-xs font-normal text-amber-900 shadow-2xs whitespace-nowrap">
                  Response Required
                </span>
              ) : null;

              const reporterBadge = (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-normal text-zinc-600 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-zinc-400" />
                  Reported by {dispute.reporterRole.toLowerCase()}
                </span>
              );

              return (
                <div
                  key={dispute.id}
                  className="flex flex-col gap-3.5 p-4 sm:p-6 md:p-7 md:flex-row md:items-center md:justify-between md:gap-5 hover:bg-zinc-50/70 transition-colors"
                >
                  {/* Top Row on Mobile: Case Ref & Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
                    <span className="text-xs font-medium text-[#727272]">
                      #{dispute.caseReference}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {statusBadge}
                      {responseRequiredBadge}
                    </div>
                  </div>

                  {/* Main Content Block */}
                  <div className="flex items-start gap-3.5 sm:gap-5 min-w-0">
                    {/* Property Thumbnail */}
                    <div className="relative size-20 sm:size-24 shrink-0 overflow-hidden rounded-xl md:rounded-2xl border border-zinc-200/80 bg-zinc-100">
                      {dispute.listing.photos?.[0] ? (
                        <img
                          src={dispute.listing.photos[0]}
                          alt={dispute.listing.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-400">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                            <polyline points="9 22 9 12 15 12 15 22" />
                          </svg>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                      {/* Badges Line (Desktop only) */}
                      <div className="hidden md:flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-medium text-[#727272]">
                          #{dispute.caseReference}
                        </span>

                        {/* Status Badge */}
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-normal ${isResolved
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : isClosed
                              ? "bg-zinc-100 text-zinc-700 border border-zinc-200"
                              : dispute.disputeWorkflowStatus === "UNDER_REVIEW"
                                ? "bg-blue-100 text-blue-800 border border-blue-200"
                                : "bg-amber-100 text-amber-800 border border-amber-200"
                            }`}
                        >
                          {isResolved
                            ? t("host_res_center_status_resolved", "Resolved")
                            : isClosed
                              ? t("host_res_center_status_closed", "Closed")
                              : dispute.disputeWorkflowStatus === "UNDER_REVIEW"
                                ? t("host_res_center_status_under_review", "Under Review")
                                : dispute.disputeWorkflowStatus.replaceAll("_", " ")}
                        </span>

                        {/* Response Required Badge - only when genuinely open */}
                        {isOpen && dispute.responseRequired && (
                          <span className="rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 text-xs font-medium text-amber-900 shadow-2xs">
                            {t("host_res_center_badge_response_req", "Response Required")}
                          </span>
                        )}

                        {/* Reporter Badge */}
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">
                          <span className="size-1.5 rounded-full bg-zinc-400" />
                          {t("host_res_center_reported_by", { role: dispute.reporterRole.toLowerCase() }, `Reported by ${dispute.reporterRole.toLowerCase()}`)}
                        </span>
                      </div>

                      {/* Property Title & City */}
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <p className="truncate text-base font-medium text-[#1F1F1F]">
                          {dispute.listing.title}
                        </p>
                        {dispute.listing.city && (
                          <span className="shrink-0 text-xs sm:text-sm text-zinc-500 font-normal">
                            · {dispute.listing.city}
                          </span>
                        )}
                      </div>

                      {/* Category & Reporter (Mobile) */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-xs rounded-md bg-[#DDDDDE] px-2 py-0.5 text-[#1f1f1f] font-normal">
                          {formatCategory(dispute.category)}
                        </span>
                        <div className="md:hidden">
                          {reporterBadge}
                        </div>
                      </div>

                      {/* Booking reference */}
                      {dispute.booking?.id && (
                        <div className="text-xs font-normal text-[#727272]">
                          <Link
                            href={`/host/bookings/${dispute.booking.id}`}
                            className="hover:text-black hover:underline"
                          >
                            Booking: {" "}
                            <span className="text-zinc-800 font-medium">
                              #{dispute.booking.id.slice(0, 10)}
                            </span>
                          </Link>

                        {
                          dispute.booking?.startDate && dispute.booking?.endDate && (
                            <span className="text-zinc-500">
                              {t("host_res_center_stay_label", { start: formatDate(dispute.booking.startDate), end: formatDate(dispute.booking.endDate) }, `Stay: ${formatDate(dispute.booking.startDate)} – ${formatDate(dispute.booking.endDate)}`)}
                            </span>
                          )
                        }

                        <span className="text-zinc-400 hidden sm:inline">·</span>
                        <span>{t("host_res_center_filed_label", { date: formatDate(dispute.createdAt) }, `Filed: ${formatDate(dispute.createdAt)}`)}</span>
                        <span className="text-zinc-400 hidden sm:inline">·</span>
                        <span>{t("host_res_center_updated_label", { date: formatDate(dispute.updatedAt) }, `Updated: ${formatDate(dispute.updatedAt)}`)}</span>
                      </div>
                      )}
                    </div >
                  </div >

                  {/* Mobile Dates Section (Stay, Filed, Updated) */}
                  <div className="flex flex-col gap-1 border-t border-zinc-100 pt-2.5 text-xs font-normal text-[#727272] md:hidden">
                    {dispute.booking?.startDate && dispute.booking?.endDate && (
                      <div>
                        <span className="text-zinc-500">
                          Stay: {formatDate(dispute.booking.startDate)} – {formatDate(dispute.booking.endDate)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <span>Filed: {formatDate(dispute.createdAt)}</span>
                      <span>·</span>
                      <span>Updated: {formatDate(dispute.updatedAt)}</span>
                    </div>
                  </div>

                  {/* Actions Column */}
                  <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto pt-1 md:pt-0">
                    {dispute.booking?.id && (
                      <Link
                        href={`/host/bookings/${dispute.booking.id}`}
                        className="flex-1 md:flex-initial inline-flex min-h-10 items-center justify-center rounded-full border border-[#1F1F1F] hover:border-[#1f1f1f] bg-white px-4 py-2 text-sm font-medium text-[#1F1F1F] hover:bg-[#1f1f1f] hover:text-white transition-colors text-center"
                      >
                         {t("host_res_center_btn_booking", "Booking")}
                      </Link>
                    )}

                    <Link
                      href={`/host/resolution-center/${dispute.id}`}
                      className="flex-1 md:flex-initial inline-flex min-h-10 items-center justify-center rounded-full bg-[#1F1F1F] border border-[#1F1F1F] px-5 py-2 text-sm font-medium text-white hover:text-[#1f1f1f] hover:bg-white transition-colors shadow-2xs text-center whitespace-nowrap"
                    >
                      {isResolved || isClosed ? t("host_res_center_btn_view_decision", "View Decision") : t("host_res_center_btn_view_case", "View Case")}
                    </Link >
                  </div >
                </div >
              );
            })}
          </div >

          {/* Pagination */}
          {
            data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-zinc-200 p-5 text-sm">
                <span className="text-[#727272]">
                  {t("host_res_center_pagination", { page: data.pagination.page, totalPages: data.pagination.totalPages, total: data.pagination.total }, `Page ${data.pagination.page} of ${data.pagination.totalPages} · ${data.pagination.total} cases`)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={data.pagination.page <= 1}
                    onClick={() => navigate({ page: String(data.pagination.page - 1) })}
                    className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-40 hover:bg-zinc-50 cursor-pointer"
                  >
                    {t("host_res_center_btn_prev", "Previous")}
                  </button>
                  <button
                    type="button"
                    disabled={data.pagination.page >= data.pagination.totalPages}
                    onClick={() => navigate({ page: String(data.pagination.page + 1) })}
                    className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-40 hover:bg-zinc-50 cursor-pointer"
                  >
                    {t("host_res_center_btn_next", "Next")}
                  </button>
                </div>
              </div>
            )
          }
        </div >
      )}
    </div >
  );
}
