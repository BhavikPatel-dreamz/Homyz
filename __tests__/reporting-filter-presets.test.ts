import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveReportingPeriod } from "@/lib/dashboard/reporting-filter";

const referenceDate = new Date("2026-12-03T12:00:00.000Z");

test("host reporting filters support exact rolling 7- and 90-day periods", () => {
  const sevenDays = resolveReportingPeriod({ period: "last_7_days" }, referenceDate);
  assert.equal(sevenDays.startDateKey, "2026-11-27");
  assert.equal(sevenDays.endDateKey, "2026-12-03");
  assert.equal(sevenDays.comparisonStartDateKey, "2026-11-20");
  assert.equal(sevenDays.comparisonEndDateKey, "2026-11-26");
  assert.equal(sevenDays.durationDays, 7);

  const ninetyDays = resolveReportingPeriod({ period: "last_90_days" }, referenceDate);
  assert.equal(ninetyDays.startDateKey, "2026-09-05");
  assert.equal(ninetyDays.endDateKey, "2026-12-03");
  assert.equal(ninetyDays.durationDays, 90);
});

test("this-year reporting has a prior-year comparison with matching boundaries", () => {
  const period = resolveReportingPeriod({ period: "this_year" }, referenceDate);
  assert.equal(period.startDateKey, "2026-01-01");
  assert.equal(period.endDateKey, "2026-12-03");
  assert.equal(period.comparisonStartDateKey, "2025-01-01");
  assert.equal(period.comparisonEndDateKey, "2025-12-03");
});
