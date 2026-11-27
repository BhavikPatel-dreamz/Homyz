import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { parsePublicListingSort, PUBLIC_LISTING_SORT_VALUES } from "@/lib/listings/public-sort";
import { normalizeAmenities } from "@/lib/constants/amenities";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

describe("Sticky Header, Quick Filters, Sorting & Map Sync", () => {
  it("supports all required public listing sort options including newest", () => {
    for (const sort of ["recommended", "price_low", "price_high", "top_rated", "most_reviewed", "newest"]) {
      assert.ok(PUBLIC_LISTING_SORT_VALUES.includes(sort as (typeof PUBLIC_LISTING_SORT_VALUES)[number]));
      assert.equal(parsePublicListingSort(sort), sort);
    }

    const serviceSrc = read("services/listing.service.ts");
    assert.match(serviceSrc, /case "newest":\s*orderBy = \[\{ createdAt: "desc" \}, \{ id: "asc" \}\];/);
    assert.match(serviceSrc, /case "price_low":/);
    assert.match(serviceSrc, /case "price_high":/);
  });

  it("normalizes and matches all quick filter amenities and capabilities on the backend", () => {
    const normalized = normalizeAmenities([
      "self_check_in",
      "free_parking",
      "air_conditioning",
      "wifi",
      "washer",
      "pool",
      "tv",
    ]);
    assert.deepEqual(normalized, [
      "self_check_in",
      "free_parking",
      "air_conditioning",
      "wifi",
      "washer",
      "pool",
      "tv",
    ]);

    const serviceSrc = read("services/listing.service.ts");
    assert.match(serviceSrc, /pool:\s*\["pool",\s*"private_pool",\s*"shared_pool"\]/);
    assert.match(serviceSrc, /tv:\s*\["tv",\s*"smart_tv"\]/);
    assert.match(serviceSrc, /id === "self_check_in"/);
    assert.match(serviceSrc, /filters\.bathrooms === "number" && filters\.bathrooms > 0/);
    assert.match(serviceSrc, /filters\.instantBook === true/);
  });

  it("uses a single-instance sticky filter bar with IntersectionObserver and ResizeObserver without duplicate state", () => {
    const clientSrc = read("app/listings/listings-results-client.tsx");
    assert.match(clientSrc, /filterSentinelRef/);
    assert.match(clientSrc, /filterBarRef/);
    assert.match(clientSrc, /data-listings-filter-bar="true"/);
    assert.match(clientSrc, /new ResizeObserver/);
    assert.match(clientSrc, /homyz:listings-sticky-dock/);

    // Single filter bar instance (not duplicated for inline vs sticky)
    const barMatches = clientSrc.match(/data-listings-filter-bar="true"/g) ?? [];
    assert.equal(barMatches.length, 1);
    assert.match(clientSrc, /zIndex:\s*isFilterDocked \? 39 : 30/);
    assert.match(clientSrc, /relative z-0 grid/);

    const cardSrc = read("components/listings/listing-card.tsx");
    assert.match(cardSrc, /group relative isolate z-0 overflow-hidden/);

    // Dynamic map sticky offset derived from measured header + filter bar height
    assert.match(clientSrc, /const mapStickyTop = headerHeight \+ filterBarHeight \+ 16;/);
    assert.match(clientSrc, /top: `\$\{mapStickyTop\}px`/);
    assert.match(clientSrc, /height: `calc\(100vh - \$\{mapStickyTop \+ 20\}px\)`/);
  });

  it("shares a single effFilters state across quick filters, modal, active chips, and sorting", () => {
    const clientSrc = read("app/listings/listings-results-client.tsx");
    assert.match(clientSrc, /\{effFilters\.featured && \(/);
    assert.match(clientSrc, /const amenities = effFilters\.amenities \?\? \[\];/);
    assert.match(clientSrc, /const bathrooms = effFilters\.bathrooms;/);
    assert.match(clientSrc, /isSelected = effFilters\.instantBook === true;/);
    assert.match(clientSrc, /value=\{effFilters\.sortBy \?\? "recommended"\}/);
    assert.match(clientSrc, /<option value="newest">/);
  });

  it("prevents outdated API or pagination responses from overwriting newer filter/sort selections", () => {
    const clientSrc = read("app/listings/listings-results-client.tsx");
    assert.match(clientSrc, /const querySeqRef = useRef\(0\);/);
    assert.match(clientSrc, /const requestSeq = \+\+querySeqRef\.current;/);
    assert.match(clientSrc, /if \(requestSeq !== querySeqRef\.current\) return;/);
    assert.match(clientSrc, /if \(startSeq !== querySeqRef\.current\) return;/);
    assert.match(clientSrc, /setTotalPages\(resTotalPages\);/);
  });

  it("supports sleek two-row sticky header styling and safe overflow-x-clip on listings page", () => {
    const headerSrc = read("components/header/unified-guest-header.tsx");
    assert.match(headerSrc, /data-guest-header="true"/);
    assert.match(headerSrc, /data-search-expanded=\{isSearchExpanded \? "true" : undefined\}/);
    assert.match(headerSrc, /homyz:listings-sticky-dock/);

    const pageSrc = read("app/listings/page.tsx");
    assert.match(pageSrc, /overflow-x-clip/);
  });
});

