import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { Role } from "@/generated/prisma/enums";
import { customReportService } from "./custom-report.service";
import { buildExcelWorkbook, type ExcelColumn } from "@/lib/export/excel-generator";
import { SimplePdfDocument, type PdfTableColumn } from "@/lib/export/pdf-generator";
import { sanitizeCsvCell } from "@/services/analytics-admin.service";
import {
  type CustomReportFilterConfig,
  type ReportExportFormat,
  KPI_REGISTRY,
  REPORT_CATALOG_REGISTRY,
} from "./analytics-contracts";

export interface GeneratedExportFile {
  data: Buffer | string;
  contentType: string;
  filename: string;
}

/** Formats values for pure machine-readable CSV (RFC 4180) without lossy formatting */
function formatForMachineReadableCsv(val: any): string {
  if (val === null || val === undefined || val === "") return '""';
  if (typeof val === "number") return String(val);
  const str = String(val).trim();

  // Strip formatting commas from numbers like "20,613.40"
  if (/^-?[0-9]{1,3}(,[0-9]{3})+(\.[0-9]+)?$/.test(str)) {
    return str.replace(/,/g, "");
  }
  // Strip percentage sign for raw numeric ingestion
  if (/^-?[0-9,]+(\.[0-9]+)?%$/.test(str)) {
    return str.replace(/,/g, "").replace(/%/, "");
  }
  // Formula injection defense and RFC 4180 quoting
  return sanitizeCsvCell(str);
}

