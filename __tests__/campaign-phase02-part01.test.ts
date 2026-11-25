import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateCampaignDiscountAmount } from "@/services/campaign-discount.service";
import { calculateBookingPrice } from "@/services/pricing.service";
import type { CampaignPayload } from "@/lib/cms/campaign-registry";

function campaign(offer: Partial<CampaignPayload["offer"]>): CampaignPayload {
  return {
    campaignName: "Phase 02 test campaign",
    campaignType: "AUTOMATIC_DISCOUNT",
    publicHeading: "Campaign",
    subtitle: "",
    description: "",
    slug: "phase-02-test",
    coverImageAssetId: null,
    coverImageUrl: "",
    coverImageAlt: "",
    promotionalLabel: "Campaign discount",
    cta: { label: "", targetType: "NONE", targetReference: "" },
    schedule: { startImmediately: true, startAt: null, endAt: null, timezone: "UTC" },
    propertySelection: { selectionMethod: "MANUAL", filters: { country: null, city: null, category: null, amenities: [], minPrice: null, maxPrice: null, featuredOnly: false, minRating: null }, manualPropertyIds: [] },
    audience: { audienceType: "ALL", visitorCountries: [] },
    offer: {
      discountType: "PERCENTAGE",
      discountValue: 10,
      currency: "SAR",
      fundingSource: "HOMYZ",
      platformSharePercent: null,
      hostSharePercent: null,
      maxDiscountPerBooking: null,
      minBookingAmount: null,
      minStayNights: null,
      couponCode: null,
      budget: null,
      maxTotalRedemptions: null,
      maxRedemptionsPerGuest: null,
      allowHostDiscountCombinations: false,
      ...offer,
    },
  };
}

describe("Phase 02 / Part 01 campaign pricing", () => {
  it("calculates percentage and fixed discounts in minor units and caps them", () => {
    assert.equal(calculateCampaignDiscountAmount(campaign({ discountType: "PERCENTAGE", discountValue: 10 }), 100_000), 10_000);
    assert.equal(calculateCampaignDiscountAmount(campaign({ discountType: "FIXED_AMOUNT", discountValue: 150 }), 100_000), 15_000);
    assert.equal(calculateCampaignDiscountAmount(campaign({ discountType: "FIXED_AMOUNT", discountValue: 1_500 }), 100_000), 100_000);
    assert.equal(calculateCampaignDiscountAmount(campaign({ discountType: "PERCENTAGE", discountValue: 20, maxDiscountPerBooking: 75 }), 100_000), 7_500);
  });

  it("keeps the host discount and applies a compatible campaign to its reduced accommodation base", async () => {
    const quote = await calculateBookingPrice({
      checkIn: "2026-12-01",
      checkOut: "2026-12-08",
      weekdayBasePrice: 10_000,
      discounts: { weekly: { enabled: true, percentage: 10 } },
      currency: "SAR",
      hostServiceFeePercentage: 0,
      campaignDiscount: { id: "campaign-1", label: "Campaign", type: "AUTOMATIC", amount: 6_300 },
    });
    assert.equal(quote.selectedDiscount?.type, "WEEKLY");
    assert.equal(quote.appliedDiscount?.amount, 7_000);
    assert.equal(quote.campaignDiscount?.amount, 6_300);
    assert.equal(quote.accommodationSubtotal, 56_700);
  });

  it("uses an exclusive campaign instead of an incompatible host discount without stacking it", async () => {
    const quote = await calculateBookingPrice({
      checkIn: "2026-12-01",
      checkOut: "2026-12-08",
      weekdayBasePrice: 10_000,
      discounts: { weekly: { enabled: true, percentage: 10 } },
      currency: "SAR",
      hostServiceFeePercentage: 0,
      ignoreHostDiscounts: true,
      campaignDiscount: { id: "campaign-1", label: "Campaign", type: "COUPON", amount: 14_000 },
    });
    assert.equal(quote.selectedDiscount, null);
    assert.equal(quote.appliedDiscount, null);
    assert.equal(quote.campaignDiscount?.amount, 14_000);
    assert.equal(quote.discountAmount, 14_000);
    assert.equal(quote.accommodationSubtotal, 56_000);
  });
});
