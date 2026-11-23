import assert from "node:assert/strict";
import { getCampaignEffectiveStatus, validateCampaignPayload } from "@/lib/cms/campaign-registry";

const payload = validateCampaignPayload({
  campaignType: "PROMOTIONAL_OFFER",
  internalName: "Winter foundation",
  publicTitle: "Winter stays",
  schedule: { startAt: "2030-01-10T00:00:00.000Z", endAt: "2030-01-20T00:00:00.000Z", timezone: "Europe/Paris" },
  funding: { fundingType: "SHARED", plannedDiscountType: "PERCENTAGE", proposedDiscountValue: 10, currency: "SAR", platformSharePercent: 50, hostSharePercent: 50 },
});

assert.equal(getCampaignEffectiveStatus({ publicationState: "DRAFT", schedule: payload.schedule }), "DRAFT");
assert.equal(getCampaignEffectiveStatus({ publicationState: "PUBLISHED", schedule: payload.schedule, now: new Date("2030-01-01T00:00:00Z") }), "SCHEDULED");
assert.equal(getCampaignEffectiveStatus({ publicationState: "PUBLISHED", schedule: payload.schedule, now: new Date("2030-01-15T00:00:00Z") }), "ACTIVE");
assert.equal(getCampaignEffectiveStatus({ publicationState: "PUBLISHED", paused: true, schedule: payload.schedule, now: new Date("2030-01-15T00:00:00Z") }), "PAUSED");
assert.equal(getCampaignEffectiveStatus({ publicationState: "PUBLISHED", schedule: payload.schedule, now: new Date("2030-01-21T00:00:00Z") }), "EXPIRED");

assert.throws(() => validateCampaignPayload({ ...payload, funding: { ...payload.funding, platformSharePercent: 40, hostSharePercent: 50 } }));
console.log("Campaign foundation registry lifecycle checks passed.");
