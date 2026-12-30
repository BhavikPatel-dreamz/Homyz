import { z } from "zod";

export const HOMYZ_REWARDS_CONFIG_KEY = "homyz_rewards.config";
export const HOMYZ_REWARDS_POLICY_VERSION = "homyz-rewards-v1";

export type RewardsTierCode = "EXPLORER" | "VOYAGER" | "AMBASSADOR";

export interface RewardsBenefit {
  id: string;
  label: string;
  operationalStatus: "ACTIVE" | "INFORMATIONAL";
  note: string;
}

export interface RewardsTierRule {
  code: RewardsTierCode;
  name: string;
  minNights: number;
  maxNights: number | null;
  annualQualifyingSpendSar: number | null;
  pointsMultiplier: number;
  effectiveRewardPercent: number;
  benefits: RewardsBenefit[];
}

export interface CommercialPolicyGap {
  id: string;
  topic: string;
  status: "APPROVAL_REQUIRED";
  currentBehavior: string;
  recommendedProposal: string;
}

export interface HomyzRewardsConfig {
  policyVersion: string;
  enabled: boolean;
  redemptionEnabled: boolean;
  explorerMultiplier: number;
  voyagerMultiplier: number;
  ambassadorMultiplier: number;
  /** Redemption denominator: how many points equal SAR 1.00 (NOT earning rate!). */
  pointsPerSarUnit: number;
  creditDelayHours: number;
  expirationMonths: number;
  cashRedemptionAllowed: false;
  tiers: {
    explorer: { minNights: 0; maxNights: 4 };
    voyager: { minNights: 5; maxNights: 14 };
    ambassador: { minNights: 15; maxNights: null };
  };
}

export const rewardsConfigUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  redemptionEnabled: z.boolean().optional(),
  explorerMultiplier: z.number().min(0).max(10).optional(),
  voyagerMultiplier: z.number().min(0).max(10).optional(),
  ambassadorMultiplier: z.number().min(0).max(10).optional(),
  pointsPerSarUnit: z.number().int().min(1).max(10000).optional(),
  creditDelayHours: z.number().int().min(0).max(720).optional(),
  expirationMonths: z.number().int().min(1).max(120).optional(),
  reason: z.string().trim().min(5, "A reason of at least 5 characters is required.").max(500),
});

export const DEFAULT_HOMYZ_REWARDS_CONFIG: HomyzRewardsConfig = {
  policyVersion: HOMYZ_REWARDS_POLICY_VERSION,
  enabled: true,
  redemptionEnabled: false, // Safety gate: keep disabled until commercial policy & checkout UI are signed off.
  explorerMultiplier: 0, // Doc #37 defines multipliers for Voyager (1.5x) and Ambassador (2x) only.
  voyagerMultiplier: 1.5, // 1.5 pts/SAR spent -> at 100 pts = SAR 1.00, effective return = 1.5%.
  ambassadorMultiplier: 2, // 2.0 pts/SAR spent -> at 100 pts = SAR 1.00, effective return = 2.0%.
  pointsPerSarUnit: 100, // 100 Points = SAR 1.00 redemption value.
  creditDelayHours: 48,
  expirationMonths: 18,
  cashRedemptionAllowed: false,
  tiers: {
    explorer: { minNights: 0, maxNights: 4 },
    voyager: { minNights: 5, maxNights: 14 },
    ambassador: { minNights: 15, maxNights: null },
  },
};

