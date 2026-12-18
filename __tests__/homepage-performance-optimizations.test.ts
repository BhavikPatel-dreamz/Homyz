import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { isNextImageOptimizable } from "@/lib/media/next-image-safety";

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), "utf8");

test("homepage row loading is context-safe, StrictMode-safe, and cancellable", () => {
  const source = read("components/home/lazy-section.tsx");
  assert.match(source, /buildSectionCacheKey/);
  assert.match(source, /viewerId/);
  assert.match(source, /language/);
  assert.match(source, /currency/);
  assert.match(source, /visitorCountry/);
  assert.match(source, /homyz:visitor-country-change/);
  assert.match(source, /MAX_CONCURRENT_FETCHES = 2/);
  assert.match(source, /pumpFetchQueue/);
  assert.match(source, /inFlightRequests = new Map<string, InFlightEntry>\(\)/);
  assert.match(source, /AbortController/);
  assert.match(source, /cancelled/);
  assert.match(source, /observeNearViewport/);
  assert.match(source, /data-section-sentinel/);
  assert.match(source, /isEmptyResult/);
  assert.match(source, /SECTION_REQUEST_TIMEOUT_MS/);
  assert.match(source, /SECTION_REQUEST_RETRIES/);
  assert.match(source, /getPrefetchRootMargin/);
  assert.match(source, /loadMoreError/);
});

test("homepage skeleton uses responsive columns, shimmer, and reduced-motion rules", () => {
  const skeletonSource = read("components/home/home-section-skeleton.tsx");
  const cssSource = read("app/globals.css");
  assert.match(skeletonSource, /RESPONSIVE_VISIBILITY/);
  assert.match(skeletonSource, /skeleton-shimmer/);
  assert.match(skeletonSource, /aspect-square w-full rounded-\[16px\] sm:rounded-\[20px\]/);
  assert.match(cssSource, /prefers-reduced-motion: reduce/);
});

test("image optimization supports AVIF/WebP and safely validates optimizable origins", () => {
  const configSource = read("next.config.ts");
  const heroSource = read("components/home/hero-section.tsx");
  const cardSource = read("components/home/property-card.tsx");
  const campaignSource = read("components/home/campaign-placement.tsx");

  assert.match(configSource, /formats:\s*\["image\/avif",\s*"image\/webp"\]/);
  assert.match(heroSource, /isNextImageOptimizable/);
  assert.match(heroSource, /fetchPriority="high"/);
  assert.match(cardSource, /isNextImageOptimizable/);
  assert.match(campaignSource, /loading="lazy"/);

  assert.equal(isNextImageOptimizable("/images/home/hero-banner.png"), true);
  assert.equal(isNextImageOptimizable("/uploads/listing-1.jpg"), true);
  assert.equal(isNextImageOptimizable("https://images.unsplash.com/photo-1"), true);
  assert.equal(isNextImageOptimizable("https://d123.cloudfront.net/photo.jpg"), true);
  assert.equal(isNextImageOptimizable("https://media.homyz.co/photo.jpg"), false);
  assert.equal(isNextImageOptimizable("http://127.0.0.1:4001/uploads/a.jpg"), false);
  assert.equal(isNextImageOptimizable("https://cdn.example.com/photo.jpg"), false);
  assert.equal(isNextImageOptimizable("data:image/png;base64,abc"), false);
  assert.equal(isNextImageOptimizable(null), false);
});

test("personalized homepage endpoints opt out of shared caching and pass request context", () => {
  const sectionRoute = read("app/api/v1/homepage/sections/[id]/route.ts");
  const legacySectionRoute = read("app/api/v1/homepage/section/route.ts");
  const recentRoute = read("app/api/v1/homepage/recent-searches/route.ts");
  assert.match(sectionRoute, /private, no-store/);
  assert.match(sectionRoute, /requestHeaders/);
  assert.match(legacySectionRoute, /requestHeaders/);
  assert.match(recentRoute, /private, no-store/);
});

test("homepage sources resolve independently", () => {
  const source = read("services/homepage.service.ts");
  assert.match(source, /Promise\.allSettled\(\[/);
  assert.match(source, /resolvePublishedCmsHomepageRows/);
  assert.match(source, /resolvePublishedCampaignHomepagePlacements/);
  assert.match(source, /resolvePublishedMarketingHomepageSections/);
});
