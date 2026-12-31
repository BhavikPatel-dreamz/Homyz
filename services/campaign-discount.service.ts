import { CmsContentStatus, CmsContentTypeEnum, CampaignRedemptionStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthUser } from "@/lib/auth/types";
import { AppError, ErrorCode } from "@/lib/api/errors";
import {
  getCampaignEffectiveStatus,
  normalizeCouponCode,
  type CampaignPayload,
  type HostParticipationRecord,
  validateCampaignPayload,
} from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { getVisitorCountryFromRequest } from "@/services/visitor-country.service";
import { allocateCampaignFunding, type CampaignFundingAllocation } from "@/lib/campaign/financial-allocation";
import { recordCampaignRedemptionAnalyticsEvent } from "@/services/campaign-analytics.service";
import {
  exchangeRateService,
  type ExchangeRateConversionContext,
} from "@/services/currency/exchange-rate.service";
import { isSupportedCurrency } from "@/services/currency/currency-contracts";

export type CampaignDiscountSource = "AUTOMATIC" | "COUPON";

export type CampaignDiscountSelection = {
  campaignId: string;
  campaignVersionId: string;
  source: CampaignDiscountSource;
  label: string;
  amount: number;
  currency: string;
  combinesWithHostDiscounts: boolean;
  replacesHostDiscount: boolean;
  /** Allocation in the authoritative booking currency. */
  funding: CampaignFundingAllocation;
  /** Allocation and budget consumption in the campaign's configured currency. */
  campaignCurrency: string;
  campaignAmount: number;
  campaignFunding: CampaignFundingAllocation;
  exchangeRate: {
    campaignCurrency: string;
    bookingCurrency: string;
    rate: number;
    rateDateKey: string;
    rateTimestamp: string;
    rateSource: string;
    isStaleRate: boolean;
  } | null;
};

export type CampaignDiscountResolution = {
  selection: CampaignDiscountSelection | null;
  rejectionReason?: string;
  rejectionCode?: CampaignDiscountRejectionCode;
};

export type CampaignDiscountRejectionCode =
  | typeof ErrorCode.INVALID_COUPON
  | typeof ErrorCode.CAMPAIGN_UNAVAILABLE
  | typeof ErrorCode.COUPON_CURRENCY_UNSUPPORTED
  | typeof ErrorCode.COUPON_MIN_STAY_NOT_MET
  | typeof ErrorCode.COUPON_MINIMUM_AMOUNT_NOT_MET
  | typeof ErrorCode.COUPON_NOT_APPLICABLE
  | typeof ErrorCode.COUPON_GUEST_INELIGIBLE
  | typeof ErrorCode.COUPON_HOST_AUTHORIZATION_REQUIRED
  | typeof ErrorCode.COUPON_DISCOUNT_CONFLICT
  | typeof ErrorCode.COUPON_USAGE_LIMIT_REACHED
  | typeof ErrorCode.CAMPAIGN_BUDGET_EXHAUSTED
  | typeof ErrorCode.SERVICE_UNAVAILABLE;

type CampaignContent = {
  id: string;
  status: CmsContentStatus;
  metadata: Prisma.JsonValue | null;
  publication: { version: { id: string; payload: Prisma.JsonValue } } | null;
};

const ACTIVE_REDEMPTION_STATUSES = [
  CampaignRedemptionStatus.RESERVED,
  CampaignRedemptionStatus.CONFIRMED,
] as const;

/** Financial campaign offers need an explicit approved test environment. */
export function financialCampaignDiscountsEnabled(): boolean {
  // An explicit non-production switch prevents an unfinished payout/refund
  // integration from becoming a real monetary offer merely because an
  // environment happens to be running in development mode.
  return process.env.NODE_ENV !== "production"
    && process.env.CAMPAIGN_FINANCIAL_TEST_MODE === "true";
}

function metadataObject(value: Prisma.JsonValue | null): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function financialOfferIsValid(payload: CampaignPayload): boolean {
  const offer = payload.offer;
  return payload.campaignType !== "MARKETING"
    && Boolean(offer.discountType)
    && typeof offer.discountValue === "number"
    && offer.discountValue > 0
    && Boolean(offer.fundingSource);
}

