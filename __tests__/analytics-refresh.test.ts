import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Analytics & Reports Hub — Refresh Workflow & Loading Verification", () => {
  const hubFilePath = path.join(process.cwd(), "components/admin/analytics/admin-analytics-hub-client.tsx");
  const reportsTabPath = path.join(process.cwd(), "components/admin/analytics/tabs/reports-tab.tsx");
  const forecastTabPath = path.join(process.cwd(), "components/admin/analytics/tabs/forecast-tab.tsx");

  it("strictly enforces typography rules (0 font-bold, font-semibold, <b>, <strong>)", () => {
    for (const file of [hubFilePath, reportsTabPath, forecastTabPath]) {
      const content = fs.readFileSync(file, "utf-8");
      assert.ok(!content.includes("font-bold"), `${file} must not contain font-bold`);
      assert.ok(!content.includes("font-semibold"), `${file} must not contain font-semibold`);
      assert.ok(!content.includes("<b>"), `${file} must not contain <b>`);
      assert.ok(!content.includes("<strong>"), `${file} must not contain <strong>`);
    }
  });

  it("verifies refresh state machine and cache invalidation logic", () => {
    const hubContent = fs.readFileSync(hubFilePath, "utf-8");

    // Must have dedicated refreshing and fetching states
    assert.ok(hubContent.includes("isRefreshing"), "Must define isRefreshing state");
    assert.ok(hubContent.includes("isFetching"), "Must define isFetching state");
    assert.ok(hubContent.includes("refreshTrigger"), "Must track refreshTrigger counter");
    assert.ok(hubContent.includes("refreshToast"), "Must track refreshToast message");

    // Cache clearing on refresh
    assert.ok(hubContent.includes("cacheRef.current.clear()"), "Must clear client-side memory cache on refresh");

    // Force option in executeFetch
    assert.ok(hubContent.includes("force?: boolean"), "executeFetch must support force bypass");
    assert.ok(hubContent.includes("isForced ? \"no-store\" : \"default\""), "Must use no-store fetch cache on refresh");
    assert.ok(hubContent.includes("Cache-Control"), "Must supply Cache-Control header on forced refresh");
  });

  it("verifies refresh button visual loading and aria-busy attributes", () => {
    const hubContent = fs.readFileSync(hubFilePath, "utf-8");

    // Button disabled while refreshing or pending
    assert.ok(hubContent.includes("disabled={isLoading}"), "Refresh button must disable while loading");
    assert.ok(hubContent.includes("aria-busy={isLoading}"), "Refresh button must declare aria-busy while loading");

    // Spinner animation and text switch
    assert.ok(hubContent.includes("animate-spin text-[var(--accent)]"), "Refresh icon must animate-spin while loading");
    assert.ok(hubContent.includes("Refreshing..."), "Refresh button must display 'Refreshing...' while loading");
  });

  it("verifies refreshTrigger propagation to child tabs (Reports & Forecast)", () => {
    const hubContent = fs.readFileSync(hubFilePath, "utf-8");
    const reportsContent = fs.readFileSync(reportsTabPath, "utf-8");
    const forecastContent = fs.readFileSync(forecastTabPath, "utf-8");

    // Parent passes refreshTrigger
    assert.ok(hubContent.includes("refreshTrigger={refreshTrigger}"), "Must pass refreshTrigger to child tabs");

    // Reports tab receives and handles refreshTrigger
    assert.ok(reportsContent.includes("refreshTrigger?: number"), "ReportsTab must declare refreshTrigger prop");
    assert.ok(reportsContent.includes("prevRefreshRef"), "ReportsTab must track prevRefreshRef");
    assert.ok(reportsContent.includes("handleGeneratePreview(builderConfig)"), "ReportsTab must re-generate preview on refresh");

    // Forecast tab receives and handles refreshTrigger
    assert.ok(forecastContent.includes("refreshTrigger?: number"), "ForecastTab must declare refreshTrigger prop");
    assert.ok(forecastContent.includes("prevRefreshRef"), "ForecastTab must track prevRefreshRef");
    assert.ok(forecastContent.includes("fetchForecast(horizon, currency)"), "ForecastTab must re-fetch forecast on refresh");
  });

  it("verifies visual feedback banner/toast after successful refresh", () => {
    const hubContent = fs.readFileSync(hubFilePath, "utf-8");
    assert.ok(hubContent.includes("refreshToast"), "Must display refresh feedback toast");
    assert.ok(hubContent.includes("Dashboard metrics refreshed successfully"), "Must show informative confirmation message");
  });
});

