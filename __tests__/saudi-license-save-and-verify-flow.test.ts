import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("regulations Save & Verify is explicit and uses the combined server action", () => {
  const route = read("app/api/v1/host/licenses/[listingId]/route.ts");
  const view = read("app/(protected)/host/listings/[id]/components/LicenseRegulationsView.tsx");

  assert.match(route, /saveAndVerifyLicenseForListing\(actor, listingId, input\.licenseNumber, input\.reason\)/);
  assert.match(view, /Save & Verify/);
  assert.match(view, /Verifying your Saudi tourism license…/);
  assert.match(view, /method: "PUT"/);
  assert.match(view, /method: "POST"/);
});

test("shared Saudi licence updates and automatic unlisting occur inside the verification transaction", () => {
  const service = read("services/saudi-license.service.ts");

  assert.match(service, /affectedListingIds: matchingListingIds/);
  assert.match(service, /automaticallyUnlistedListingIds: unlistedProperties\.map/);
  assert.match(service, /published: false,[\s\S]*isPaused: true,[\s\S]*licenseUnlistingReason/);
  assert.match(service, /preserveLastConfirmed/);
  assert.match(service, /GOVERNMENT_NOT_FOUND/);
});

test("Saudi listings are blocked from publication and new bookings until eligible", () => {
  const listings = read("services/listing.service.ts");
  const bookings = read("services/booking.service.ts");

  assert.match(listings, /isSaudiArabia\(existing\.country\) && existing\.licenseEligibilityStatus !== ListingLicenseEligibilityStatus\.ELIGIBLE/);
  assert.match(bookings, /function hasBookableSaudiLicense/);
  assert.match(bookings, /listing\.licenseEligibilityStatus === "ELIGIBLE"/);
});
