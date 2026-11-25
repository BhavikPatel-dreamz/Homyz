import "dotenv/config";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateCampaignDiscountAmount } from "@/services/campaign-discount.service";
import { ExchangeRateService } from "@/services/currency/exchange-rate.service";
import type { CampaignPayload } from "@/lib/cms/campaign-registry";
import type { ExchangeRateProvider, ExchangeRateSnapshot } from "@/services/currency/currency-contracts";

const snapshot: ExchangeRateSnapshot = {
  baseCurrency: "SAR",
  rates: { SAR: 1, AED: 0.9793333333, USD: 1 / 3.75, EUR: 0.2469, GBP: 0.2083, INR: 22.5 },
  fetchedAt: "2026-11-25T00:00:00.000Z",
  source: "TEST_SNAPSHOT",
  isStale: false,
  ttlSeconds: 3600,
};

const provider: ExchangeRateProvider = {
  name: "test",
  async getLatestRates() { return snapshot; },
  async getHistoricalRates() { return snapshot; },
};

function campaign(offer: Partial<CampaignPayload["offer"]>): CampaignPayload {
  return {
    campaignName: "Multi-currency test",
    campaignType: "COUPON",
    publicHeading: "Campaign",
    subtitle: "",
    description: "",
    slug: "multi-currency-test",
    coverImageAssetId: null,
    coverImageUrl: "",
    coverImageAlt: "",
    promotionalLabel: "Campaign",
    cta: { label: "", targetType: "NONE", targetReference: "" },
    schedule: { startImmediately: true, startAt: null, endAt: null, timezone: "UTC" },
    propertySelection: { selectionMethod: "MANUAL", filters: { country: null, city: null, category: null, amenities: [], minPrice: null, maxPrice: null, featuredOnly: false, minRating: null }, manualPropertyIds: [] },
    audience: { audienceType: "ALL", visitorCountries: [] },
    offer: {
      discountType: "PERCENTAGE",
      discountValue: 15,
      currency: "SAR",
      fundingSource: "HOMYZ",
      platformSharePercent: null,
      hostSharePercent: null,
      maxDiscountPerBooking: 300,
      minBookingAmount: 500,
      minStayNights: 2,
      couponCode: "MULTI15",
      budget: 1_000,
      maxTotalRedemptions: null,
      maxRedemptionsPerGuest: null,
      allowHostDiscountCombinations: false,
      ...offer,
    },
  };
}

describe("campaign multi-currency conversion", () => {
  it("uses one server-side snapshot to convert SAR conditions into AED and INR", async () => {
    const fx = new ExchangeRateService(provider);
    const context = await fx.createConversionContext();

    const minimumAed = context.convertAmount({ amountCents: 50_000, fromCurrency: "SAR", toCurrency: "AED" });
    const fixedAed = context.convertAmount({ amountCents: 10_000, fromCurrency: "SAR", toCurrency: "AED" });
    const minimumInr = context.convertAmount({ amountCents: 50_000, fromCurrency: "SAR", toCurrency: "INR" });

    assert.equal(minimumAed.convertedAmountCents, 48_967);
    assert.equal(fixedAed.convertedAmountCents, 9_793);
    assert.equal(minimumInr.convertedAmountCents, 1_125_000);
    assert.equal(minimumAed.rateDateKey, fixedAed.rateDateKey);
    assert.equal(minimumAed.rateSource, "TEST_SNAPSHOT");
  });

  it("applies converted fixed amounts and caps percentage discounts in the booking currency", () => {
    const fixed = calculateCampaignDiscountAmount(
      campaign({ discountType: "FIXED_AMOUNT", discountValue: 100, maxDiscountPerBooking: null }),
      50_000,
      { fixedDiscountAmount: 9_793 },
    );
    const cappedPercentage = calculateCampaignDiscountAmount(
      campaign({ discountType: "PERCENTAGE", discountValue: 15, maxDiscountPerBooking: 300 }),
      300_000,
      { maximumDiscountAmount: 29_380 },
    );

    assert.equal(fixed, 9_793);
    assert.equal(cappedPercentage, 29_380);
  });

  it("fails safely when a supported currency has no provider rate", async () => {
    const fx = new ExchangeRateService({
      ...provider,
      async getLatestRates() { return { ...snapshot, rates: { SAR: 1, AED: 0.9793333333 } }; },
    });
    const context = await fx.createConversionContext();
    assert.throws(
      () => context.convertAmount({ amountCents: 100, fromCurrency: "SAR", toCurrency: "INR" }),
      /temporarily unavailable/,
    );
  });
});