/** Decimal-safe conversion of an approved campaign offer into minor units. */
export function calculateCampaignDiscountAmount(payload: CampaignPayload, base: number, converted?: {
  fixedDiscountAmount?: number | null;
  maximumDiscountAmount?: number | null;
}): number {
  const offer = payload.offer;
  if (!offer.discountType || !offer.discountValue || base <= 0) return 0;
  const calculated = offer.discountType === "PERCENTAGE"
    ? Math.round((base * offer.discountValue) / 100)
    : Math.round(converted?.fixedDiscountAmount ?? offer.discountValue * 100);
  const maximum = converted?.maximumDiscountAmount != null
    ? converted.maximumDiscountAmount
    : offer.maxDiscountPerBooking == null
    ? Number.POSITIVE_INFINITY
    : Math.round(offer.maxDiscountPerBooking * 100);
  return Math.max(0, Math.min(base, calculated, maximum));
}

type ConvertedCampaignAmounts = {
  minimumBookingAmount: number | null;
  maximumDiscountAmount: number | null;
  fixedDiscountAmount: number | null;
  context: ExchangeRateConversionContext | null;
  exchangeRate: CampaignDiscountSelection["exchangeRate"];
};

async function convertCampaignAmounts(input: {
  payload: CampaignPayload;
  bookingCurrency: string;
}): Promise<ConvertedCampaignAmounts> {
  const campaignCurrency = input.payload.offer.currency.trim().toUpperCase();
  const bookingCurrency = input.bookingCurrency.trim().toUpperCase();
  if (!isSupportedCurrency(campaignCurrency) || !isSupportedCurrency(bookingCurrency)) {
    throw new Error("Campaign currency is not supported by the authoritative exchange-rate provider.");
  }

  if (campaignCurrency === bookingCurrency) {
    return {
      minimumBookingAmount: input.payload.offer.minBookingAmount == null ? null : Math.round(input.payload.offer.minBookingAmount * 100),
      maximumDiscountAmount: input.payload.offer.maxDiscountPerBooking == null ? null : Math.round(input.payload.offer.maxDiscountPerBooking * 100),
      fixedDiscountAmount: input.payload.offer.discountType === "FIXED_AMOUNT" ? Math.round((input.payload.offer.discountValue ?? 0) * 100) : null,
      context: null,
      exchangeRate: null,
    };
  }

  // Even a percentage-only offer records its funding and budget evidence in
  // the campaign currency, so capture a quote-wide server-side FX snapshot.
  const context = await exchangeRateService.createConversionContext();
  const convert = (amount: number | null | undefined) => amount == null
    ? null
    : context.convertAmount({
        amountCents: Math.round(amount * 100),
        fromCurrency: campaignCurrency,
        toCurrency: bookingCurrency,
      }).convertedAmountCents;
  const anchor = context.convertAmount({
    amountCents: 100_000,
    fromCurrency: campaignCurrency,
    toCurrency: bookingCurrency,
  });
  return {
    minimumBookingAmount: convert(input.payload.offer.minBookingAmount),
    maximumDiscountAmount: convert(input.payload.offer.maxDiscountPerBooking),
    fixedDiscountAmount: input.payload.offer.discountType === "FIXED_AMOUNT"
      ? convert(input.payload.offer.discountValue ?? 0)
      : null,
    context,
    exchangeRate: {
      campaignCurrency,
      bookingCurrency,
      rate: anchor.exchangeRateUsed,
      rateDateKey: anchor.rateDateKey,
      rateTimestamp: anchor.rateTimestamp,
      rateSource: anchor.rateSource,
      isStaleRate: anchor.isStaleRate,
    },
  };
}