export const COMMERCIAL_POLICY_GAPS: CommercialPolicyGap[] = [
  {
    id: "earning-vs-redemption-liability",
    topic: "Earning rate vs. redemption value liability",
    status: "APPROVAL_REQUIRED",
    currentBehavior:
      "Using 1.5 pts/SAR (Voyager) and 2 pts/SAR (Ambassador) with 100 pts = SAR 1.00 equals 1.5% and 2.0% effective cashback. If configured as 100 pts/SAR, liability would be 150%–200%.",
    recommendedProposal:
      "Confirm 1.0 pt/SAR (Explorer, 1%), 1.5 pts/SAR (Voyager, 1.5%), and 2.0 pts/SAR (Ambassador, 2.0%) — or 0 pt/SAR base for Explorer — on net room subtotal excluding VAT/fees.",
  },
  {
    id: "qualifying-spend-thresholds",
    topic: "Annual qualifying spend thresholds",
    status: "APPROVAL_REQUIRED",
    currentBehavior: "Night-based qualification only (0–4 / 5–14 / 15+ completed paid nights in calendar year). Spend thresholds are null.",
    recommendedProposal: "Approve explicit SAR thresholds (e.g., Voyager SAR 5,000, Ambassador SAR 15,000) before enabling OR-spend progression.",
  },
  {
    id: "tier-renewal-downgrade",
    topic: "Tier renewal & soft-landing policy",
    status: "APPROVAL_REQUIRED",
    currentBehavior: "Evaluated strictly from current calendar year completed paid nights.",
    recommendedProposal: "Confirm whether tier status holds through the end of the following calendar year and whether soft-landing applies.",
  },
  {
    id: "checkout-redemption-caps",
    topic: "Checkout redemption cap, VAT & promo stacking",
    status: "APPROVAL_REQUIRED",
    currentBehavior: "redemptionEnabled defaults to false; atomic reserve/commit/release service methods are ready.",
    recommendedProposal: "Approve maximum redemption % per booking, minimum point threshold, VAT/tourism fee exclusion, and coupon stacking rules.",
  },
  {
    id: "informational-benefits-ops",
    topic: "VIP concierge, seasonal rates, priority support & flexible cancel upgrade",
    status: "APPROVAL_REQUIRED",
    currentBehavior: "Marked INFORMATIONAL in tier definitions (digital check-in and points ledger are ACTIVE).",
    recommendedProposal: "Assign operational owners/SLAs and approve automated cancellation-upgrade quota tracking.",
  },
];

export function calculateEffectiveRewardPercent(
  multiplier: number,
  pointsPerSarUnit: number = DEFAULT_HOMYZ_REWARDS_CONFIG.pointsPerSarUnit,
): number {
  if (multiplier <= 0 || pointsPerSarUnit <= 0) return 0;
  return Number(((multiplier / pointsPerSarUnit) * 100).toFixed(2));
}

export function getLiabilityAssessment(config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG) {
  const explorerPct = calculateEffectiveRewardPercent(config.explorerMultiplier, config.pointsPerSarUnit);
  const voyagerPct = calculateEffectiveRewardPercent(config.voyagerMultiplier, config.pointsPerSarUnit);
  const ambassadorPct = calculateEffectiveRewardPercent(config.ambassadorMultiplier, config.pointsPerSarUnit);
  const maxPct = Math.max(explorerPct, voyagerPct, ambassadorPct);
  const riskLevel: "NORMAL" | "ELEVATED" | "EXCESSIVE" =
    maxPct > 10 ? "EXCESSIVE" : maxPct > 5 ? "ELEVATED" : "NORMAL";
  return {
    explorerPct,
    voyagerPct,
    ambassadorPct,
    maxPct,
    riskLevel,
    warning:
      riskLevel === "EXCESSIVE"
        ? `Effective reward liability reaches ${maxPct}% of spend. Verify pointsPerSarUnit vs. earning multipliers immediately.`
        : riskLevel === "ELEVATED"
          ? `Effective reward liability reaches ${maxPct}% of spend (>5% recommended hospitality ceiling).`
          : null,
  };
}

