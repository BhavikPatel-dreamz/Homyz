import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getCampaignFinancialTermsFingerprint,
  type CampaignPayload,
} from "@/lib/cms/campaign-registry";

function campaign(): CampaignPayload {
  return {
    campaignName: "Consent test",
    campaignType: "COUPON",
    publicHeading: "Save on stays",
    subtitle: "Editorial copy",
    description: "Editorial description",
    slug: "consent-test",
    coverImageAssetId: null,
    coverImageUrl: "https://example.test/cover-a.jpg",
    coverImageAlt: "Cover",
    promotionalLabel: "15% off",
    cta: { label: "Explore", targetType: "CAMPAIGN_PROPERTIES", targetReference: "" },
    schedule: { startImmediately: true, startAt: null, endAt: null, timezone: "UTC" },
    propertySelection: { selectionMethod: "MANUAL", filters: { country: null, city: null, category: null, amenities: [], minPrice: null, maxPrice: null, featuredOnly: false, minRating: null }, manualPropertyIds: ["listing-a"] },
    audience: { audienceType: "ALL", visitorCountries: [] },
    offer: {
      discountType: "PERCENTAGE",
      discountValue: 15,
      currency: "SAR",
      fundingSource: "SHARED",
      platformSharePercent: 50,
      hostSharePercent: 50,
      maxDiscountPerBooking: 300,
      minBookingAmount: 500,
      minStayNights: 2,
      couponCode: "CONSENT15",
      budget: 10_000,
      maxTotalRedemptions: 50,
      maxRedemptionsPerGuest: 1,
      allowHostDiscountCombinations: false,
    },
  };
}

describe("campaign host financial consent", () => {
  it("preserves consent across editorial-only revisions", () => {
    const accepted = campaign();
    const editorialRevision = {
      ...accepted,
      publicHeading: "A new headline",
      coverImageUrl: "https://example.test/cover-b.jpg",
      cta: { label: "Browse", targetType: "INTERNAL_PAGE" as const, targetReference: "/listings" },
    };
    assert.equal(
      getCampaignFinancialTermsFingerprint(accepted),
      getCampaignFinancialTermsFingerprint(editorialRevision),
    );
  });

  it("requires renewed consent when a financial term changes", () => {
    const accepted = campaign();
    const changedFunding = {
      ...accepted,
      offer: { ...accepted.offer, hostSharePercent: 60, platformSharePercent: 40 },
    };
    assert.notEqual(
      getCampaignFinancialTermsFingerprint(accepted),
      getCampaignFinancialTermsFingerprint(changedFunding),
    );
  });
});
