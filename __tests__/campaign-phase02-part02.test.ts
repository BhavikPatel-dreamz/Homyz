import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allocateCampaignFunding } from "@/lib/campaign/financial-allocation";
import { calculateBookingPrice } from "@/services/pricing.service";

describe("Phase 02 / Part 02 campaign funding", () => {
  it("allocates Homyz, Host, and shared campaign funding in integer minor units", () => {
    assert.deepEqual(
      allocateCampaignFunding({ fundingSource: "HOMYZ", hostSharePercent: null, platformSharePercent: null }, 10_001),
      { fundingSource: "HOMYZ", campaignDiscountAmount: 10_001, hostContributionAmount: 0, homyzContributionAmount: 10_001 },
    );
    assert.deepEqual(
      allocateCampaignFunding({ fundingSource: "HOST", hostSharePercent: null, platformSharePercent: null }, 10_001),
      { fundingSource: "HOST", campaignDiscountAmount: 10_001, hostContributionAmount: 10_001, homyzContributionAmount: 0 },
    );
    assert.deepEqual(
      allocateCampaignFunding({ fundingSource: "SHARED", hostSharePercent: 40, platformSharePercent: 60 }, 10_001),
      { fundingSource: "SHARED", campaignDiscountAmount: 10_001, hostContributionAmount: 4_000, homyzContributionAmount: 6_001 },
    );
  });

  it("preserves contractual host revenue only for the Homyz-funded portion while commission follows it", async () => {
    const base = {
      checkIn: "2026-12-01",
      checkOut: "2026-12-02",
      weekdayBasePrice: 100_000,
      currency: "SAR",
      hostServiceFeePercentage: 15,
      campaignDiscount: { id: "campaign", label: "Campaign", type: "AUTOMATIC" as const, amount: 10_000 },
    };
    const [homyz, host, shared] = await Promise.all([
      calculateBookingPrice({ ...base, campaignFunding: { hostContributionAmount: 0, homyzContributionAmount: 10_000 } }),
      calculateBookingPrice({ ...base, campaignFunding: { hostContributionAmount: 10_000, homyzContributionAmount: 0 } }),
      calculateBookingPrice({ ...base, campaignFunding: { hostContributionAmount: 4_000, homyzContributionAmount: 6_000 } }),
    ]);

    assert.equal(homyz.guestTotal, 90_000);
    assert.equal(homyz.payoutBreakdown.accommodationSubtotal, 100_000);
    assert.equal(homyz.hostServiceFee, 15_000);
    assert.equal(homyz.payoutBreakdown.netHostPayout, 85_000);

    assert.equal(host.payoutBreakdown.accommodationSubtotal, 90_000);
    assert.equal(host.hostServiceFee, 13_500);
    assert.equal(host.payoutBreakdown.netHostPayout, 76_500);

    assert.equal(shared.payoutBreakdown.accommodationSubtotal, 96_000);
    assert.equal(shared.hostServiceFee, 14_400);
    assert.equal(shared.payoutBreakdown.netHostPayout, 81_600);
  });
});