async function campaignCanApplyToListing(input: {
  content: CampaignContent;
  payload: CampaignPayload;
  listingId: string;
}): Promise<{ eligible: boolean; reason?: "PROPERTY" | "HOST_AUTHORIZATION" }> {
  const metadata = metadataObject(input.content.metadata);
  const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
    ? metadata.hostParticipations as Record<string, HostParticipationRecord>
    : {};
  // Resolve all selected properties, including those still awaiting host
  // authorization. `publicOnly` previously hid those records and converted a
  // host-authorization failure into the misleading "invalid coupon" result.
  let page = 1;
  for (;;) {
    const result = await campaignEligibilityService.resolveCampaignProperties({
      campaignPayload: input.payload,
      hostParticipations,
      campaignId: input.content.id,
      publishedVersionId: input.content.publication?.version.id,
      publicOnly: false,
      page,
      limit: 100,
    });
    const property = result.properties.find((candidate) => candidate.id === input.listingId);
    if (property) {
      if (!property.stageAEligible) return { eligible: false, reason: "PROPERTY" };
      if (input.payload.offer.fundingSource === "HOMYZ") return { eligible: true };
      return property.stageBEligible
        ? { eligible: true }
        : { eligible: false, reason: "HOST_AUTHORIZATION" };
    }
    if (page * 100 >= result.total || result.properties.length === 0) return { eligible: false, reason: "PROPERTY" };
    page += 1;
  }
}

async function usageIsAvailable(input: {
  campaignId: string;
  guestId?: string | null;
  payload: CampaignPayload;
  campaignHomyzContributionAmount: number;
}): Promise<{ available: boolean; reason?: string }> {
  const { campaignId, guestId, payload, campaignHomyzContributionAmount } = input;
  const offer = payload.offer;
  const where = { campaignId, status: { in: [...ACTIVE_REDEMPTION_STATUSES] } };
  const [allRedemptions, guestRedemptions, reserved] = await Promise.all([
    prisma.campaignRedemption.count({ where }),
    guestId
      ? prisma.campaignRedemption.count({ where: { ...where, guestId } })
      : Promise.resolve(0),
    prisma.campaignRedemption.aggregate({
      where,
      _sum: {
        campaignHomyzContributionAmount: true,
        restoredCampaignHomyzContributionAmount: true,
      },
    }),
  ]);
  if (offer.maxTotalRedemptions != null && allRedemptions >= offer.maxTotalRedemptions) {
    return { available: false, reason: "Redemption limit reached" };
  }
  if (guestId && offer.maxRedemptionsPerGuest != null && guestRedemptions >= offer.maxRedemptionsPerGuest) {
    return { available: false, reason: "Redemption limit reached" };
  }
  if (offer.budget != null) {
    // The configured campaign budget is a Homyz subsidy budget, not a host
    // promotion allowance. Host-funded campaigns therefore do not consume it.
    const committedOrReserved = Math.max(0,
      (reserved._sum.campaignHomyzContributionAmount ?? 0) - (reserved._sum.restoredCampaignHomyzContributionAmount ?? 0),
    );
    if (committedOrReserved + campaignHomyzContributionAmount > Math.round(offer.budget * 100)) {
      return { available: false, reason: "Campaign budget is exhausted" };
    }
  }
  return { available: true };
}

