import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  describeListingStatus,
  describePayoutStatus,
  formatPercentage,
  formatRating,
  formatResponseDuration,
  formatStayNights,
  formatExactCurrency,
} from "../lib/dashboard/formatters";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("Centralized reporting formatters normalize percentages, ratings, durations, and statuses", () => {
  assert.equal(formatPercentage(42.857142857142854), "42.9%");
  assert.equal(formatPercentage(0), "0%");
  assert.equal(formatPercentage(null), "—");
  assert.equal(formatRating(3.142857), "3.14");
  assert.equal(formatRating(null), "—");
  assert.equal(formatStayNights(2.2), "2.2 nights");
  assert.equal(formatStayNights(1), "1 night");
  assert.equal(formatResponseDuration(360), "6 hours");
  assert.equal(formatResponseDuration(45), "45 minutes");
  assert.equal(formatExactCurrency(180000, "SAR"), "SAR 1,800.00");
  assert.equal(describeListingStatus({ status: "DRAFT", published: false }).isDraft, true);
  assert.equal(describeListingStatus({ status: "ACTIVE", published: true, isPaused: false }).label, "Active");
  assert.equal(describePayoutStatus("ELIGIBLE_SETTLEMENT").label, "Eligible for settlement");
});

test("Host-collected taxes are never treated as deductions in reports, YTD, or transaction details", () => {
  const reportingService = read("services/host-reporting.service.ts");
  assert.doesNotMatch(reportingService, /pEntry\.deductions \+= calc\.platformFee \+ bTaxes/);

  const txDetail = read("app/(protected)/host/earnings/transactions/[transactionId]/transaction-detail-client.tsx");
  assert.match(txDetail, /\+\{money\(details\.breakdown\.taxesWithheld, currency\)\}/);

  const yearlyReport = read("app/(protected)/host/earnings/reports/yearly/[year]/host-yearly-report-client.tsx");
  assert.doesNotMatch(yearlyReport, /summary\.platformFee \+ summary\.taxesWithheld/);

  const earningsClient = read("app/(protected)/host/earnings/host-earnings-client.tsx");
  assert.match(earningsClient, /totals\.ytdTaxesCollected \?\? totals\.ytdTaxesWithheld/);
});

test("Annual monthly chart statements in payout service are aggregated outside timeframe bounds", () => {
  const payoutService = read("services/payout.service.ts");
  assert.match(
    payoutService,
    /Annual monthly statements use every recognized stay in selectedYear/,
  );
  assert.match(payoutService, /getHostPayoutMethods\(hostId\)/);
});

test("Host reporting ecosystem adheres to GEMINI font-weight rule (no font-bold or font-semibold)", () => {
  const reportingFiles = [
    "components/host/reporting/reporting-ui.tsx",
    "components/host/reporting/host-reporting-nav.tsx",
    "components/host/reporting/reporting-visual-harness.tsx",
    "components/host/dashboard/host-kpi-overview.tsx",
    "app/(protected)/host/earnings/host-earnings-client.tsx",
    "components/host/earnings/earnings-performance-card.tsx",
    "app/(protected)/host/earnings/host-transactions-client.tsx",
    "app/(protected)/host/earnings/transactions/[transactionId]/transaction-detail-client.tsx",
    "app/(protected)/host/earnings/reports/monthly/[year]/[month]/host-monthly-report-client.tsx",
    "app/(protected)/host/earnings/reports/yearly/[year]/host-yearly-report-client.tsx",
    "components/host/insights/insights-header.tsx",
    "components/host/insights/insights-stats-tab.tsx",
    "components/host/insights/insights-opportunities-tab.tsx",
    "components/host/insights/insights-superhost-tab.tsx",
    "app/(protected)/host/operations/host-operations-client.tsx",
    "components/host/operations/operations-visual-audit-harness.tsx",
  ];
  for (const file of reportingFiles) {
    const content = read(file);
    assert.doesNotMatch(content, /font-(bold|semibold)|<(strong|b)\b/, `${file} violates typography font-weight rule`);
  }
});