export function getTierRules(config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): RewardsTierRule[] {
  return [
    {
      code: "EXPLORER",
      name: "Explorer Tier",
      minNights: config.tiers.explorer.minNights,
      maxNights: config.tiers.explorer.maxNights,
      annualQualifyingSpendSar: null,
      pointsMultiplier: config.explorerMultiplier,
      effectiveRewardPercent: calculateEffectiveRewardPercent(config.explorerMultiplier, config.pointsPerSarUnit),
      benefits: [
        {
          id: "seasonal_rates",
          label: "Member-only seasonal rates",
          operationalStatus: "INFORMATIONAL",
          note: "Campaign discount application requires separate seasonal campaign activation.",
        },
        {
          id: "digital_check_in",
          label: "Instant digital check-in access",
          operationalStatus: "ACTIVE",
          note: "Supported via existing booking check-in instructions flow.",
        },
      ],
    },
    {
      code: "VOYAGER",
      name: "Voyager Tier",
      minNights: config.tiers.voyager.minNights,
      maxNights: config.tiers.voyager.maxNights,
      annualQualifyingSpendSar: null,
      pointsMultiplier: config.voyagerMultiplier,
      effectiveRewardPercent: calculateEffectiveRewardPercent(config.voyagerMultiplier, config.pointsPerSarUnit),
      benefits: [
        {
          id: "voyager_points",
          label: `${config.voyagerMultiplier}x Homyz Points per SAR spent (${calculateEffectiveRewardPercent(config.voyagerMultiplier, config.pointsPerSarUnit)}% value)`,
          operationalStatus: "ACTIVE",
          note: `Calculated from completed, paid stays and credited ${config.creditDelayHours} hours after check-out.`,
        },
        {
          id: "priority_support",
          label: "Priority customer support routing",
          operationalStatus: "INFORMATIONAL",
          note: "Support queue priority routing is not yet automated in ticket dispatch.",
        },
        {
          id: "late_checkout_request",
          label: "Complimentary late check-out requests (subject to Host availability)",
          operationalStatus: "INFORMATIONAL",
          note: "Handled manually via host-guest messaging; no automated fee waiver.",
        },
      ],
    },
    {
      code: "AMBASSADOR",
      name: "Ambassador Tier",
      minNights: config.tiers.ambassador.minNights,
      maxNights: config.tiers.ambassador.maxNights,
      annualQualifyingSpendSar: null,
      pointsMultiplier: config.ambassadorMultiplier,
      effectiveRewardPercent: calculateEffectiveRewardPercent(config.ambassadorMultiplier, config.pointsPerSarUnit),
      benefits: [
        {
          id: "ambassador_points",
          label: `${config.ambassadorMultiplier}x Homyz Points per SAR spent (${calculateEffectiveRewardPercent(config.ambassadorMultiplier, config.pointsPerSarUnit)}% value)`,
          operationalStatus: "ACTIVE",
          note: `Calculated from completed, paid stays and credited ${config.creditDelayHours} hours after check-out.`,
        },
        {
          id: "vip_concierge",
          label: "24/7 dedicated VIP concierge support",
          operationalStatus: "INFORMATIONAL",
          note: "Requires staffed concierge operations; not automated in app.",
        },
        {
          id: "flexible_cancel_upgrade",
          label: "One complimentary flexible cancellation upgrade per year",
          operationalStatus: "INFORMATIONAL",
          note: "Requires approved cancellation-policy override workflow before automated use.",
        },
      ],
    },
  ];
}

