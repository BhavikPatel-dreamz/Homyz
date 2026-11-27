import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  dbMinorToDisplayMax,
  dbMinorToDisplayMin,
  dbMinorToDisplayPrice,
  displayMajorToDbMinor,
  formatDisplayFilterPrice,
  getDisplayPriceBounds,
  resolveAppliedDisplayPriceRange,
  toPriceQueryParams,
} from "@/lib/listings/price-filter";

describe("Price Range Filter Helpers & State Management", () => {
  it("derives default min and max from search inventory bounds", () => {
    const bounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "SAR");
    assert.deepEqual(bounds, {
      availableMin: 59,
      availableMax: 919,
      hasPriceRange: true,
    });

    // Fractional minor units always encompass the full inventory (floor min, ceil max)
    const fractionalBounds = getDisplayPriceBounds({ min: 5975, max: 91925 }, "SAR");
    assert.deepEqual(fractionalBounds, {
      availableMin: 59,
      availableMax: 920,
      hasPriceRange: true,
    });
  });

  it("preserves applied custom price range and restores it when reopening the modal", () => {
    const bounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "SAR");

    // Apply SAR 259 – SAR 683
    const query = toPriceQueryParams({
      minPrice: 259,
      maxPrice: 683,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(query, { minPrice: 25900, maxPrice: 68300 });

    // Reopen modal from persisted/applied state
    const reopened = resolveAppliedDisplayPriceRange({
      appliedMinMinor: query.minPrice ?? undefined,
      appliedMaxMinor: query.maxPrice ?? undefined,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(reopened, { minPrice: 259, maxPrice: 683 });
  });

  it("modifies an existing selected price range and handles single-sided bounds", () => {
    const bounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "SAR");

    // Only min modified
    const minOnlyQuery = toPriceQueryParams({
      minPrice: 259,
      maxPrice: 919,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(minOnlyQuery, { minPrice: 25900, maxPrice: null });

    const reopenedMinOnly = resolveAppliedDisplayPriceRange({
      appliedMinMinor: minOnlyQuery.minPrice ?? undefined,
      appliedMaxMinor: undefined,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(reopenedMinOnly, { minPrice: 259, maxPrice: 919 });

    // Only max modified
    const maxOnlyQuery = toPriceQueryParams({
      minPrice: 59,
      maxPrice: 683,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(maxOnlyQuery, { minPrice: null, maxPrice: 68300 });
  });

  it("removes custom price query params when restoring the full default range", () => {
    const bounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "SAR");

    const restored = toPriceQueryParams({
      minPrice: bounds.availableMin,
      maxPrice: bounds.availableMax,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(restored, { minPrice: null, maxPrice: null });
  });

  it("prevents invalid ranges where minimum exceeds maximum", () => {
    const bounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "SAR");

    const clampedQuery = toPriceQueryParams({
      minPrice: 700,
      maxPrice: 400,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(clampedQuery, { minPrice: 70000, maxPrice: 70000 });

    const clampedReopen = resolveAppliedDisplayPriceRange({
      appliedMinMinor: 70000,
      appliedMaxMinor: 40000,
      ...bounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(clampedReopen, { minPrice: 700, maxPrice: 700 });
  });

  it("retains valid applied range and clamps safely when destination price bounds change", () => {
    // Applied SAR 259 – SAR 683 in Riyadh (59 – 919), then destination changes to Jeddah (150 – 1200)
    const jeddahBounds = getDisplayPriceBounds({ min: 15000, max: 120000 }, "SAR");
    const retained = resolveAppliedDisplayPriceRange({
      appliedMinMinor: 25900,
      appliedMaxMinor: 68300,
      ...jeddahBounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(retained, { minPrice: 259, maxPrice: 683 });

    // Destination changes to AlUla (400 – 1500): min clamps to 400, valid max 683 retained
    const alUlaBounds = getDisplayPriceBounds({ min: 40000, max: 150000 }, "SAR");
    const partiallyClamped = resolveAppliedDisplayPriceRange({
      appliedMinMinor: 25900,
      appliedMaxMinor: 68300,
      ...alUlaBounds,
      displayCurrency: "SAR",
    });
    assert.deepEqual(partiallyClamped, { minPrice: 400, maxPrice: 683 });
  });

  it("handles zero or flat price bounds without dropping existing applied filters", () => {
    const zeroBounds = getDisplayPriceBounds({ min: 0, max: 0 }, "SAR");
    assert.equal(zeroBounds.hasPriceRange, false);

    const preserved = toPriceQueryParams({
      minPrice: 259,
      maxPrice: 683,
      ...zeroBounds,
      displayCurrency: "SAR",
      fallbackMinMinor: 25900,
      fallbackMaxMinor: 68300,
    });
    assert.deepEqual(preserved, { minPrice: 25900, maxPrice: 68300 });

    const cleared = toPriceQueryParams({
      minPrice: undefined,
      maxPrice: undefined,
      ...zeroBounds,
      displayCurrency: "SAR",
      fallbackMinMinor: 25900,
      fallbackMaxMinor: 68300,
    });
    assert.deepEqual(cleared, { minPrice: null, maxPrice: null });
  });

  it("converts consistently across display currencies (SAR <-> USD)", () => {
    const usdBounds = getDisplayPriceBounds({ min: 5900, max: 91900 }, "USD");
    assert.equal(usdBounds.availableMin, dbMinorToDisplayMin(5900, "USD"));
    assert.equal(usdBounds.availableMax, dbMinorToDisplayMax(91900, "USD"));
    assert.equal(usdBounds.hasPriceRange, true);

    const query = toPriceQueryParams({
      minPrice: 50,
      maxPrice: 200,
      ...usdBounds,
      displayCurrency: "USD",
    });
    assert.equal(query.minPrice, displayMajorToDbMinor(50, "USD"));
    assert.equal(query.maxPrice, displayMajorToDbMinor(200, "USD"));
    assert.equal(dbMinorToDisplayPrice(query.minPrice!, "USD"), 50);
    assert.equal(dbMinorToDisplayPrice(query.maxPrice!, "USD"), 200);

    assert.equal(formatDisplayFilterPrice(259, "SAR"), "SAR 259");
    assert.equal(formatDisplayFilterPrice(50, "USD"), "$50");
  });
});

describe("Price Range Filter Wiring & Architecture Contracts", () => {
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

  it("calculates backend priceRange using search context without modal/price filters", () => {
    const serviceSrc = read("services/listing.service.ts");
    assert.match(serviceSrc, /contextBaseClauses/);
    assert.match(serviceSrc, /modalFilterClauses/);
    assert.match(serviceSrc, /const availablePriceWhere: Prisma\.ListingWhereInput = \{ AND: contextAndClauses \}/);
    assert.match(serviceSrc, /where: \{ AND: contextAndClauses \}/);

    const apiRouteSrc = read("app/api/v1/listings/route.ts");
    assert.match(apiRouteSrc, /const includePriceRange = sp\.get\("includePriceRange"\) === "true" && !countOnly;/);
    assert.match(apiRouteSrc, /minPrice !== undefined \|\| maxPrice !== undefined/);
  });

  it("preserves applied price filters and independent availablePriceRange in ListingsResultsClient", () => {
    const clientSrc = read("app/listings/listings-results-client.tsx");
    assert.match(clientSrc, /const \[availablePriceRange, setAvailablePriceRange\] = useState/);
    assert.match(clientSrc, /const effFilters = activeFilters \|\| currentFilters;/);
    assert.match(clientSrc, /minPrice: initialPriceRange\.minPrice/);
    assert.match(clientSrc, /maxPrice: initialPriceRange\.maxPrice/);
    assert.match(clientSrc, /availablePriceRange=\{availablePriceRange\}/);
    assert.match(clientSrc, /hasAppliedPriceFilter && appliedPriceChipLabel/);
    assert.match(clientSrc, /executeFilterQuery\(\{ minPrice: null, maxPrice: null \}\)/);
    assert.match(clientSrc, /toPriceQueryParams\(/);
  });

  it("supports step=1 smooth slider, bidirectional inputs, drag debounce, and shared query logic in ListingFilterModal", () => {
    const modalSrc = read("components/listings/listing-filter-modal.tsx");
    assert.match(modalSrc, /step=\{1\}/);
    assert.match(modalSrc, /isDraggingRange/);
    assert.match(modalSrc, /handleManualInputChange/);
    assert.match(modalSrc, /commitPriceInput/);
    assert.match(modalSrc, /resetPriceToDefault/);
    assert.match(modalSrc, /toPriceQueryParams\(/);
    assert.match(modalSrc, /if \(!controller\.signal\.aborted\) setIsCounting\(false\);/);
  });

  it("retains active URL filters when changing destination in HeaderSearchContext", () => {
    const headerCtxSrc = read("components/header/header-search-context.tsx");
    assert.match(headerCtxSrc, /pathname === "\/listings"\s*\?\s*window\.location\.search/);
  });
});

