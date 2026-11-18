import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FeaturedCitiesPayloadSchema } from "../lib/cms/content-types";

describe("featured destinations CMS configuration", () => {
  it("supports automatic mode without hard-coded city records", () => {
    const payload = FeaturedCitiesPayloadSchema.parse({
      title: "Trending destinations",
      selectionMode: "AUTOMATIC",
      maxDestinations: 6,
      minListingCount: 2,
      cities: [],
    });

    assert.equal(payload.selectionMode, "AUTOMATIC");
    assert.deepEqual(payload.cities, []);
    assert.equal(payload.enabled, true);
  });

  it("preserves manual order while allowing listing-derived images at render time", () => {
    const payload = FeaturedCitiesPayloadSchema.parse({
      title: "Choose your stay",
      selectionMode: "MANUAL",
      maxDestinations: 4,
      cities: [
        { name: "Riyadh", country: "Saudi Arabia", slug: "riyadh-saudi-arabia", priority: 0 },
        { name: "Jeddah", country: "Saudi Arabia", slug: "jeddah-saudi-arabia", priority: 1 },
      ],
    });

    assert.equal(payload.cities[0]?.name, "Riyadh");
    assert.equal(payload.cities[1]?.imageUrl, "");
  });
});
