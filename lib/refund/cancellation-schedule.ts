import { bookingDateKey, differenceInBookingNights, parseBookingDate } from "@/lib/booking/booking-date";
import { formatTime12h } from "@/lib/booking/booking-time";
import { getCancellationPolicyForStay } from "@/lib/booking/date-cancellation-policy";
import { getAvailablePaymentTimingOptions } from "@/lib/booking/payment-timing";
import { propertyLocalDateTimeToUtc, resolvePropertyTimeZone } from "@/lib/booking/property-timezone";
import { canonicalCancellationPolicy, cancellationPolicyLabel } from "@/lib/constants/listing-enums";
import { formatPropertyTimeZoneDisplay } from "@/lib/listings/house-rules";
import { getPolicyDefinition, type PolicyDefinition, type RefundMilestone } from "@/lib/refund/policy-engine";

export interface CancellationScheduleSource {
  cancellationPolicy?: string | null;
  longTermCancellationPolicy?: string | null;
  discounts?: unknown;
  checkInStart?: string | null;
  propertyTimeZone?: string | null;
  city?: string | null;
  country?: string | null;
}

export interface CancellationDeadlineWindow {
  id: string;
  label: string;
  deadlineAtIso: string | null;
  deadlineDateLabel: string | null;
  deadlineTimeLabel: string | null;
  endAtIso?: string | null;
  endDateLabel?: string | null;
  endTimeLabel?: string | null;
  accommodationRefundPercent: number;
  cleaningFeeRefund: "FULL" | "NONE";
  serviceFeeRefund: "FULL" | "NONE" | "PROPORTIONAL";
  taxesRefund: "PROPORTIONAL" | "NONE";
  summary: string;
  isPassed: boolean;
}

export interface CancellationPolicySchedule {
  hasDates: boolean;
  isNonRefundable: boolean;
  stayCategory: "SHORT_TERM" | "LONG_TERM" | "GENERAL";
  nights: number | null;
  checkInKey: string | null;
  checkOutKey: string | null;
  checkInTimeLabel: string;
  timeZone: string;
  timeZoneDisplay: string;
  activePolicyId: string;
  activePolicyLabel: string;
  shortTermPolicyId: string;
  shortTermPolicyLabel: string;
  longTermPolicyId: "FIRM" | "STRICT";
  longTermPolicyLabel: string;
  nonRefundableOptionEnabled: boolean;
  nonRefundableOptionPercentage: number | null;
  headline: string;
  summaryLines: string[];
  fullRefundDeadline: CancellationDeadlineWindow | null;
  partialRefundWindow: CancellationDeadlineWindow | null;
  nonRefundablePeriod: CancellationDeadlineWindow | null;
  afterCheckInSummary: string;
  firstNightRestriction: string;
  serviceFeeRefundRule: string;
  cleaningFeeRefundRule: string;
  scheduledPaymentRule: string;
  longTermNote: string | null;
}

function formatZonedDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(instant);
}

function formatZonedTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(instant);
}

function subtractHours(anchor: Date, hours: number): Date {
  return new Date(anchor.getTime() - hours * 3600 * 1000);
}

function extractNonRefundableOption(discounts: unknown): { enabled: boolean; percentage: number | null } {
  if (!discounts || typeof discounts !== "object" || Array.isArray(discounts)) {
    return { enabled: false, percentage: null };
  }
  const raw = (discounts as Record<string, unknown>).non_refundable;
  const enabled =
    raw === true ||
    (typeof raw === "object" && raw !== null && (raw as Record<string, unknown>).enabled === true);
  const rawPct =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>).percentage
      : null;
  const percentage = typeof rawPct === "number" && rawPct > 0 && rawPct <= 100 ? rawPct : null;
  return { enabled, percentage };
}

function buildScheduledPaymentRuleText(): string {
  const options = getAvailablePaymentTimingOptions();
  const hasSplit = options.some((opt) => opt.type === "PARTIAL");
  const hasInstallment = options.some((opt) => opt.type === "PAY_OVER_TIME");

  if (hasSplit || hasInstallment) {
    return "If you choose a scheduled payment plan (such as Pay part now, part later or Pay over time), any unpaid future installments are cancelled when a reservation is cancelled, and refunds of already-captured payments follow the active refund window at the time of cancellation.";
  }

  return "Refunds apply strictly to captured payments according to the cancellation window active when you cancel.";
}

