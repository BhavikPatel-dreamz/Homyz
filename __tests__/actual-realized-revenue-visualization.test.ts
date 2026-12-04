import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("Actual realized revenue uses the responsive earnings chart with immutable completed-stay values", () => {
  const client = read("app/(protected)/host/earnings/analytics/host-earnings-analytics-client.tsx");
  const service = read("services/host-earnings-analytics.service.ts");

  assert.match(client, /RevenueTrendChart/);
  assert.match(client, /trend=\{data\.trend\}/);
  assert.match(client, /currentNetCents=\{data\.revenue\.netHostEarningsCents\}/);
  assert.match(client, /previousNetCents=\{data\.revenue\.previousNetHostEarningsCents\}/);
  assert.match(client, /role="alert"/);
  assert.match(service, /extractStoredHostPayout/);
  assert.match(service, /isStoredBookingPayoutEligible/);
  assert.match(service, /booking\.endDate > now/);
});

test("Actual realized revenue explains a legitimate net-to-accommodation difference", () => {
  const client = read("app/(protected)/host/earnings/analytics/host-earnings-analytics-client.tsx");
  const service = read("services/host-earnings-analytics.service.ts");

  assert.match(client, /Why net earnings can differ from accommodation revenue/);
  assert.match(client, /extraGuestFeesCents/);
  assert.match(client, /petFeesCents/);
  assert.match(client, /cleaningFeesCents/);
  assert.match(client, /taxesCollectedForHostCents/);
  assert.match(client, /hostServiceFeesCents/);
  assert.match(service, /current\.extraGuestFees \+= extraGuestFee/);
  assert.match(service, /current\.petFees \+= petFee/);
});