export async function resolveCampaignDiscount(input: {
  listingId: string;
  nights: number;
  accommodationAmount: number;
  hostDiscountAmount: number;
  currency: string;
  couponCode?: string | null;
  actor?: AuthUser | null;
  visitorCountry?: string | null;
}): Promise<CampaignDiscountResolution> {
  const normalizedCoupon = normalizeCouponCode(input.couponCode);
  if (!financialCampaignDiscountsEnabled()) {
    // Only surface a rejection reason when the guest actually tried to apply
    // a coupon code. Browsing checkout without a coupon must never show an
    // error or block the booking flow.
    if (!input.couponCode?.trim()) {
      return { selection: null };
    }
    return {
      selection: null,
      rejectionReason: "This offer is currently unavailable",
      rejectionCode: ErrorCode.CAMPAIGN_UNAVAILABLE,
    };
  }
  if (input.couponCode && !normalizedCoupon) {
    return { selection: null, rejectionReason: "Invalid coupon code", rejectionCode: ErrorCode.INVALID_COUPON };
  }
  if (normalizedCoupon && !input.actor) {
    return { selection: null, rejectionReason: "Sign in to apply this coupon", rejectionCode: ErrorCode.COUPON_GUEST_INELIGIBLE };
  }

  const contents = await prisma.cmsContent.findMany({
    where: { type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN, status: CmsContentStatus.PUBLISHED },
    select: {
      id: true,
      status: true,
      metadata: true,
      publication: { select: { version: { select: { id: true, payload: true } } } },
    },
  }) as CampaignContent[];
  const visitorCountry = input.visitorCountry ?? (await getVisitorCountryFromRequest()).countryCode;
  const candidates: CampaignDiscountSelection[] = [];
  let rejectionReason: string | undefined;
  let rejectionCode: CampaignDiscountRejectionCode | undefined;

  for (const content of contents) {
    if (!content.publication) continue;
    const metadata = metadataObject(content.metadata);
    let payload: CampaignPayload;
    try {
      payload = validateCampaignPayload(content.publication.version.payload);
    } catch {
      continue;
    }
    if (!financialOfferIsValid(payload)) continue;
    const effective = getCampaignEffectiveStatus({
      publicationState: content.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (effective !== "ACTIVE") {
      if (normalizedCoupon && payload.campaignType === "COUPON" && payload.offer.couponCode === normalizedCoupon) {
        if (effective === "SCHEDULED") {
          rejectionReason = "This offer is not available yet";
        } else if (effective === "EXPIRED") {
          rejectionReason = "This coupon has expired";
        } else {
          rejectionReason = "This offer is currently unavailable";
        }
        rejectionCode = ErrorCode.CAMPAIGN_UNAVAILABLE;
      }
      continue;
    }
    if (normalizedCoupon) {
      if (payload.campaignType !== "COUPON" || payload.offer.couponCode !== normalizedCoupon) continue;
    } else if (payload.campaignType !== "AUTOMATIC_DISCOUNT") {
      continue;
    }
    const listingEligibility = await campaignCanApplyToListing({ content, payload, listingId: input.listingId });
    if (!listingEligibility.eligible) {
      if (normalizedCoupon) {
        if (listingEligibility.reason === "HOST_AUTHORIZATION") {
          rejectionReason = "Required Host authorization is unavailable for this offer";
          rejectionCode = ErrorCode.COUPON_HOST_AUTHORIZATION_REQUIRED;
        } else {
          rejectionReason = "This coupon is not available for this property";
          rejectionCode = ErrorCode.COUPON_NOT_APPLICABLE;
        }
      }
      continue;
    }
    let converted: ConvertedCampaignAmounts;
    if (!isSupportedCurrency(payload.offer.currency) || !isSupportedCurrency(input.currency)) {
      if (normalizedCoupon) {
        rejectionReason = `This coupon is not available for ${input.currency.toUpperCase()} bookings`;
        rejectionCode = ErrorCode.COUPON_CURRENCY_UNSUPPORTED;
      }
      continue;
    }
    try {
      converted = await convertCampaignAmounts({ payload, bookingCurrency: input.currency });
    } catch {
      if (normalizedCoupon) {
        rejectionReason = "This offer is temporarily unavailable. Please try again shortly.";
        rejectionCode = ErrorCode.SERVICE_UNAVAILABLE;
      }
      continue;
    }
    if (payload.offer.minStayNights != null && input.nights < payload.offer.minStayNights) {
      if (normalizedCoupon) {
        rejectionReason = `Stay at least ${payload.offer.minStayNights} ${payload.offer.minStayNights === 1 ? "night" : "nights"} to use this coupon`;
        rejectionCode = ErrorCode.COUPON_MIN_STAY_NOT_MET;
      }
      continue;
    }
    if (converted.minimumBookingAmount != null && input.accommodationAmount < converted.minimumBookingAmount) {
      if (normalizedCoupon) {
        rejectionReason = `Minimum eligible booking amount is ${input.currency.toUpperCase()} ${(converted.minimumBookingAmount / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
        rejectionCode = ErrorCode.COUPON_MINIMUM_AMOUNT_NOT_MET;
      }
      continue;
    }
    const audience = await campaignEligibilityService.evaluateGuestAudience(payload.audience, {
      guestId: input.actor?.id,
      visitorCountry,
    });
    if (!audience.eligible) {
      if (normalizedCoupon) {
        rejectionReason = "You are not eligible for this offer";
        rejectionCode = ErrorCode.COUPON_GUEST_INELIGIBLE;
      }
      continue;
    }
    const combines = payload.offer.allowHostDiscountCombinations;
    const calculationBase = combines
      ? Math.max(0, input.accommodationAmount - input.hostDiscountAmount)
      : input.accommodationAmount;
    const amount = calculateCampaignDiscountAmount(payload, calculationBase, {
      fixedDiscountAmount: converted.fixedDiscountAmount,
      maximumDiscountAmount: converted.maximumDiscountAmount,
    });
    if (amount <= 0) continue;
    if (!combines && amount <= input.hostDiscountAmount) {
      if (normalizedCoupon) {
        rejectionReason = "This coupon cannot be combined with the current discount";
        rejectionCode = ErrorCode.COUPON_DISCOUNT_CONFLICT;
      }
      continue;
    }
    let funding: CampaignFundingAllocation;
    let campaignAmount: number;
    let campaignFunding: CampaignFundingAllocation;
    try {
      funding = allocateCampaignFunding(payload.offer, amount);
      campaignAmount = converted.context
        ? converted.context.convertAmount({
            amountCents: amount,
            fromCurrency: input.currency,
            toCurrency: payload.offer.currency,
          }).convertedAmountCents
        : amount;
      campaignFunding = allocateCampaignFunding(payload.offer, campaignAmount);
    } catch {
      if (normalizedCoupon) {
        rejectionReason = "This offer is currently unavailable";
        rejectionCode = ErrorCode.CAMPAIGN_UNAVAILABLE;
      }
      continue;
    }
    let usage: Awaited<ReturnType<typeof usageIsAvailable>>;
    try {
      usage = await usageIsAvailable({
        campaignId: content.id,
        guestId: input.actor?.id,
        payload,
        campaignHomyzContributionAmount: campaignFunding.homyzContributionAmount,
      });
    } catch {
      // A quote must never apply a financial campaign when its authoritative
      // redemption/budget ledger cannot be read (for example while a required
      // migration is pending). Return a safe retryable response instead.
      if (normalizedCoupon) {
        rejectionReason = "This offer is temporarily unavailable. Please try again shortly.";
        rejectionCode = ErrorCode.SERVICE_UNAVAILABLE;
      }
      continue;
    }
    if (!usage.available) {
      if (normalizedCoupon) {
        rejectionReason = usage.reason;
        rejectionCode = usage.reason === "Campaign budget is exhausted"
          ? ErrorCode.CAMPAIGN_BUDGET_EXHAUSTED
          : ErrorCode.COUPON_USAGE_LIMIT_REACHED;
      }
      continue;
    }
    candidates.push({
      campaignId: content.id,
      campaignVersionId: content.publication.version.id,
      source: normalizedCoupon ? "COUPON" : "AUTOMATIC",
      label: payload.promotionalLabel || payload.publicHeading || payload.campaignName,
      amount,
      currency: input.currency,
      combinesWithHostDiscounts: combines,
      replacesHostDiscount: !combines,
      funding,
      campaignCurrency: payload.offer.currency.toUpperCase(),
      campaignAmount,
      campaignFunding,
      exchangeRate: converted.exchangeRate,
    });
  }

  const selection = candidates.sort((a, b) => b.amount - a.amount || a.campaignId.localeCompare(b.campaignId))[0] ?? null;
  return {
    selection,
    ...(selection
      ? {}
      : {
        rejectionReason: rejectionReason ?? (normalizedCoupon ? "Invalid coupon code" : undefined),
        rejectionCode: rejectionCode ?? (normalizedCoupon ? ErrorCode.INVALID_COUPON : undefined),
      }),
  };
}

export async function reserveCampaignRedemption(input: {
  tx: Prisma.TransactionClient;
  selection: CampaignDiscountSelection;
  bookingId: string;
  guestId: string;
  idempotencyKey: string;
}): Promise<void> {
  await input.tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.selection.campaignId}))`;
  const existing = await input.tx.campaignRedemption.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return;
  const campaign = await input.tx.cmsContent.findUnique({
    where: { id: input.selection.campaignId },
    select: {
      status: true,
      metadata: true,
      publication: { select: { version: { select: { id: true, payload: true } } } },
    },
  });
  if (!campaign?.publication || campaign.publication.version.id !== input.selection.campaignVersionId) {
    throw AppError.badRequest("Campaign changed. Refresh the quote before booking.");
  }
  const payload = validateCampaignPayload(campaign.publication.version.payload);
  if (
    getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadataObject(campaign.metadata).paused === true,
      schedule: payload.schedule,
    }) !== "ACTIVE"
  ) {
    throw AppError.badRequest("Campaign is no longer active");
  }
  const where = {
    campaignId: input.selection.campaignId,
    status: { in: [...ACTIVE_REDEMPTION_STATUSES] },
  };
  const [campaignRedemptions, guestRedemptions, totals] = await Promise.all([
    input.tx.campaignRedemption.count({ where }),
    input.tx.campaignRedemption.count({ where: { ...where, guestId: input.guestId } }),
    input.tx.campaignRedemption.aggregate({
      where,
      _sum: {
        campaignHomyzContributionAmount: true,
        restoredCampaignHomyzContributionAmount: true,
      },
    }),
  ]);
  if (payload.offer.maxTotalRedemptions != null && campaignRedemptions >= payload.offer.maxTotalRedemptions) {
    throw AppError.badRequest("Redemption limit reached");
  }
  if (payload.offer.maxRedemptionsPerGuest != null && guestRedemptions >= payload.offer.maxRedemptionsPerGuest) {
    throw AppError.badRequest("Redemption limit reached");
  }
  const consumed = Math.max(0,
    (totals._sum.campaignHomyzContributionAmount ?? 0) - (totals._sum.restoredCampaignHomyzContributionAmount ?? 0),
  );
  if (payload.offer.budget != null && consumed + input.selection.campaignFunding.homyzContributionAmount > Math.round(payload.offer.budget * 100)) {
    throw AppError.badRequest("Campaign budget is exhausted");
  }
  await input.tx.campaignRedemption.create({
    data: {
      campaignId: input.selection.campaignId,
      campaignVersionId: input.selection.campaignVersionId,
      bookingId: input.bookingId,
      guestId: input.guestId,
      // Coupon values are deliberately recovered from the immutable campaign
      // revision here rather than carried through a public quote response.
      couponCode: input.selection.source === "COUPON"
        ? normalizeCouponCode(payload.offer.couponCode)
        : null,
      status: CampaignRedemptionStatus.RESERVED,
      reservedAmount: input.selection.amount,
      hostContributionAmount: input.selection.funding.hostContributionAmount,
      homyzContributionAmount: input.selection.funding.homyzContributionAmount,
      currency: input.selection.currency,
      campaignCurrency: input.selection.campaignCurrency,
      campaignReservedAmount: input.selection.campaignAmount,
      campaignHostContributionAmount: input.selection.campaignFunding.hostContributionAmount,
      campaignHomyzContributionAmount: input.selection.campaignFunding.homyzContributionAmount,
      campaignExchangeRate: input.selection.exchangeRate?.rate ?? null,
      campaignExchangeRateSource: input.selection.exchangeRate?.rateSource ?? null,
      campaignExchangeRateDateKey: input.selection.exchangeRate?.rateDateKey ?? null,
      campaignExchangeRateTimestamp: input.selection.exchangeRate
        ? new Date(input.selection.exchangeRate.rateTimestamp)
        : null,
      idempotencyKey: input.idempotencyKey,
    },
  });
}

export async function confirmCampaignRedemption(input: {
  tx: Prisma.TransactionClient;
  bookingId: string;
}): Promise<void> {
  const now = new Date();
  const reservations = await input.tx.campaignRedemption.findMany({
    where: { bookingId: input.bookingId, status: CampaignRedemptionStatus.RESERVED },
    select: { id: true, campaignId: true, reservedAmount: true },
  });
  await Promise.all(reservations.flatMap((redemption) => [
    input.tx.campaignRedemption.update({
      where: { id: redemption.id },
      data: {
        status: CampaignRedemptionStatus.CONFIRMED,
        confirmedAmount: redemption.reservedAmount,
        confirmedAt: now,
      },
    }),
    recordCampaignRedemptionAnalyticsEvent({
      tx: input.tx,
      campaignId: redemption.campaignId,
      bookingId: input.bookingId,
    }),
  ]));
}

export async function releaseCampaignRedemption(input: {
  tx: Prisma.TransactionClient;
  bookingId: string;
}): Promise<void> {
  await input.tx.campaignRedemption.updateMany({
    where: { bookingId: input.bookingId, status: CampaignRedemptionStatus.RESERVED },
    data: { status: CampaignRedemptionStatus.RELEASED, releasedAt: new Date() },
  });
}

/**
 * Records the Homyz-budget portion restored by a provider-confirmed refund.
 * The redemption remains immutable evidence of the original agreement; this
 * is a monotonic adjustment, guarded by the payment webhook transaction.
 */
export async function reconcileCampaignRedemptionRefund(input: {
  tx: Prisma.TransactionClient;
  bookingId: string;
  totalRefundedAmount: number;
  capturedAmount: number;
}): Promise<{
  homyzBudgetRestored: number;
  homyzBudgetRestoredInCampaignCurrency: number;
  hostContributionReversed: number;
} | null> {
  if (input.totalRefundedAmount <= 0 || input.capturedAmount <= 0) return null;
  const redemption = await input.tx.campaignRedemption.findUnique({
    where: { bookingId: input.bookingId },
    select: {
      id: true,
      status: true,
      homyzContributionAmount: true,
      hostContributionAmount: true,
      restoredHomyzContributionAmount: true,
      campaignHomyzContributionAmount: true,
      restoredCampaignHomyzContributionAmount: true,
    },
  });
  if (!redemption || redemption.status !== CampaignRedemptionStatus.CONFIRMED) return null;

  const cappedRefund = Math.min(input.capturedAmount, Math.max(0, input.totalRefundedAmount));
  const desiredHomyzRestore = Math.min(
    redemption.homyzContributionAmount,
    Math.round((redemption.homyzContributionAmount * cappedRefund) / input.capturedAmount),
  );
  const homyzBudgetRestored = Math.max(0, desiredHomyzRestore - redemption.restoredHomyzContributionAmount);
  const desiredCampaignHomyzRestore = Math.min(
    redemption.campaignHomyzContributionAmount,
    Math.round((redemption.campaignHomyzContributionAmount * cappedRefund) / input.capturedAmount),
  );
  const homyzBudgetRestoredInCampaignCurrency = Math.max(
    0,
    desiredCampaignHomyzRestore - redemption.restoredCampaignHomyzContributionAmount,
  );
  const hostContributionReversed = Math.min(
    redemption.hostContributionAmount,
    Math.round((redemption.hostContributionAmount * cappedRefund) / input.capturedAmount),
  );
  if (homyzBudgetRestored > 0 || homyzBudgetRestoredInCampaignCurrency > 0) {
    await input.tx.campaignRedemption.update({
      where: { id: redemption.id },
      data: {
        restoredHomyzContributionAmount: { increment: homyzBudgetRestored },
        restoredCampaignHomyzContributionAmount: { increment: homyzBudgetRestoredInCampaignCurrency },
      },
    });
  }
  return { homyzBudgetRestored, homyzBudgetRestoredInCampaignCurrency, hostContributionReversed };
}
