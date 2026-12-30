import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCompletedNights,
  calculateEffectiveRewardPercent,
  calculateRefundClawbackPoints,
  calculateStayPoints,
  DEFAULT_HOMYZ_REWARDS_CONFIG,
  getExpirationDate,
  getLiabilityAssessment,
  getTierRules,
  isBookingEligibleCurrencyAndFullyPaid,
  isCreditEligible,
  isPointsExpired,
  pointsToSar,
  resolveCheckoutTimestamp,
  resolveRewardsTier,
  rewardsConfigUpdateSchema,
} from "./rewards-config";

test("completed nights and membership tier boundaries match authoritative doc #37", () => {
  assert.equal(calculateCompletedNights(new Date("2026-05-01T00:00:00Z"), new Date("2026-05-05T00:00:00Z")), 4);
  assert.equal(calculateCompletedNights(new Date("2026-05-05T00:00:00Z"), new Date("2026-05-01T00:00:00Z")), 0);

  assert.equal(resolveRewardsTier(0), "EXPLORER");
  assert.equal(resolveRewardsTier(4), "EXPLORER");
  assert.equal(resolveRewardsTier(5), "VOYAGER");
  assert.equal(resolveRewardsTier(14), "VOYAGER");
  assert.equal(resolveRewardsTier(15), "AMBASSADOR");
  assert.equal(resolveRewardsTier(40), "AMBASSADOR");
});

test("points earning multipliers, SAR conversion, and liability math prevent misconfiguration", () => {
  assert.equal(calculateStayPoints(1000, "EXPLORER"), 0);
  assert.equal(calculateStayPoints(1000, "VOYAGER"), 1500);
  assert.equal(calculateStayPoints(1000, "AMBASSADOR"), 2000);
  assert.equal(calculateStayPoints(0, "AMBASSADOR"), 0);
  assert.equal(calculateStayPoints(-500, "VOYAGER"), 0);

  assert.equal(pointsToSar(100), 1);
  assert.equal(pointsToSar(1500), 15);
  assert.equal(pointsToSar(250), 2.5);
  assert.equal(pointsToSar(0), 0);

  // Default liability is 1.5% (Voyager) and 2.0% (Ambassador)
  assert.equal(calculateEffectiveRewardPercent(1.5, 100), 1.5);
  assert.equal(calculateEffectiveRewardPercent(2, 100), 2);
  const defaultLiability = getLiabilityAssessment(DEFAULT_HOMYZ_REWARDS_CONFIG);
  assert.equal(defaultLiability.riskLevel, "NORMAL");
  assert.equal(defaultLiability.warning, null);

  // Dangerous 100 pts/SAR earning rate would trigger EXCESSIVE warning
  const excessive = getLiabilityAssessment({ ...DEFAULT_HOMYZ_REWARDS_CONFIG, ambassadorMultiplier: 100 });
  assert.equal(excessive.riskLevel, "EXCESSIVE");
  assert.ok(excessive.warning?.includes("100%"));
});

test("proportional refund clawback caps at originally credited points", () => {
  assert.equal(calculateRefundClawbackPoints(1500, 1000, 500), 750);
  assert.equal(calculateRefundClawbackPoints(1500, 1000, 1000), 1500);
  assert.equal(calculateRefundClawbackPoints(1500, 1000, 1200), 1500);
  assert.equal(calculateRefundClawbackPoints(1500, 1000, 0), 0);
  assert.equal(calculateRefundClawbackPoints(0, 1000, 500), 0);
});

test("timezone-aware 48-hour post-checkout credit delay and 18-month expiration rules enforce exact cutoffs", () => {
  const checkout = resolveCheckoutTimestamp({
    endDate: new Date("2026-06-01T00:00:00Z"),
    scheduledCheckOutAt: new Date("2026-06-01T08:00:00Z"), // 11:00 Asia/Riyadh (UTC+3)
  });
  assert.equal(checkout.toISOString(), "2026-06-01T08:00:00.000Z");
  assert.equal(isCreditEligible(checkout, new Date("2026-06-03T07:59:59Z")), false);
  assert.equal(isCreditEligible(checkout, new Date("2026-06-03T08:00:00Z")), true);

  const exp = getExpirationDate(checkout);
  assert.equal(exp.toISOString().slice(0, 10), "2027-12-01");
  assert.equal(isPointsExpired(checkout, new Date("2027-11-30T23:59:59Z")), false);
  assert.equal(isPointsExpired(checkout, new Date("2027-12-01T08:00:00Z")), true);
});

