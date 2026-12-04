import assert from "node:assert/strict";
import test from "node:test";
import { parseInsightsReportingFilters } from "@/lib/dashboard/insights-query";
import { resolveReportingPeriod } from "@/lib/dashboard/reporting-filter";

test("Insights accepts every reporting period exposed by the host filter", () => {
  for (const period of [
    "last_7_days",
    "last_30_days",
    "last_90_days",
    "this_month",
    "last_month",
    "this_year",
    "last_12_months",
  ]) {
    const filters = parseInsightsReportingFilters(new URL(`https://homyz.test/host/insights?period=${period}`));
    assert.equal(filters.period, period);
  }
});

test("Insights defaults an omitted period to this month and rejects invalid custom ranges", () => {
  assert.equal(
    parseInsightsReportingFilters(new URL("https://homyz.test/host/insights")).period,
    "this_month",
  );

  assert.throws(
    () => parseInsightsReportingFilters(new URL("https://homyz.test/host/insights?period=custom&startDate=2026-02-30&endDate=2026-03-01")),
    /valid start and end date/,
  );
  assert.throws(
    () => parseInsightsReportingFilters(new URL("https://homyz.test/host/insights?period=last_30_days&startDate=2026-02-01")),
    /only be used with a custom reporting period/,
  );
});

test("Insights custom ranges use inclusive UTC day boundaries and equivalent previous comparisons", () => {
  const period = resolveReportingPeriod(
    { period: "custom", startDate: "2026-03-01", endDate: "2026-03-07" },
    new Date("2026-12-04T12:00:00.000Z"),
  );

  assert.equal(period.startDate.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(period.endDate.toISOString(), "2026-03-07T23:59:59.999Z");
  assert.equal(period.comparisonStartDate.toISOString(), "2026-02-22T00:00:00.000Z");
  assert.equal(period.comparisonEndDate.toISOString(), "2026-02-28T23:59:59.999Z");
});