/** Computes proportional column widths based on semantic data type and header lengths */
function computePdfColumnWidths(
  columns: Array<{ key: string; label: string; align?: "left" | "right" | "center" }>,
  totalWidth: number
): PdfTableColumn[] {
  const weights = columns.map((col) => {
    const key = col.key.toLowerCase();
    const label = col.label.toLowerCase();

    if (key.includes("property") || key.includes("title") || label.includes("property")) return 2.2;
    if (key.includes("email") || label.includes("email")) return 1.8;
    if (key.includes("reason") || key.includes("subject") || key.includes("description") || label.includes("reason")) return 2.0;
    if (key.includes("guest") || key.includes("host") || key.includes("user") || key.includes("name") || label.includes("guest") || label.includes("host")) return 1.5;
    if (key.includes("city") || key.includes("country") || key.includes("market") || label.includes("city")) return 1.2;
    if (key.includes("policy") || key.includes("provider") || key.includes("method") || label.includes("policy")) return 1.3;
    if (key.includes("id") || label.includes("id")) return 1.2;
    if (key.includes("date") || key.includes("at") || key.includes("checkin") || key.includes("checkout") || label.includes("date")) return 1.1;
    if (
      key.includes("price") ||
      key.includes("amount") ||
      key.includes("gmv") ||
      key.includes("cash") ||
      key.includes("revenue") ||
      key.includes("earnings") ||
      key.includes("adr") ||
      key.includes("revpar") ||
      label.includes("price") ||
      label.includes("value") ||
      label.includes("amount")
    )
      return 1.2;
    if (key.includes("nights") || key.includes("guests") || key.includes("count") || label.includes("count")) return 0.8;
    if (key.includes("status") || key.includes("type") || label.includes("status")) return 1.0;
    return 1.0;
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let allocated = 0;

  return columns.map((col, idx) => {
    const isLast = idx === columns.length - 1;
    const w = isLast
      ? totalWidth - allocated
      : Math.floor((weights[idx] / totalWeight) * totalWidth);
    allocated += w;

    return {
      header: col.label,
      key: col.key,
      width: Math.max(36, w),
      align:
        col.align ||
        (col.key.toLowerCase().includes("price") ||
        col.key.toLowerCase().includes("amount") ||
        col.key.toLowerCase().includes("gmv") ||
        col.key.toLowerCase().includes("rate") ||
        col.key.toLowerCase().includes("count") ||
        col.key.toLowerCase().includes("nights")
          ? "right"
          : "left"),
    };
  });
}

export const reportExportService = {
  /**
   * Generates a fully formatted, downloadable export file (CSV, XLSX, or PDF)
   * under strict server-side RBAC and data validation.
   * Exports the COMPLETE authoritative dataset without preview truncation.
   */
  async generateExport(
    actor: AuthUser,
    config: CustomReportFilterConfig,
    format: ReportExportFormat = "XLSX"
  ): Promise<GeneratedExportFile> {
    const safeReportType = config.reportType || "EXECUTIVE_SUMMARY";
    const fullConfig: CustomReportFilterConfig = {
      ...config,
      reportType: safeReportType,
    };

    const dataset = await customReportService.generateFullDataset(actor, fullConfig);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const safeType = safeReportType.toLowerCase().replace(/_/g, "-");
    const currency = fullConfig.currency || "SAR";

    switch (format) {
      // ─────────────────────────────────────────────────────────────────────────────
      // 1. CSV EXPORT (RFC 4180 with UTF-8 BOM, Sanitized, Standard Tabular Layout)
      // ─────────────────────────────────────────────────────────────────────────────
      case "CSV": {
        const headerRow = dataset.columns.map((c) => sanitizeCsvCell(c.label)).join(",");
        const dataRows = dataset.rows.map((row) =>
          dataset.columns
            .map((c) => {
              const val = row[c.key];
              return formatForMachineReadableCsv(val);
            })
            .join(",")
        );

        // Standard CSV RFC 4180 layout with UTF-8 BOM for Microsoft Excel / Sheets compatibility
        const csvContent = "\uFEFF" + [headerRow, ...dataRows].join("\r\n");

        return {
          data: csvContent,
          contentType: "text/csv; charset=utf-8",
          filename: `homyz-${safeType}-${dateStamp}.csv`,
        };
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 2. EXCEL EXPORT (.xlsx OpenXML Workbook with Data, Audit & Standards Sheets)
      // ─────────────────────────────────────────────────────────────────────────────
      case "XLSX": {
        const excelColumns: ExcelColumn[] = dataset.columns.map((c) => {
          let colType: ExcelColumn["type"] = "string";
          const lower = c.key.toLowerCase();
          if (lower.includes("price") || lower.includes("amount") || lower.includes("gmv") || lower.includes("cash") || lower.includes("revenue") || lower.includes("fee") || lower.includes("earnings") || lower.includes("adr") || lower.includes("revpar")) {
            colType = "currency";
          } else if (lower.includes("rate") || lower.includes("percentage") || lower.includes("pct") || lower.includes("share")) {
            colType = "percentage";
          } else if (lower.includes("count") || lower.includes("nights") || lower.includes("guests") || lower.includes("reservations") || lower.includes("cases") || lower.includes("searches")) {
            colType = "number";
          } else if (lower.includes("date") || lower.includes("at") || lower.includes("checkin") || lower.includes("checkout")) {
            colType = "date";
          }

          return {
            header: c.label,
            key: c.key,
            width: Math.max(16, c.label.length + 5),
            type: colType,
          };
        });

        // Sheet 1: Main Tabular Data
        // Sheet 2: Executive Summary & Audit Metadata
        // Sheet 3: Metric Definitions & Financial Standards
        const buffer = buildExcelWorkbook({
          creator: `Homyz Administration (${actor.name || actor.email || "Admin"})`,
          sheets: [
            {
              name: "Report Data",
              headerTitle: `HOMYZ - ${dataset.title.toUpperCase()}`,
              subtitle: `Reporting Window: ${dataset.timeframe.startDateKey} to ${dataset.timeframe.endDateKey} (${dataset.timeframe.label}) | Currency: ${currency} | Total Records: ${dataset.totalRecords}`,
              summaryCards: dataset.summaryKpis.map((k) => ({
                label: k.label,
                value: k.value,
              })),
              columns: excelColumns,
              rows: dataset.rows,
            },
            {
              name: "Executive Summary & Audit",
              headerTitle: "HOMYZ BUSINESS REPORT AUDIT TRAIL",
              subtitle: `Generated: ${new Date().toISOString()} | Generated by: ${actor.email || actor.id}`,
              columns: [
                { header: "Metric / Audit Parameter", key: "param", width: 35 },
                { header: "Value", key: "value", width: 40 },
                { header: "Notes", key: "notes", width: 50 },
              ],
              rows: [
                { param: "Report Title", value: dataset.title, notes: "Authoritative platform dataset" },
                { param: "Report Type", value: dataset.reportType, notes: "Selected dataset schema" },
                { param: "Reporting Period", value: dataset.timeframe.label, notes: `${dataset.timeframe.startDateKey} to ${dataset.timeframe.endDateKey}` },
                { param: "Comparison Basis", value: dataset.timeframe.comparisonLabel || "None", notes: "Historical baseline comparison" },
                { param: "Reporting Currency", value: currency, notes: "Authoritative denomination" },
                { param: "Total Row Count", value: dataset.totalRecords, notes: "Full records exported without sampling" },
                { param: "Export Format", value: "Microsoft Excel (.xlsx)", notes: "OpenXML ISO/IEC 29500" },
                ...dataset.summaryKpis.map((k) => ({
                  param: k.label,
                  value: String(k.value),
                  notes: k.delta?.percentageChange !== null && k.delta?.percentageChange !== undefined
                    ? `Delta vs prior: ${k.delta.percentageChange > 0 ? "+" : ""}${k.delta.percentageChange}%`
                    : "Primary KPI",
                })),
                ...(dataset.dataQualityWarnings.length > 0
                  ? dataset.dataQualityWarnings.map((w) => ({
                      param: `Data Notice [${w.code}]`,
                      value: w.message,
                      notes: `Affected metrics: ${w.affectedMetrics.join(", ")}`,
                    }))
                  : [{ param: "Data Quality Audit", value: "Verified 100% snapshot integrity", notes: "Zero estimated fallbacks" }]),
              ],
            },
            {
              name: "Metric Definitions & Standards",
              headerTitle: "HOMYZ METRIC DICTIONARY & FINANCIAL STANDARDS",
              subtitle: "Authoritative business definitions, source tables, mathematical formulas, and date dimensions",
              columns: [
                { header: "Metric Key", key: "key", width: 25 },
                { header: "Metric Name", key: "name", width: 30 },
                { header: "Category", key: "category", width: 16 },
                { header: "Source Table / Model", key: "source", width: 35 },
                { header: "Date Dimension", key: "dateDimension", width: 25 },
                { header: "Mathematical Formula", key: "formula", width: 45 },
                { header: "Description", key: "description", width: 50 },
              ],
              rows: Object.values(KPI_REGISTRY).map((kpi) => ({
                key: kpi.id,
                name: kpi.name,
                category: kpi.category,
                source: kpi.source,
                dateDimension: kpi.dateDimension,
                formula: kpi.formula,
                description: kpi.description,
              })),
            },
          ],
        });

        return {
          data: buffer,
          contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          filename: `homyz-${safeType}-${dateStamp}.xlsx`,
        };
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 3. ENTERPRISE PDF EXPORT (ISO 32000 Pure-TypeScript PDF Generator)
      // ─────────────────────────────────────────────────────────────────────────────
      case "PDF": {
        const isLandscape = dataset.columns.length > 5;
        const doc = new SimplePdfDocument({
          title: `HOMYZ - ${dataset.title.toUpperCase()}`,
          subtitle: `Enterprise Analytics & Reporting Audit • Confidential Executive Document`,
          periodLabel: `${dataset.timeframe.label} (${dataset.timeframe.startDateKey} to ${dataset.timeframe.endDateKey})`,
          currency,
          orientation: isLandscape ? "landscape" : "portrait",
          generatedAt: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          footerNote: "Homyz Marketplace Administration • Authoritative Financial Intelligence",
        });

        // Page 1: Header, Executive Summary & KPI Grid
        doc.addHeader();
        doc.addCallout(
          `Scope: ${dataset.reportType} | Period: ${fullConfig.period || "30d"} | Basis: ${dataset.timeframe.comparisonLabel || "Sequential"} | Currency: ${currency} | Total Records: ${dataset.totalRecords}`
        );

        if (dataset.summaryKpis.length > 0) {
          doc.addSummaryGrid(
            dataset.summaryKpis.slice(0, 6).map((kpi, idx) => ({
              label: kpi.label,
              value: String(kpi.value),
              isHighlight: idx === 0,
            }))
          );
        }

        // Budget proportional widths across ALL columns without dropping any columns
        const usableWidth = doc.getUsableWidth();
        const pdfColumns = computePdfColumnWidths(dataset.columns, usableWidth);

        doc.addCallout(
          `Itemized Ledger Audit (${dataset.totalRecords} verified records):`
        );

        // The document generator repeats its table header on each page, so PDF
        // exports can include the same complete dataset as CSV and Excel.
        doc.addTable(pdfColumns, dataset.rows);

        if (dataset.dataQualityWarnings && dataset.dataQualityWarnings.length > 0) {
          doc.addCallout("Data Quality & Historical Caveats:");
          doc.addNotes(
            dataset.dataQualityWarnings.map(
              (w) => `[${w.code}] ${w.message} (Scope: ${w.affectedMetrics.join(", ")})`
            )
          );
        } else {
          doc.addCallout(
            "Data Quality Audit: All metric pipelines satisfied 100% snapshot integrity with zero unverified estimations."
          );
        }

        const pdfBuffer = doc.buildPdf();

        return {
          data: pdfBuffer,
          contentType: "application/pdf",
          filename: `homyz-${safeType}-${dateStamp}.pdf`,
        };
      }
    }
  },
};
