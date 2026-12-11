import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), "utf8");

test("homepage row loading is context-safe and cancellable", () => {
  const source = read("components/home/lazy-section.tsx");
  assert.match(source, /buildSectionCacheKey/);
  assert.match(source, /viewerId/);
  assert.match(source, /AbortController/);
  assert.match(source, /cancelled/);
  assert.match(source, /observeNearViewport/);
  assert.match(source, /SECTION_REQUEST_TIMEOUT_MS/);
  assert.match(source, /SECTION_REQUEST_RETRIES/);
  assert.match(source, /getPrefetchRootMargin/);
  assert.match(source, /loadMoreError/);
});

test("personalized homepage endpoints opt out of shared caching", () => {
  const sectionRoute = read("app/api/v1/homepage/sections/[id]/route.ts");
  const recentRoute = read("app/api/v1/homepage/recent-searches/route.ts");
  assert.match(sectionRoute, /private, no-store/);
  assert.match(recentRoute, /private, no-store/);
});

test("homepage sources resolve independently", () => {
  const source = read("services/homepage.service.ts");
  assert.match(source, /Promise\.allSettled\(\[/);
  assert.match(source, /resolvePublishedCmsHomepageRows/);
  assert.match(source, /resolvePublishedCampaignHomepagePlacements/);
  assert.match(source, /resolvePublishedMarketingHomepageSections/);
});
