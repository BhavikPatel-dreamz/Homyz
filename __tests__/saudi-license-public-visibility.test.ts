import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isPubliclyBookableListing, hasValidPublicListingLicense } from "@/lib/listings/public-visibility";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("hasValidPublicListingLicense and isPubliclyBookableListing block unverified Saudi listings", () => {
  assert.equal(
    hasValidPublicListingLicense({ country: "Saudi Arabia", licenseEligibilityStatus: "NOT_REQUIRED" }),
    false,
  );
  assert.equal(
    hasValidPublicListingLicense({ country: "Saudi Arabia - SA", licenseEligibilityStatus: "EXPIRED" }),
    false,
  );
  assert.equal(
    hasValidPublicListingLicense({ country: "Saudi Arabia - SA", licenseEligibilityStatus: "ELIGIBLE" }),
    true,
  );
  assert.equal(
    hasValidPublicListingLicense({ country: "United Kingdom", licenseEligibilityStatus: "NOT_REQUIRED" }),
    true,
  );
  assert.equal(
    isPubliclyBookableListing({
      published: true,
      status: "ACTIVE",
      isPaused: false,
      deletedAt: null,
      country: "Saudi Arabia",
      licenseEligibilityStatus: "NOT_REQUIRED",
    }),
    false,
  );
  assert.equal(
    isPubliclyBookableListing({
      published: true,
      status: "ACTIVE",
      isPaused: false,
      deletedAt: null,
      country: "Saudi Arabia - SA",
      licenseEligibilityStatus: "ELIGIBLE",
    }),
    true,
  );
});

test("all client-facing listing surfaces apply the shared Saudi license visibility filter", () => {
  for (const file of [
    "services/listing.service.ts",
    "services/homepage.service.ts",
    "services/homepage-sections.service.ts",
    "services/featured-destinations.service.ts",
    "services/favorite.service.ts",
    "services/user.service.ts",
    "services/sitemap.service.ts",
    "app/api/v1/listings/search-suggest/route.ts",
    "app/api/v1/listings/[id]/booked-dates/route.ts",
  ]) {
    assert.match(read(file), /PUBLIC_LISTING_VISIBILITY_WHERE|isPubliclyBookableListing/, `${file} must enforce public listing license visibility`);
  }
  assert.match(read("services/host-listing-performance.service.ts"), /SAUDI_LICENSE_BOOKABLE_WHERE/);
});

test("quote path uses cached quote listing, parallelizes lookups, and skips anonymous auth resolution", () => {
  const quoteRoute = read("app/api/v1/listings/[id]/quote/route.ts");
  const bookingService = read("services/booking.service.ts");

  assert.match(quoteRoute, /hasSessionCredentials/);
  assert.match(quoteRoute, /Promise\.all/);
  assert.match(bookingService, /getCachedQuoteListing/);
  assert.match(bookingService, /overlappingBookingPromise/);
});

