import assert from "node:assert/strict";
import test from "node:test";
import { ownsReservedInformationLandingRoute } from "./route-ownership";

test("reserved literal routes allow only their canonical Information landing owner", () => {
  for (const slug of ["home", "help", "hosting-resources", "about", "become-a-host", "contact-support", "hosting"]) {
    assert.equal(ownsReservedInformationLandingRoute({ slug, kind: "LANDING" }, slug), true);
    assert.equal(ownsReservedInformationLandingRoute({ slug, kind: "LANDING", pageSettings: { slug } }, slug), true);
  }

  assert.equal(ownsReservedInformationLandingRoute({ slug: "trust-and-safety", kind: "LANDING", pageSettings: { slug: "safety" } }, "safety"), true);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "cancellation-and-refunds", kind: "LANDING", pageSettings: { slug: "cancellation-policy" } }, "cancellation-policy"), true);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "safety", kind: "LANDING" }, "safety"), false);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "cancellation-policy", kind: "LANDING" }, "cancellation-policy"), false);

  assert.equal(ownsReservedInformationLandingRoute({ slug: "about", kind: "ARTICLE" }, "about"), false);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "different-page", kind: "LANDING" }, "about"), false);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "about", kind: "LANDING", pageSettings: { slug: "custom-about" } }, "about"), false);
  assert.equal(ownsReservedInformationLandingRoute({ slug: "admin", kind: "LANDING" }, "admin"), false);
});