test("month-end 18-month expiration clamps properly without JS Date overflow", () => {
  assert.equal(getExpirationDate(new Date("2025-08-31T12:00:00Z")).toISOString(), "2027-02-28T12:00:00.000Z");
  assert.equal(getExpirationDate(new Date("2026-08-30T12:00:00Z")).toISOString(), "2028-02-29T12:00:00.000Z");
  assert.equal(getExpirationDate(new Date("2026-08-31T12:00:00Z")).toISOString(), "2028-02-29T12:00:00.000Z");
  assert.equal(getExpirationDate(new Date("2026-10-17T16:30:00Z")).toISOString(), "2028-04-17T16:30:00.000Z");
});

test("currency and full-payment guard blocks non-SAR, under-captured, and fully refunded stays", () => {
  // Valid fully captured SAR stay
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "CAPTURED", currency: "SAR", amount: 100000, capturedAmount: 100000, refundedAmount: 0 }],
    }),
    { eligible: true },
  );

  // Non-SAR booking currency (e.g., INR/EUR/AED) blocked pending FX policy
  for (const currency of ["AED", "EUR", "INR", "GBP"]) {
    assert.deepEqual(
      isBookingEligibleCurrencyAndFullyPaid({
        currency,
        totalPrice: 85800,
        payments: [{ status: "CAPTURED", currency, amount: 85800, capturedAmount: 85800, refundedAmount: 0 }],
      }),
      { eligible: false, reason: "NON_SAR_CURRENCY" },
    );
  }

  // Non-SAR payment currency on SAR booking blocked
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "CAPTURED", currency: "EUR", amount: 100000, capturedAmount: 100000, refundedAmount: 0 }],
    }),
    { eligible: false, reason: "NON_SAR_CURRENCY" },
  );

  // Under-captured payment or booking total shortfall blocked
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "CAPTURED", currency: "SAR", amount: 100000, capturedAmount: 50000, refundedAmount: 0 }],
    }),
    { eligible: false, reason: "NOT_FULLY_PAID" },
  );

  // Unpaid non-SAR booking must report NOT_FULLY_PAID so nights/activity logic never counts it as paid
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "AED",
      totalPrice: 50000,
      payments: [{ status: "PENDING", currency: "AED", amount: 50000, capturedAmount: 0, refundedAmount: 0 }],
    }),
    { eligible: false, reason: "NOT_FULLY_PAID" },
  );

  // PENDING / AUTHORIZED only blocked
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "PENDING", currency: "SAR", amount: 100000, capturedAmount: 0, refundedAmount: 0 }],
    }),
    { eligible: false, reason: "NOT_FULLY_PAID" },
  );

  // Fully refunded payment blocked
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "PARTIALLY_REFUNDED", currency: "SAR", amount: 100000, capturedAmount: 100000, refundedAmount: 100000 }],
    }),
    { eligible: false, reason: "FULLY_REFUNDED" },
  );

  // Partially refunded fully captured SAR stay remains eligible for net paid SAR
  assert.deepEqual(
    isBookingEligibleCurrencyAndFullyPaid({
      currency: "SAR",
      totalPrice: 100000,
      payments: [{ status: "PARTIALLY_REFUNDED", currency: "SAR", amount: 100000, capturedAmount: 100000, refundedAmount: 25000 }],
    }),
    { eligible: true },
  );
});

test("config schema requires audit reason, redemption defaults safely disabled, and cash redemption stays off", () => {
  assert.equal(DEFAULT_HOMYZ_REWARDS_CONFIG.cashRedemptionAllowed, false);
  assert.equal(DEFAULT_HOMYZ_REWARDS_CONFIG.redemptionEnabled, false);
  assert.equal(rewardsConfigUpdateSchema.safeParse({ voyagerMultiplier: 1.5, reason: "ok" }).success, false);
  assert.equal(rewardsConfigUpdateSchema.safeParse({ voyagerMultiplier: 12, reason: "Valid reason here" }).success, false);
  assert.equal(rewardsConfigUpdateSchema.safeParse({ voyagerMultiplier: 1.5, ambassadorMultiplier: 2, reason: "Verified doc #37 alignment" }).success, true);

  const rules = getTierRules();
  const concierge = rules.find((t) => t.code === "AMBASSADOR")?.benefits.find((b) => b.id === "vip_concierge");
  assert.equal(concierge?.operationalStatus, "INFORMATIONAL");
  const pts = rules.find((t) => t.code === "VOYAGER")?.benefits.find((b) => b.id === "voyager_points");
  assert.equal(pts?.operationalStatus, "ACTIVE");
});
