import assert from "node:assert/strict";
import {
  DEFAULT_CAMPAIGN_APPEARANCE,
  resolveCampaignAppearance,
  validateCampaignPayload,
} from "@/lib/cms/campaign-registry";

const base = {
  campaignName: "Appearance test",
  campaignType: "MARKETING" as const,
  publicHeading: "Readable stays",
  slug: "appearance-test",
};

const legacy = validateCampaignPayload(base);
assert.deepEqual(legacy.appearance, DEFAULT_CAMPAIGN_APPEARANCE, "legacy campaigns resolve readable defaults");

const custom = validateCampaignPayload({
  ...base,
  appearance: {
    ...DEFAULT_CAMPAIGN_APPEARANCE,
    headlineColor: "#ff00aa",
    overlayOpacity: 80,
  },
});
assert.equal(custom.appearance?.headlineColor, "#FF00AA", "valid hex values are canonicalized");
assert.equal(custom.appearance?.overlayOpacity, 80);

assert.throws(() => validateCampaignPayload({
  ...base,
  appearance: { ...DEFAULT_CAMPAIGN_APPEARANCE, headlineColor: "red" },
}), /HEX color/);
assert.throws(() => validateCampaignPayload({
  ...base,
  appearance: { ...DEFAULT_CAMPAIGN_APPEARANCE, overlayOpacity: 81 },
}));

assert.deepEqual(resolveCampaignAppearance({ headlineColor: "invalid" }), DEFAULT_CAMPAIGN_APPEARANCE);
console.log("Campaign appearance validation and backwards-compatible defaults passed.");
