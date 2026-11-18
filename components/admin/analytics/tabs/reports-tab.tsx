"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminSectionHeader } from "@/components/admin/ui/admin-section-header";
import type {
  CustomReportFilterConfig,
  EnterpriseReportType,
  ReportExportFormat,
  ReportPreviewResult,
} from "@/services/admin-analytics/analytics-contracts";
import { REPORT_CATALOG_REGISTRY } from "@/services/admin-analytics/analytics-contracts";

export interface ReportsTabProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialCurrency?: string;
  refreshTrigger?: number;
  globalFilters?: {
    listingId?: string;
    hostId?: string;
    city?: string;
    country?: string;
    comparisonMode?: "previous_period" | "previous_year" | "none";
    currency?: string;
    period?: CustomReportFilterConfig["period"];
    startDate?: string;
    endDate?: string;
  };
}

type SortDirection = "asc" | "desc";

const REPORT_GROUP_ORDER = [
  "Executive & Governance",
  "Reservations & Financial",
  "Supply & Inventory",
  "Growth & Retention",
  "Operations & Quality",
  "Marketing & Telemetry",
] as const;

const PAGE_SIZE = 10;

function reportScope(
  globalFilters: ReportsTabProps["globalFilters"],
  initialCurrency?: string
): Omit<CustomReportFilterConfig, "reportType" | "outputFormat"> {
  return {
    period: globalFilters?.period || "30d",
    startDate: globalFilters?.startDate || undefined,
    endDate: globalFilters?.endDate || undefined,
    comparisonMode: globalFilters?.comparisonMode || "previous_period",
    listingId: globalFilters?.listingId || undefined,
    hostId: globalFilters?.hostId || undefined,
    city: globalFilters?.city || undefined,
    country: globalFilters?.country || undefined,
    currency: globalFilters?.currency || initialCurrency || "SAR",
  };
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

function readablePeriod(config: CustomReportFilterConfig): string {
  if (config.period === "custom" && config.startDate && config.endDate) {
    return `${config.startDate} to ${config.endDate}`;
  }

  const labels: Record<string, string> = {
    today: "Today",
    yesterday: "Yesterday",
    "7d": "Last 7 days",
    "30d": "Last 30 days",
    this_month: "Month to date",
    last_month: "Last month",
    "90d": "Last 90 days",
    this_year: "Year to date",
  };
  return labels[config.period || "30d"] || "Last 30 days";
}

function fileNameFromResponse(response: Response, fallback: string): string {
  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  return match?.[1] || fallback;
}

export function ReportsTab({ initialCurrency, refreshTrigger, globalFilters }: ReportsTabProps) {
  const initialScope = reportScope(globalFilters, initialCurrency);
  const [config, setConfig] = useState<CustomReportFilterConfig>({
    reportType: "EXECUTIVE_SUMMARY",
    outputFormat: "XLSX",
    ...initialScope,
  });
  const [preview, setPreview] = useState<ReportPreviewResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportSearch, setReportSearch] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [downloadingFormat, setDownloadingFormat] = useState<ReportExportFormat | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const lastRefreshRef = useRef(refreshTrigger);

  const scopeKey = [
    globalFilters?.period || "30d",
    globalFilters?.startDate || "",
    globalFilters?.endDate || "",
    globalFilters?.comparisonMode || "previous_period",
    globalFilters?.listingId || "",
    globalFilters?.hostId || "",
    globalFilters?.city || "",
    globalFilters?.country || "",
    globalFilters?.currency || initialCurrency || "SAR",
  ].join("::");
  const previousScopeKey = useRef(scopeKey);

  const loadPreview = useCallback(async (nextConfig: CustomReportFilterConfig) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ reportType: nextConfig.reportType });
      if (nextConfig.period) params.set("period", nextConfig.period);
      if (nextConfig.startDate) params.set("startDate", nextConfig.startDate);
      if (nextConfig.endDate) params.set("endDate", nextConfig.endDate);
      if (nextConfig.comparisonMode) params.set("comparisonMode", nextConfig.comparisonMode);
      if (nextConfig.currency) params.set("currency", nextConfig.currency);
      if (nextConfig.listingId) params.set("listingId", nextConfig.listingId);
      if (nextConfig.hostId) params.set("hostId", nextConfig.hostId);
      if (nextConfig.city) params.set("city", nextConfig.city);
      if (nextConfig.country) params.set("country", nextConfig.country);

      const response = await fetch(`/api/v1/admin/analytics/custom-reports?${params}`, {
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load this report.");
      if (requestRef.current !== controller) return;

      setPreview(payload.data ?? payload);
      setPage(1);
      setTableSearch("");
      setSortKey(null);
    } catch (cause: unknown) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      if (requestRef.current === controller) {
        setError(cause instanceof Error ? cause.message : "Unable to load this report.");
        setPreview(null);
      }
    } finally {
      if (requestRef.current === controller) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadPreview(config); }, 0);
    return () => {
      window.clearTimeout(timer);
      requestRef.current?.abort();
    };
    // The first render is the only time this intentionally reads the initial config.
    // Subsequent report and filter changes call loadPreview with their explicit scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadPreview]);

  useEffect(() => {
    if (previousScopeKey.current === scopeKey) return;
    previousScopeKey.current = scopeKey;
    const nextConfig = {
      ...config,
      ...reportScope(globalFilters, initialCurrency),
    };
    setConfig(nextConfig);
    loadPreview(nextConfig);
  }, [config, globalFilters, initialCurrency, loadPreview, scopeKey]);

  useEffect(() => {
    if (refreshTrigger === undefined || refreshTrigger === lastRefreshRef.current) return;
    lastRefreshRef.current = refreshTrigger;
    loadPreview(config);
  }, [config, loadPreview, refreshTrigger]);

  const selectedReport = REPORT_CATALOG_REGISTRY[config.reportType];
  const reportGroups = useMemo(() => {
    const term = reportSearch.trim().toLowerCase();
    return REPORT_GROUP_ORDER.map((group) => ({
      group,
      reports: Object.values(REPORT_CATALOG_REGISTRY).filter((report) => {
        const matchesGroup = report.group === group;
        const matchesSearch = !term || [report.name, report.description, report.id]
          .some((value) => value.toLowerCase().includes(term));
        return matchesGroup && matchesSearch;
      }),
    })).filter(({ reports }) => reports.length > 0);
  }, [reportSearch]);

  const filteredRows = useMemo(() => {
    const rows = preview?.previewRows || [];
    const term = tableSearch.trim().toLowerCase();
    const matchingRows = term
      ? rows.filter((row) => Object.values(row).some((value) => formatCell(value).toLowerCase().includes(term)))
      : rows;

    if (!sortKey) return matchingRows;
    return [...matchingRows].sort((left, right) => {
      const a = formatCell(left[sortKey]).toLowerCase();
      const b = formatCell(right[sortKey]).toLowerCase();
      const numericA = Number(a.replace(/,/g, ""));
      const numericB = Number(b.replace(/,/g, ""));
      const result = Number.isFinite(numericA) && Number.isFinite(numericB)
        ? numericA - numericB
        : a.localeCompare(b, undefined, { numeric: true });
      return sortDirection === "asc" ? result : -result;
    });
  }, [preview?.previewRows, sortDirection, sortKey, tableSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectReport = (reportType: EnterpriseReportType) => {
    const nextConfig = { ...config, reportType };
    setConfig(nextConfig);
    loadPreview(nextConfig);
  };

  const sortBy = (key: string) => {
    setPage(1);
    if (sortKey === key) {
      setSortDirection((value) => value === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  };

  const exportReport = async (format: ReportExportFormat) => {
    setDownloadingFormat(format);
    try {
      const response = await fetch("/api/v1/admin/analytics/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, filters: config }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Unable to generate this export.");
      }

      const extension = format.toLowerCase();
      const fallback = `homyz-${config.reportType.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${extension}`;
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileNameFromResponse(response, fallback);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to generate this export.");
    } finally {
      setDownloadingFormat(null);
    }
  };

  return (
    <section className="flex flex-col gap-6 font-sans">
      <AdminSectionHeader
        title="Reports & Exports"
        subtitle="View, analyze, and download detailed marketplace reports. Your Analytics filters apply automatically."
        className="mb-0"
      />

      <div className="flex flex-wrap gap-2" aria-label="Applied analytics filters">
        <ScopeChip label={readablePeriod(config)} />
        <ScopeChip label={config.currency || "SAR"} />
        {config.city && <ScopeChip label={config.city} />}
        {config.listingId && <ScopeChip label="Selected listing" />}
        {config.hostId && <ScopeChip label="Selected host" />}
        {config.comparisonMode !== "none" && <ScopeChip label={config.comparisonMode === "previous_year" ? "Compared with last year" : "Compared with prior period"} />}
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-sm font-medium text-foreground">Choose a report</h3>
            <p className="mt-1 text-xs text-muted-foreground">All 16 report datasets use the current marketplace scope.</p>
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search reports</span>
            <input
              value={reportSearch}
              onChange={(event) => setReportSearch(event.target.value)}
              placeholder="Search reports"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-xs text-foreground outline-none transition focus:ring-1 focus:ring-foreground"
            />
          </label>
        </div>

        <div className="mt-4 max-h-72 space-y-4 overflow-y-auto pr-1">
          {reportGroups.map(({ group, reports }) => (
            <div key={group}>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{group}</p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {reports.map((report) => {
                  const selected = report.id === config.reportType;
                  return (
                    <button
                      type="button"
                      key={report.id}
                      onClick={() => selectReport(report.id)}
                      className={`rounded-xl border p-3 text-left transition ${selected
                        ? "border-foreground bg-[var(--surface-secondary)] shadow-xs"
                        : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)]"}`}
                    >
                      <span className="block text-xs font-medium text-foreground">{report.name}</span>
                      <span className="mt-1 line-clamp-2 block text-[11px] leading-relaxed text-muted-foreground">{report.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {reportGroups.length === 0 && <EmptyState message="No reports match that search." />}
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Selected report</p>
            <h2 className="mt-1 text-base font-medium text-foreground">{selectedReport?.name || "Report"}</h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">{selectedReport?.description}</p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Export report">
            <ExportButton format="CSV" activeFormat={downloadingFormat} onClick={exportReport}>Export CSV</ExportButton>
            <ExportButton format="XLSX" activeFormat={downloadingFormat} onClick={exportReport}>Download Excel</ExportButton>
            <ExportButton format="PDF" activeFormat={downloadingFormat} onClick={exportReport}>Download PDF</ExportButton>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{error}</span>
            <button type="button" onClick={() => loadPreview(config)} className="font-medium underline">Retry</button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Loading report summary">
            {[0, 1, 2, 3].map((index) => <div key={index} className="h-22 animate-pulse rounded-xl bg-[var(--surface-secondary)]" />)}
          </div>
        ) : preview?.summaryKpis?.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {preview.summaryKpis.map((kpi) => (
              <div key={kpi.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/45 p-3.5">
                <p className="text-[11px] text-muted-foreground">{kpi.label}</p>
                <p className="mt-1 text-base font-medium text-foreground">{kpi.value}</p>
                {kpi.delta?.percentageChange !== null && kpi.delta?.percentageChange !== undefined && (
                  <p className={`mt-1 text-[11px] font-medium ${kpi.delta.isPositive ? "text-emerald-700" : "text-rose-700"}`}>
                    {kpi.delta.percentageChange > 0 ? "+" : ""}{kpi.delta.percentageChange}{kpi.delta.isPercentagePoint ? " pp" : "%"} vs baseline
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : !error ? <EmptyState message="No summary is available for this report and filter scope." /> : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h3 className="text-sm font-medium text-foreground">Report preview</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {preview ? `${preview.totalRecords.toLocaleString()} matching records` : "Loading matching records"}
              {preview && preview.totalRecords > preview.previewRows.length ? ` · first ${preview.previewRows.length} available for preview` : ""}
            </p>
          </div>
          <input
            value={tableSearch}
            onChange={(event) => { setTableSearch(event.target.value); setPage(1); }}
            placeholder="Search preview"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-xs text-foreground outline-none transition focus:ring-1 focus:ring-foreground sm:w-56"
          />
        </div>

        {isLoading ? (
          <div className="p-8"><div className="h-48 animate-pulse rounded-xl bg-[var(--surface-secondary)]" /></div>
        ) : preview?.previewRows?.length && preview.columns.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-left text-xs">
                <thead className="sticky top-0 border-b border-[var(--border)] bg-[var(--surface-secondary)] text-muted-foreground">
                  <tr>
                    {preview.columns.map((column) => (
                      <th key={column.key} className={`whitespace-nowrap px-4 py-3 font-medium ${column.align === "right" ? "text-right" : ""}`}>
                        <button type="button" onClick={() => sortBy(column.key)} className="inline-flex items-center gap-1 hover:text-foreground">
                          {column.label}{sortKey === column.key ? (sortDirection === "asc" ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-foreground">
                  {pageRows.map((row, rowIndex) => (
                    <tr key={`${page}-${rowIndex}`} className="transition hover:bg-[var(--surface-secondary)]/55">
                      {preview.columns.map((column) => (
                        <td key={column.key} className={`max-w-72 px-4 py-3 ${column.align === "right" ? "text-right tabular-nums" : ""}`}>
                          <span className="block truncate" title={formatCell(row[column.key])}>{formatCell(row[column.key])}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 text-xs sm:px-5">
              <span className="text-muted-foreground">Preview page {Math.min(page, totalPages)} of {totalPages}</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-40">Next</button>
              </div>
            </div>
          </>
        ) : <EmptyState message={error ? "Retry the report above to load its data." : "No records match the current report filters."} />}
      </div>
    </section>
  );
}

function ScopeChip({ label }: { label: string }) {
  return <span className="rounded-full border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-1 text-[11px] font-medium text-muted-foreground">{label}</span>;
}

function EmptyState({ message }: { message: string }) {
  return <div className="p-8 text-center text-xs text-muted-foreground">{message}</div>;
}

function ExportButton({
  format,
  activeFormat,
  onClick,
  children,
}: {
  format: ReportExportFormat;
  activeFormat: ReportExportFormat | null;
  onClick: (format: ReportExportFormat) => void;
  children: React.ReactNode;
}) {
  const isLoading = activeFormat === format;
  return (
    <button
      type="button"
      disabled={activeFormat !== null}
      onClick={() => onClick(format)}
      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-foreground transition hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isLoading ? "Preparing…" : children}
    </button>
  );
}
