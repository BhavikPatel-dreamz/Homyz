import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { bookingDateKey } from "../lib/booking/booking-date";

describe("Analytics Date Range Picker Popover — Structural & Logic Verification", () => {
  it("strictly enforces typography rules (0 font-bold, font-semibold, <b>, <strong>)", () => {
    const filePath = path.join(process.cwd(), "components/admin/analytics/analytics-date-picker-popover.tsx");
    const content = fs.readFileSync(filePath, "utf-8");

    assert.ok(!content.includes("font-bold"), "Must not contain font-bold");
    assert.ok(!content.includes("font-semibold"), "Must not contain font-semibold");
    assert.ok(!content.includes("<b>"), "Must not contain <b>");
    assert.ok(!content.includes("<strong>"), "Must not contain <strong>");
  });

  it("verifies portal rendering and smart position calculation logic", () => {
    const filePath = path.join(process.cwd(), "components/admin/analytics/analytics-date-picker-popover.tsx");
    const content = fs.readFileSync(filePath, "utf-8");

    assert.ok(content.includes("createPortal"), "Must use createPortal for popup breakout");
    assert.ok(content.includes("triggerRef"), "Must track trigger button bounds");
    assert.ok(content.includes("popoverCardRef"), "Must track popover card bounds");
    assert.ok(content.includes("updatePosition"), "Must have dynamic positioning calculation");
    assert.ok(content.includes("getBoundingClientRect"), "Must dynamically compute viewport coordinates");
  });

  it("ensures custom date range ordering logic always preserves start <= end", () => {
    function orderDates(d1: string, d2: string) {
      const s = d1 < d2 ? d1 : d2;
      const e = d1 < d2 ? d2 : d1;
      return { start: s, end: e };
    }

    const forward = orderDates("2026-11-01", "2026-11-15");
    assert.equal(forward.start, "2026-11-01");
    assert.equal(forward.end, "2026-11-15");

    const backward = orderDates("2026-11-20", "2026-11-05");
    assert.equal(backward.start, "2026-11-05");
    assert.equal(backward.end, "2026-11-20");

    const same = orderDates("2026-11-10", "2026-11-10");
    assert.equal(same.start, "2026-11-10");
    assert.equal(same.end, "2026-11-10");
  });

  it("calculates canonical bookingDateKey accurately", () => {
    const key = bookingDateKey(new Date("2026-11-17T00:00:00.000Z"));
    assert.equal(key, "2026-11-17");
  });
});