function resolveRegistryPolicy(policyId: string, stayCategory: "SHORT_TERM" | "LONG_TERM"): PolicyDefinition | null {
  const upper = policyId.trim().toUpperCase();
  if (stayCategory === "LONG_TERM") {
    if (upper === "STRICT" || upper === "STRICT_LONG_TERM") {
      return getPolicyDefinition("STRICT_LONG_TERM", "v1");
    }
    return getPolicyDefinition("FIRM_LONG_TERM", "v1");
  }
  return getPolicyDefinition(upper, "v1");
}

function describeShortTermMilestoneSummary(
  policyId: string,
  fullMilestone: RefundMilestone | undefined,
  partialMilestone: RefundMilestone | undefined,
): { firstNightRestriction: string; longTermNote: string | null } {
  const upper = policyId.toUpperCase();
  if (upper === "NON_REFUNDABLE") {
    return {
      firstNightRestriction: "Accommodation for all nights (including the first night) is non-refundable.",
      longTermNote: null,
    };
  }
  if (upper === "FLEXIBLE") {
    return {
      firstNightRestriction: "If cancelled less than 24 hours before check-in, accommodation (including the first night) is non-refundable.",
      longTermNote: null,
    };
  }
  if (partialMilestone) {
    return {
      firstNightRestriction: `Cancellations before the ${partialMilestone.minHoursBeforeCheckIn / 24}-day deadline qualify for a ${partialMilestone.accommodationRefundPercent}% accommodation refund; after that deadline, the entire accommodation (including the first night) is non-refundable.`,
      longTermNote: null,
    };
  }
  if (fullMilestone) {
    const daysLabel = fullMilestone.minHoursBeforeCheckIn >= 48
      ? `${Math.round(fullMilestone.minHoursBeforeCheckIn / 24)} days`
      : `${fullMilestone.minHoursBeforeCheckIn} hours`;
    return {
      firstNightRestriction: `If cancelled within ${daysLabel} of check-in, accommodation (including the first night) is non-refundable.`,
      longTermNote: null,
    };
  }
  return {
    firstNightRestriction: "Check the policy cutoff dates for night-level refund eligibility.",
    longTermNote: null,
  };
}

