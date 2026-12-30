import assert from "node:assert/strict";
import { test } from "node:test";
import { informationCardPath } from "./paths";

test("discovery links preserve article categories and cross-center destinations", () => {
  assert.equal(informationCardPath({ slug: "booking", kind: "ARTICLE", audience: "GUEST", categorySlug: "reservations" }), "/help/reservations/booking");
  assert.equal(informationCardPath({ slug: "pricing", kind: "ARTICLE", audience: "HOST", categorySlug: "listings" }, "/help"), "/hosting-resources/listings/pricing");
  assert.equal(informationCardPath({ slug: "rules", kind: "POLICY", audience: "HOST" }), "/policies/rules");
  assert.equal(informationCardPath({ slug: "about", kind: "LANDING" }), "/about");
  assert.equal(informationCardPath({ slug: "cancellation-and-refunds", kind: "LANDING" }), "/cancellation-policy");
  assert.equal(informationCardPath({ slug: "trust-and-safety", kind: "LANDING" }), "/safety");
  assert.equal(informationCardPath({ slug: "listings", audience: "HOST" }), "/hosting-resources/listings");
});