export function calculateCompletedNights(startDate: Date, endDate: Date): number {
  const startUtc = Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate());
  const endUtc = Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate());
  const diffDays = Math.round((endUtc - startUtc) / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

export function resolveRewardsTier(completedNights: number, config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): RewardsTierCode {
  if (completedNights >= config.tiers.ambassador.minNights) return "AMBASSADOR";
  if (completedNights >= config.tiers.voyager.minNights) return "VOYAGER";
  return "EXPLORER";
}

export function getTierMultiplier(tier: RewardsTierCode, config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): number {
  if (tier === "AMBASSADOR") return config.ambassadorMultiplier;
  if (tier === "VOYAGER") return config.voyagerMultiplier;
  return config.explorerMultiplier;
}

/**
 * Calculates Homyz Points earned for a completed, paid stay.
 * `paidAmountSar` is net paid SAR (NOT minor units/halalas).
 */
export function calculateStayPoints(
  paidAmountSar: number,
  tier: RewardsTierCode,
  config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG,
): number {
  if (!Number.isFinite(paidAmountSar) || paidAmountSar <= 0) return 0;
  const multiplier = getTierMultiplier(tier, config);
  if (multiplier <= 0) return 0;
  return Math.floor(paidAmountSar * multiplier);
}

/**
 * Computes proportional clawback for a partial or full refund of an already-credited stay.
 */
export function calculateRefundClawbackPoints(
  originallyCreditedPoints: number,
  originalCapturedSar: number,
  refundedSar: number,
): number {
  if (originallyCreditedPoints <= 0 || originalCapturedSar <= 0 || refundedSar <= 0) return 0;
  const ratio = Math.min(1, refundedSar / originalCapturedSar);
  return Math.min(originallyCreditedPoints, Math.round(originallyCreditedPoints * ratio));
}

export function pointsToSar(points: number, config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): number {
  if (!Number.isFinite(points) || points <= 0) return 0;
  return Number((points / config.pointsPerSarUnit).toFixed(2));
}

/**
 * Uses exact `scheduledCheckOutAt` timestamp when present (honors property timezone),
 * otherwise falls back to UTC end of `endDate`.
 */
export function resolveCheckoutTimestamp(booking: { endDate: Date; scheduledCheckOutAt?: Date | null }): Date {
  return booking.scheduledCheckOutAt ?? booking.endDate;
}

export function isCreditEligible(checkoutAt: Date, now: Date = new Date(), config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): boolean {
  const creditAt = checkoutAt.getTime() + config.creditDelayHours * 60 * 60 * 1000;
  return now.getTime() >= creditAt;
}

/**
 * Returns true only when booking and all captured/partially-refunded payments are in SAR
 * and the captured amount satisfies the full payment amount (and booking totalPrice when set).
 * Non-SAR bookings are blocked from 1:1 crediting pending an approved FX conversion policy.
 */
export function isBookingEligibleCurrencyAndFullyPaid(booking: {
  currency: string;
  totalPrice?: number | null;
  payments: Array<{
    status: string;
    currency: string;
    amount: number;
    capturedAmount: number;
    refundedAmount: number;
  }>;
}): { eligible: boolean; reason?: "NON_SAR_CURRENCY" | "NOT_FULLY_PAID" | "FULLY_REFUNDED" } {
  const qualifying = booking.payments.filter(
    (p) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED",
  );
  if (qualifying.length === 0) {
    return { eligible: false, reason: "NOT_FULLY_PAID" };
  }
  const capturedMinor = qualifying.reduce((sum, p) => sum + Math.max(0, p.capturedAmount), 0);
  const refundedMinor = qualifying.reduce((sum, p) => sum + Math.max(0, p.refundedAmount), 0);
  const anyUnderCaptured = qualifying.some((p) => p.capturedAmount < p.amount);
  if (anyUnderCaptured || (booking.totalPrice != null && booking.totalPrice > 0 && capturedMinor < booking.totalPrice)) {
    return { eligible: false, reason: "NOT_FULLY_PAID" };
  }
  if (capturedMinor <= refundedMinor) {
    return { eligible: false, reason: "FULLY_REFUNDED" };
  }
  const bookingCurrency = booking.currency.trim().toUpperCase();
  if (bookingCurrency !== "SAR" || qualifying.some((p) => p.currency.trim().toUpperCase() !== "SAR")) {
    return { eligible: false, reason: "NON_SAR_CURRENCY" };
  }
  return { eligible: true };
}

export function getExpirationDate(lastActivityAt: Date, config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): Date {
  const year = lastActivityAt.getUTCFullYear();
  const month = lastActivityAt.getUTCMonth();
  const day = lastActivityAt.getUTCDate();
  const targetMonthIndex = month + config.expirationMonths;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      lastActivityAt.getUTCHours(),
      lastActivityAt.getUTCMinutes(),
      lastActivityAt.getUTCSeconds(),
      lastActivityAt.getUTCMilliseconds(),
    ),
  );
}

export function isPointsExpired(lastActivityAt: Date, now: Date = new Date(), config: HomyzRewardsConfig = DEFAULT_HOMYZ_REWARDS_CONFIG): boolean {
  return now.getTime() >= getExpirationDate(lastActivityAt, config).getTime();
}
