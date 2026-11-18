import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { selectFeaturedDestinations } from "../lib/featured-destinations/selection";

describe("featured destination selection policy", () => {
  const pinned = [{ key: "SA::riyadh" }, { key: "SA::makkah" }];
  const automatic = [{ key: "SA::riyadh" }, { key: "SA::jeddah" }, { key: "IN::surat" }];

  it("manual mode keeps only the explicit pin order", () => {
    assert.deepEqual(selectFeaturedDestinations({ mode: "MANUAL", maxDestinations: 6, pinned, automatic }), pinned);
  });

  it("hybrid mode pins zero-listing destinations first and fills without duplicates", () => {
    assert.deepEqual(selectFeaturedDestinations({ mode: "HYBRID", maxDestinations: 4, pinned, automatic }).map((item) => item.key), ["SA::riyadh", "SA::makkah", "SA::jeddah", "IN::surat"]);
  });

  it("automatic mode ignores pins and applies its configured maximum", () => {
    assert.deepEqual(selectFeaturedDestinations({ mode: "AUTOMATIC", maxDestinations: 2, pinned, automatic }).map((item) => item.key), ["SA::riyadh", "SA::jeddah"]);
  });
});