export function buildCancellationPolicySchedule(params: {
  listing: CancellationScheduleSource;
  checkIn?: string | null;
  checkOut?: string | null;
  isNonRefundable?: boolean;
  referenceNow?: Date | null;
}): CancellationPolicySchedule {
  const { listing, checkIn, checkOut, isNonRefundable = false, referenceNow = null } = params;

  const timeZone = resolvePropertyTimeZone({
    propertyTimeZone: listing.propertyTimeZone,
    city: listing.city,
    country: listing.country,
  });
  const timeZoneDisplay = formatPropertyTimeZoneDisplay(timeZone);
  const checkInClock = listing.checkInStart || "15:00";
  const checkInTimeLabel = formatTime12h(checkInClock, "3:00 PM");

  const shortTermPolicyId = canonicalCancellationPolicy(listing.cancellationPolicy);
  const shortTermPolicyLabel = cancellationPolicyLabel(shortTermPolicyId);
  const longTermPolicyId: "FIRM" | "STRICT" =
    listing.longTermCancellationPolicy?.toUpperCase() === "STRICT" ? "STRICT" : "FIRM";
  const longTermPolicyLabel = longTermPolicyId === "STRICT" ? "Strict long-term" : "Firm long-term";
  const nonRefOption = extractNonRefundableOption(listing.discounts);
  const scheduledPaymentRule = buildScheduledPaymentRuleText();

  // Check if valid dates are selected
  let parsedIn: Date | null = null;
  let parsedOut: Date | null = null;
  if (checkIn && checkOut) {
    try {
      const cIn = parseBookingDate(checkIn);
      const cOut = parseBookingDate(checkOut);
      if (cOut > cIn) {
        parsedIn = cIn;
        parsedOut = cOut;
      }
    } catch {
      parsedIn = null;
      parsedOut = null;
    }
  }

  // ── Case A: No dates selected — return host-configured general policies ────
  if (!parsedIn || !parsedOut) {
    const shortPolicyDef = resolveRegistryPolicy(shortTermPolicyId, "SHORT_TERM");
    const longPolicyDef = resolveRegistryPolicy(longTermPolicyId, "LONG_TERM");
    const fullMilestone = shortPolicyDef?.milestones.find((m) => m.accommodationRefundPercent === 100);
    const partialMilestone = shortPolicyDef?.milestones.find(
      (m) => m.accommodationRefundPercent > 0 && m.accommodationRefundPercent < 100,
    );
    const shortMeta = describeShortTermMilestoneSummary(shortTermPolicyId, fullMilestone, partialMilestone);

    const summaryLines = [
      `${shortTermPolicyLabel}: ${shortPolicyDef?.description || "Applies to stays under 28 nights."}`,
      `Long-term stays (28+ nights): ${longTermPolicyLabel}.`,
    ];

    return {
      hasDates: false,
      isNonRefundable: false,
      stayCategory: "GENERAL",
      nights: null,
      checkInKey: null,
      checkOutKey: null,
      checkInTimeLabel,
      timeZone,
      timeZoneDisplay,
      activePolicyId: shortTermPolicyId,
      activePolicyLabel: shortTermPolicyLabel,
      shortTermPolicyId,
      shortTermPolicyLabel,
      longTermPolicyId,
      longTermPolicyLabel,
      nonRefundableOptionEnabled: nonRefOption.enabled,
      nonRefundableOptionPercentage: nonRefOption.percentage,
      headline: `Host cancellation policy: ${shortTermPolicyLabel}`,
      summaryLines,
      fullRefundDeadline: fullMilestone
        ? {
            id: "general-full",
            label: "Full refund",
            deadlineAtIso: null,
            deadlineDateLabel: null,
            deadlineTimeLabel: null,
            accommodationRefundPercent: 100,
            cleaningFeeRefund: fullMilestone.cleaningFeeRefund,
            serviceFeeRefund: fullMilestone.serviceFeeRefund,
            taxesRefund: fullMilestone.taxesRefund,
            summary: fullMilestone.description,
            isPassed: false,
          }
        : null,
      partialRefundWindow: partialMilestone
        ? {
            id: "general-partial",
            label: `Partial refund (${partialMilestone.accommodationRefundPercent}%)`,
            deadlineAtIso: null,
            deadlineDateLabel: null,
            deadlineTimeLabel: null,
            accommodationRefundPercent: partialMilestone.accommodationRefundPercent,
            cleaningFeeRefund: partialMilestone.cleaningFeeRefund,
            serviceFeeRefund: partialMilestone.serviceFeeRefund,
            taxesRefund: partialMilestone.taxesRefund,
            summary: partialMilestone.description,
            isPassed: false,
          }
        : null,
      nonRefundablePeriod: null,
      afterCheckInSummary: "After check-in, accommodation and cleaning fee are non-refundable.",
      firstNightRestriction: shortMeta.firstNightRestriction,
      serviceFeeRefundRule: "Guest service fees are refunded in full only when cancelled within the full-refund window before check-in.",
      cleaningFeeRefundRule: "Cleaning fees are refunded in full whenever a reservation is cancelled before check-in.",
      scheduledPaymentRule,
      longTermNote: `${longTermPolicyLabel}: ${longPolicyDef?.description || "Applies to stays of 28 nights or longer."}`,
    };
  }

  // ── Case B: Dates selected — resolve exact stay policy & deadline dates ───
  const checkInKey = bookingDateKey(parsedIn);
  const checkOutKey = bookingDateKey(parsedOut);
  const nights = differenceInBookingNights(parsedIn, parsedOut);
  const stayCategory: "SHORT_TERM" | "LONG_TERM" = nights >= 28 ? "LONG_TERM" : "SHORT_TERM";
  const resolvedPolicyId = isNonRefundable
    ? "NON_REFUNDABLE"
    : getCancellationPolicyForStay(listing, checkInKey, nights);

  const activePolicyLabel = isNonRefundable
    ? "Non-refundable"
    : stayCategory === "LONG_TERM"
      ? longTermPolicyLabel
      : cancellationPolicyLabel(resolvedPolicyId);

  const policyDef = isNonRefundable
    ? getPolicyDefinition("NON_REFUNDABLE", "v1")
    : resolveRegistryPolicy(resolvedPolicyId, stayCategory);

  const checkInDateTimeUtc = propertyLocalDateTimeToUtc(checkInKey, checkInClock, timeZone, 15);
  const checkInDateLabel = formatZonedDate(checkInDateTimeUtc, timeZone);

  if (isNonRefundable || resolvedPolicyId === "NON_REFUNDABLE") {
    return {
      hasDates: true,
      isNonRefundable: true,
      stayCategory,
      nights,
      checkInKey,
      checkOutKey,
      checkInTimeLabel,
      timeZone,
      timeZoneDisplay,
      activePolicyId: "NON_REFUNDABLE",
      activePolicyLabel: "Non-refundable rate",
      shortTermPolicyId,
      shortTermPolicyLabel,
      longTermPolicyId,
      longTermPolicyLabel,
      nonRefundableOptionEnabled: nonRefOption.enabled,
      nonRefundableOptionPercentage: nonRefOption.percentage,
      headline: "Non-refundable rate selected",
      summaryLines: [
        "This reservation is non-refundable for accommodation.",
        "Cleaning fee is refunded if cancelled before check-in.",
      ],
      fullRefundDeadline: null,
      partialRefundWindow: null,
      nonRefundablePeriod: {
        id: "non-refundable-rate",
        label: "Non-refundable",
        deadlineAtIso: checkInDateTimeUtc.toISOString(),
        deadlineDateLabel: checkInDateLabel,
        deadlineTimeLabel: checkInTimeLabel,
        accommodationRefundPercent: 0,
        cleaningFeeRefund: "FULL",
        serviceFeeRefund: "NONE",
        taxesRefund: "PROPORTIONAL",
        summary: "0% accommodation refund and 0% service fee refund. Cleaning fee is refunded if cancelled before check-in.",
        isPassed: false,
      },
      afterCheckInSummary: "After check-in, no refund is available for accommodation, cleaning fee, or service fee.",
      firstNightRestriction: "Accommodation for all nights (including the first night) is non-refundable at this rate.",
      serviceFeeRefundRule: "Service fees are non-refundable under the non-refundable rate.",
      cleaningFeeRefundRule: "100% of the cleaning fee is refunded if cancelled before check-in.",
      scheduledPaymentRule,
      longTermNote: null,
    };
  }

  // Long-term stays (>= 28 nights)
  if (stayCategory === "LONG_TERM") {
    const isStrictLong = resolvedPolicyId.toUpperCase().startsWith("STRICT");
    const cutoffHours = isStrictLong ? 672 : 720; // 28 days vs 30 days
    const cutoffInstant = subtractHours(checkInDateTimeUtc, cutoffHours);
    const cutoffDateLabel = formatZonedDate(cutoffInstant, timeZone);
    const cutoffTimeLabel = formatZonedTime(cutoffInstant, timeZone);
    const isPassed = referenceNow ? referenceNow.getTime() >= cutoffInstant.getTime() : false;

    const fullSummary = isStrictLong
      ? `Full refund only if cancelled within 48 hours of booking and before ${cutoffDateLabel} at ${cutoffTimeLabel}.`
      : `Full refund if cancelled before ${cutoffDateLabel} at ${cutoffTimeLabel} (30 days before check-in).`;

    const summaryLines = [
      isPassed
        ? `${activePolicyLabel}: First 30 nights are non-refundable for these dates.`
        : isStrictLong
          ? `Full refund within 48h of booking and before ${cutoffDateLabel}.`
          : `Free cancellation before ${cutoffDateLabel}.`,
      `Applies to long-term stays (${nights} nights).`,
    ];

    return {
      hasDates: true,
      isNonRefundable: false,
      stayCategory: "LONG_TERM",
      nights,
      checkInKey,
      checkOutKey,
      checkInTimeLabel,
      timeZone,
      timeZoneDisplay,
      activePolicyId: isStrictLong ? "STRICT_LONG_TERM" : "FIRM_LONG_TERM",
      activePolicyLabel,
      shortTermPolicyId,
      shortTermPolicyLabel,
      longTermPolicyId,
      longTermPolicyLabel,
      nonRefundableOptionEnabled: nonRefOption.enabled,
      nonRefundableOptionPercentage: nonRefOption.percentage,
      headline: summaryLines[0],
      summaryLines,
      fullRefundDeadline: {
        id: "long-term-full",
        label: "Full refund deadline",
        deadlineAtIso: cutoffInstant.toISOString(),
        deadlineDateLabel: cutoffDateLabel,
        deadlineTimeLabel: cutoffTimeLabel,
        accommodationRefundPercent: 100,
        cleaningFeeRefund: "FULL",
        serviceFeeRefund: "FULL",
        taxesRefund: "PROPORTIONAL",
        summary: fullSummary,
        isPassed,
      },
      partialRefundWindow: null,
      nonRefundablePeriod: {
        id: "long-term-late",
        label: "After full-refund deadline",
        deadlineAtIso: cutoffInstant.toISOString(),
        deadlineDateLabel: cutoffDateLabel,
        deadlineTimeLabel: cutoffTimeLabel,
        endAtIso: checkInDateTimeUtc.toISOString(),
        endDateLabel: checkInDateLabel,
        endTimeLabel: checkInTimeLabel,
        accommodationRefundPercent: 0,
        cleaningFeeRefund: "FULL",
        serviceFeeRefund: "NONE",
        taxesRefund: "PROPORTIONAL",
        summary: "After the cutoff, the first 30 days of the stay are non-refundable. Cleaning fee is refunded if cancelled before check-in.",
        isPassed: false,
      },
      afterCheckInSummary: "After check-in, the first 30 days remain non-refundable under long-term stay terms.",
      firstNightRestriction: "After the full-refund window closes, the first 30 nights (including the first night) are non-refundable.",
      serviceFeeRefundRule: "Service fees are refunded in full when eligible for a full refund prior to the deadline.",
      cleaningFeeRefundRule: "Cleaning fees are refunded if cancelled before check-in.",
      scheduledPaymentRule,
      longTermNote: policyDef?.description || null,
    };
  }

  // Short-term stays (< 28 nights): derive directly from REFUND_POLICY_REGISTRY milestones
  const milestones = [...(policyDef?.milestones ?? [])].sort(
    (a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn,
  );
  const fullMilestone = milestones.find((m) => m.accommodationRefundPercent === 100);
  const partialMilestone = milestones.find(
    (m) => m.accommodationRefundPercent > 0 && m.accommodationRefundPercent < 100,
  );
  const lateMilestone = milestones.find((m) => m.accommodationRefundPercent === 0);

  let fullRefundDeadline: CancellationDeadlineWindow | null = null;
  if (fullMilestone) {
    const cutoffInstant = subtractHours(checkInDateTimeUtc, fullMilestone.minHoursBeforeCheckIn);
    const cutoffDateLabel = formatZonedDate(cutoffInstant, timeZone);
    const cutoffTimeLabel = formatZonedTime(cutoffInstant, timeZone);
    const isPassed = referenceNow ? referenceNow.getTime() >= cutoffInstant.getTime() : false;

    fullRefundDeadline = {
      id: "short-term-full",
      label: "Full refund",
      deadlineAtIso: cutoffInstant.toISOString(),
      deadlineDateLabel: cutoffDateLabel,
      deadlineTimeLabel: cutoffTimeLabel,
      accommodationRefundPercent: 100,
      cleaningFeeRefund: fullMilestone.cleaningFeeRefund,
      serviceFeeRefund: fullMilestone.serviceFeeRefund,
      taxesRefund: fullMilestone.taxesRefund,
      summary: `Cancel before ${cutoffDateLabel} at ${cutoffTimeLabel} for a 100% refund of accommodation, cleaning fee, and service fee.`,
      isPassed,
    };
  }

  let partialRefundWindow: CancellationDeadlineWindow | null = null;
  if (partialMilestone) {
    const startHours = partialMilestone.maxHoursBeforeCheckIn ?? partialMilestone.minHoursBeforeCheckIn;
    const endHours = partialMilestone.minHoursBeforeCheckIn;
    const startInstant = subtractHours(checkInDateTimeUtc, startHours);
    const endInstant = subtractHours(checkInDateTimeUtc, endHours);
    const startDateLabel = formatZonedDate(startInstant, timeZone);
    const startTimeLabel = formatZonedTime(startInstant, timeZone);
    const endDateLabel = formatZonedDate(endInstant, timeZone);
    const endTimeLabel = formatZonedTime(endInstant, timeZone);
    const isPassed = referenceNow ? referenceNow.getTime() >= endInstant.getTime() : false;

    partialRefundWindow = {
      id: "short-term-partial",
      label: `Partial refund (${partialMilestone.accommodationRefundPercent}%)`,
      deadlineAtIso: startInstant.toISOString(),
      deadlineDateLabel: startDateLabel,
      deadlineTimeLabel: startTimeLabel,
      endAtIso: endInstant.toISOString(),
      endDateLabel,
      endTimeLabel,
      accommodationRefundPercent: partialMilestone.accommodationRefundPercent,
      cleaningFeeRefund: partialMilestone.cleaningFeeRefund,
      serviceFeeRefund: partialMilestone.serviceFeeRefund,
      taxesRefund: partialMilestone.taxesRefund,
      summary: `Cancel between ${startDateLabel} (${startTimeLabel}) and ${endDateLabel} (${endTimeLabel}) for a ${partialMilestone.accommodationRefundPercent}% accommodation refund plus 100% of the cleaning fee.`,
      isPassed,
    };
  }

  let nonRefundablePeriod: CancellationDeadlineWindow | null = null;
  if (lateMilestone) {
    const lateStartHours = lateMilestone.maxHoursBeforeCheckIn ?? 24;
    const startInstant = subtractHours(checkInDateTimeUtc, lateStartHours);
    const startDateLabel = formatZonedDate(startInstant, timeZone);
    const startTimeLabel = formatZonedTime(startInstant, timeZone);

    nonRefundablePeriod = {
      id: "short-term-late",
      label: "Accommodation non-refundable",
      deadlineAtIso: startInstant.toISOString(),
      deadlineDateLabel: startDateLabel,
      deadlineTimeLabel: startTimeLabel,
      endAtIso: checkInDateTimeUtc.toISOString(),
      endDateLabel: checkInDateLabel,
      endTimeLabel: checkInTimeLabel,
      accommodationRefundPercent: 0,
      cleaningFeeRefund: lateMilestone.cleaningFeeRefund,
      serviceFeeRefund: lateMilestone.serviceFeeRefund,
      taxesRefund: lateMilestone.taxesRefund,
      summary: `From ${startDateLabel} at ${startTimeLabel} until check-in, accommodation and service fee are non-refundable; 100% of the cleaning fee is refunded.`,
      isPassed: false,
    };
  }

  const shortMeta = describeShortTermMilestoneSummary(resolvedPolicyId, fullMilestone, partialMilestone);

  const summaryLines: string[] = [];
  if (fullRefundDeadline && !fullRefundDeadline.isPassed) {
    summaryLines.push(`Free cancellation before ${fullRefundDeadline.deadlineDateLabel}.`);
  } else if (partialRefundWindow && !partialRefundWindow.isPassed) {
    summaryLines.push(`${partialRefundWindow.accommodationRefundPercent}% accommodation refund before ${partialRefundWindow.endDateLabel}.`);
  } else if (nonRefundablePeriod) {
    summaryLines.push(`Non-refundable accommodation for check-in on ${checkInDateLabel} (cleaning fee refunded before check-in).`);
  }

  if (partialRefundWindow && fullRefundDeadline && !fullRefundDeadline.isPassed) {
    summaryLines.push(`50% refund until ${partialRefundWindow.endDateLabel}.`);
  } else if (fullRefundDeadline && nonRefundablePeriod && !partialRefundWindow && !fullRefundDeadline.isPassed) {
    summaryLines.push(`${activePolicyLabel} policy · before ${fullRefundDeadline.deadlineTimeLabel} local time.`);
  }

  return {
    hasDates: true,
    isNonRefundable: false,
    stayCategory: "SHORT_TERM",
    nights,
    checkInKey,
    checkOutKey,
    checkInTimeLabel,
    timeZone,
    timeZoneDisplay,
    activePolicyId: resolvedPolicyId,
    activePolicyLabel,
    shortTermPolicyId,
    shortTermPolicyLabel,
    longTermPolicyId,
    longTermPolicyLabel,
    nonRefundableOptionEnabled: nonRefOption.enabled,
    nonRefundableOptionPercentage: nonRefOption.percentage,
    headline: summaryLines[0] || `${activePolicyLabel} cancellation policy`,
    summaryLines,
    fullRefundDeadline,
    partialRefundWindow,
    nonRefundablePeriod,
    afterCheckInSummary: "After check-in, accommodation, cleaning fee, and service fee are non-refundable.",
    firstNightRestriction: shortMeta.firstNightRestriction,
    serviceFeeRefundRule: fullRefundDeadline
      ? `Service fee is 100% refunded if cancelled before ${fullRefundDeadline.deadlineDateLabel} at ${fullRefundDeadline.deadlineTimeLabel}; non-refundable after that cutoff.`
      : "Service fee is non-refundable under this policy.",
    cleaningFeeRefundRule: "100% of the cleaning fee is refunded whenever you cancel before check-in.",
    scheduledPaymentRule,
    longTermNote: null,
  };
}
