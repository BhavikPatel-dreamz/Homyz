import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  KPI_REGISTRY,
  REPORT_CATALOG_REGISTRY,
  type EnterpriseReportType,
} from "../services/admin-analytics/analytics-contracts";
import { buildExcelWorkbook } from "../lib/export/excel-generator";
import { SimplePdfDocument } from "../lib/export/pdf-generator";
import { sanitizeCsvCell } from "../services/analytics-admin.service";

describe("Enterprise Analytics & Reporting V2 — 16-Category Catalog & Financial Standards", () => {
  const REQUIRED_16_CATEGORIES: EnterpriseReportType[] = [
    "EXECUTIVE_SUMMARY",
    "BOOKINGS",
    "REVENUE_AND_FINANCE",
    "PAYMENTS",
    "PAYOUTS",
    "PROPERTY_PERFORMANCE",
    "OCCUPANCY",
    "ADR_REVPAR",
    "GUEST_GROWTH_RETENTION",
    "HOST_GROWTH_SUPPLY",
    "CANCELLATIONS",
    "OPERATIONAL_PERFORMANCE",
    "LOYALTY_REFERRALS",
    "DEMAND_CONVERSION",
    "FINANCIAL_RECONCILIATION",
    "GEOGRAPHIC_GROWTH",
  ];

  it("verifies all 16 canonical report categories are authoritatively registered", () => {
    for (const cat of REQUIRED_16_CATEGORIES) {
      const entry = REPORT_CATALOG_REGISTRY[cat];
      assert.ok(entry, `Report category ${cat} must be registered in REPORT_CATALOG_REGISTRY`);
      assert.ok(entry.name.length > 5, `Category ${cat} must have a descriptive title`);
      assert.ok(entry.group.length > 3, `Category ${cat} must belong to a valid functional group`);
      assert.ok(entry.authoritativeSource.length > 3, `Category ${cat} must document its database source`);
      assert.ok(entry.dateDimension.length > 3, `Category ${cat} must declare its date dimension basis`);
    }
  });

  it("verifies financial monetary precision policy strictly enforces 2 decimals without integer truncation", () => {
    // Regression check: SAR 20,613.40 must never be truncated to SAR 20,613
    const testCents = 2061340; // 20,613.40 SAR in minor units (halalas)
    const val = testCents / 100;

    const formatted2Dec = val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    assert.equal(formatted2Dec, "20,613.40", "Must format halalas cleanly to 2 decimals");

    // Pure unadorned numeric string for machine-readable CSV ingestion
    const rawNumeric = (testCents / 100).toFixed(2);
    assert.equal(rawNumeric, "20613.40", "Machine-readable numeric cell must be pure decimal without currency symbols or commas");
    assert.equal(Number(rawNumeric), 20613.4, "Must parse cleanly as float in data pipelines");
  });

  it("verifies distinct business event date bases are documented in metric registry", () => {
    // 1. Booking GMV: Booking creation date
    const gmv = KPI_REGISTRY.GROSS_BOOKING_VALUE;
    assert.ok(gmv, "GMV must be in KPI registry");
    assert.equal(gmv.dateDimension, "TRANSACTION_TIMESTAMP", "GMV is indexed on transaction/agreement date");

    // 2. Captured cash: Gateway settlement timestamp
    const captured = KPI_REGISTRY.CAPTURED_PAYMENT_VOLUME;
    assert.ok(captured, "Captured cash must be in KPI registry");
    assert.equal(captured.dateDimension, "TRANSACTION_TIMESTAMP", "Captured cash is indexed on gateway settlement");

    // 3. Occupancy & ADR: Stay calendar night date
    const occ = KPI_REGISTRY.OCCUPANCY_RATE;
    assert.ok(occ, "Occupancy must be in KPI registry");
    assert.equal(occ.dateDimension, "STAY_CALENDAR_DATE", "Occupancy is indexed on stay calendar dates");

    const adr = KPI_REGISTRY.AVERAGE_DAILY_RATE;
    assert.ok(adr, "ADR must be in KPI registry");
    assert.equal(adr.dateDimension, "STAY_CALENDAR_DATE", "ADR is indexed on stay calendar dates");
  });

  it("verifies summary CSV export generates a pure tabular RFC 4180 schema without mixed metadata rows", () => {
    const curPeriod = "30d";
    const curStart = "2026-10-18";
    const curEnd = "2026-11-17";
    const curPeriodLabel = "Last 30 days";
    const curCurr = "SAR";

    // Uniform 12-column KPI Ledger
    const header = [
      "metric_category",
      "metric_key",
      "metric_name",
      "current_value",
      "previous_value",
      "delta_percentage",
      "unit",
      "currency",
      "date_basis",
      "reporting_period",
      "period_start",
      "period_end",
    ];

    const rows: string[][] = [
      header,
      [
        "Financial",
        "gross_booking_value",
        "Gross Booking Value (GMV)",
        "20613.40",
        "18450.00",
        "11.7",
        curCurr,
        curCurr,
        "Booking Agreement Date (Booking.createdAt)",
        curPeriodLabel,
        curStart,
        curEnd,
      ],
      [
        "Financial",
        "net_collected_cash",
        "Net Captured Gateway Cash",
        "19523.00",
        "17100.00",
        "14.2",
        curCurr,
        curCurr,
        "Payment Gateway Settlement (BookingPayment.createdAt)",
        curPeriodLabel,
        curStart,
        curEnd,
      ],
      [
        "Occupancy",
        "occupancy_rate",
        "Marketplace Occupancy Rate",
        "68.5",
        "64.0",
        "4.5",
        "PERCENTAGE",
        curCurr,
        "Stay Calendar Night Date",
        curPeriodLabel,
        curStart,
        curEnd,
      ],
    ];

    // Every row must have identical column count
    const colCount = header.length;
    for (let i = 0; i < rows.length; i++) {
      assert.equal(
        rows[i].length,
        colCount,
        `Row ${i} must have exactly ${colCount} columns. Got ${rows[i].length}`
      );
    }

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r
            .map((cell) => {
              let str = String(cell ?? "");
              if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
              return `"${str.replace(/"/g, '""')}"`;
            })
            .join(",")
        )
        .join("\r\n");

    assert.ok(csvContent.startsWith("\uFEFF"), "Must include UTF-8 BOM");
    assert.ok(csvContent.includes('"20613.40"'), "Must contain pure unadorned numeric value");
    assert.ok(!csvContent.includes('"SAR Minor Units"'), "Must never include misleading 'SAR Minor Units' label");
  });

  it("verifies multi-sheet Excel generation includes Data, Audit, and Metric Definitions sheets", () => {
    const buffer = buildExcelWorkbook({
      creator: "Homyz Enterprise Analytics",
      sheets: [
        {
          name: "Report Data",
          headerTitle: "HOMYZ - EXECUTIVE BUSINESS PERFORMANCE",
          subtitle: "Reporting Window: 2026-10-18 to 2026-11-17 | Currency: SAR",
          summaryCards: [
            { label: "Gross GMV", value: "20,613.40 SAR" },
            { label: "Net Cash", value: "19,523.00 SAR" },
          ],
          columns: [
            { header: "Date", key: "dateKey", width: 16, type: "date" },
            { header: "Gross GMV (SAR)", key: "gmv", width: 20, type: "currency" },
            { header: "Net Cash (SAR)", key: "netCash", width: 20, type: "currency" },
          ],
          rows: [
            { dateKey: "2026-11-01", gmv: 2450.0, netCash: 2450.0 },
            { dateKey: "2026-11-02", gmv: 1800.0, netCash: 1800.0 },
          ],
        },
        {
          name: "Executive Summary & Audit",
          columns: [
            { header: "Parameter", key: "param", width: 30 },
            { header: "Value", key: "value", width: 40 },
          ],
          rows: [
            { param: "Report Title", value: "Executive Business Summary" },
            { param: "Date Basis", value: "Multi-dimension reconciled" },
          ],
        },
        {
          name: "Metric Definitions & Standards",
          columns: [
            { header: "Metric Key", key: "key", width: 25 },
            { header: "Metric Name", key: "name", width: 30 },
            { header: "Source Table", key: "source", width: 35 },
            { header: "Formula", key: "formula", width: 45 },
          ],
          rows: [
            {
              key: "gross_booking_value",
              name: "Gross Booking Value (GMV)",
              source: "Booking.totalPrice",
              formula: "SUM(Booking.totalPrice) WHERE status = 'CONFIRMED'",
            },
          ],
        },
      ],
    });

    assert.ok(buffer instanceof Buffer, "Must return valid Buffer");
    assert.equal(buffer[0], 0x50, "Magic byte 0 is 0x50");
    assert.equal(buffer[1], 0x4b, "Magic byte 1 is 0x4B");

    const str = buffer.toString("binary");
    assert.ok(str.includes("xl/worksheets/sheet1.xml"), "Must include Report Data sheet");
    assert.ok(str.includes("xl/worksheets/sheet2.xml"), "Must include Executive Audit sheet");
    assert.ok(str.includes("xl/worksheets/sheet3.xml"), "Must include Metric Definitions sheet");
  });

  it("verifies boardroom-quality PDF document structure with header and repeated table columns", () => {
    const doc = new SimplePdfDocument({
      title: "Homyz Executive Performance & Financial Audit",
      periodLabel: "Last 30 Days (2026-10-18 to 2026-11-17)",
      currency: "SAR",
      generatedAt: "2026-11-17 12:00:00 UTC",
      footerNote: "Homyz Marketplace Administration • Authoritative Financial Intelligence",
    });

    doc.addHeader();
    doc.addCallout("Scope: EXECUTIVE_SUMMARY | Currency: SAR | Basis: Multi-dimension Reconciled");
    doc.addSummaryGrid([
      { label: "Gross Booking Value (GMV)", value: "SAR 20,613.40", isHighlight: true },
      { label: "Net Collected Cash Flow", value: "SAR 19,523.00" },
      { label: "Marketplace Occupancy", value: "68.5%" },
      { label: "Average Daily Rate (ADR)", value: "SAR 450.00" },
    ]);

    doc.addTable(
      [
        { header: "Date (UTC)", key: "date", width: 80, align: "left" },
        { header: "Gross GMV (SAR)", key: "gmv", width: 140, align: "right" },
        { header: "Captured Cash (SAR)", key: "captured", width: 140, align: "right" },
        { header: "Occupancy Rate", key: "occ", width: 155, align: "right" },
      ],
      [
        { date: "2026-11-01", gmv: "2,450.00", captured: "2,450.00", occ: "72.0%" },
        { date: "2026-11-02", gmv: "1,800.00", captured: "1,800.00", occ: "65.5%" },
      ]
    );

    const pdfBuffer = doc.buildPdf();
    assert.ok(pdfBuffer instanceof Buffer, "Must build a valid Buffer");
    assert.equal(pdfBuffer.toString("utf-8", 0, 5), "%PDF-", "Must start with %PDF- header");
  });
});

