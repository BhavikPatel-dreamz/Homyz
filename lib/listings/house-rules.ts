import { REQUEST_TO_BOOK_RESPONSE_HOURS } from "@/lib/booking/booking-expiry";
import { resolveBookingMode, type BookingMode } from "@/lib/booking/booking-mode";
import { formatTime12h } from "@/lib/booking/booking-time";
import { resolvePropertyTimeZone } from "@/lib/booking/property-timezone";
import { formatListingPrice } from "@/lib/currency";

export type HouseRuleIconKey =
  | "checkin"
  | "checkout"
  | "guests"
  | "pets"
  | "smoking"
  | "quiet"
  | "events"
  | "photography"
  | "timezone"
  | "rule"
  | "deposit";

export interface BookingMethodSummary {
  mode: BookingMode;
  title: string;
  description: string;
  confirmationWindowHours: number | null;
}

export interface HouseRuleEntry {
  id: string;
  icon: HouseRuleIconKey;
  label: string;
  detail?: string;
}

export interface HouseRulesSummary {
  bookingMethod: BookingMethodSummary;
  timeZone: string;
  timeZoneDisplay: string;
  checkInSummary: string | null;
  checkOutSummary: string | null;
  checkInOutPreview: string[];
  checkInOutEntries: HouseRuleEntry[];
  standardRules: HouseRuleEntry[];
  additionalRulesText: string | null;
  chargesAndRestrictions: HouseRuleEntry[];
  houseRulesPreview: string[];
}

export interface HouseRulesSource {
  bookingMode?: unknown;
  bookingApprovalMode?: unknown;
  instantBook?: unknown;
  requireGoodTrackRecord?: boolean | null;
  requireProfilePhoto?: boolean | null;
  checkInStart?: string | null;
  checkInEnd?: string | null;
  checkOutTime?: string | null;
  propertyTimeZone?: string | null;
  city?: string | null;
  country?: string | null;
  guests?: number | null;
  petsAllowed?: boolean | null;
  maxPets?: number | null;
  petFee?: number | null;
  petRestrictions?: string | null;
  dogsAllowed?: boolean | null;
  catsAllowed?: boolean | null;
  smokingAllowed?: boolean | null;
  smokingLocation?: string | null;
  eventsAllowed?: boolean | null;
  photographyAllowed?: boolean | null;
  quietHours?: boolean | null;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  houseRules?: string[] | null;
  additionalRules?: string | null;
  securityDeposit?: number | null;
  extraGuestFee?: number | null;
  currency?: string | null;
}

export function formatPropertyTimeZoneDisplay(timeZone: string, referenceDate: Date = new Date("2026-01-15T12:00:00Z")): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(referenceDate);
    const offset = parts.find((part) => part.type === "timeZoneName")?.value;
    const readableZone = timeZone.replace(/_/g, " ");
    return offset ? `${readableZone} (${offset})` : readableZone;
  } catch {
    return timeZone;
  }
}

function isFlexibleTime(value: string | null | undefined): boolean {
  return Boolean(value && /flexible/i.test(value.trim()));
}

function formatClockTime(value: string | null | undefined): string | null {
  if (!value || !value.trim() || isFlexibleTime(value)) return null;
  const formatted = formatTime12h(value, "");
  return formatted || null;
}

function humanizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function matchesStructuredRule(ruleText: string, keywords: RegExp): boolean {
  return keywords.test(ruleText.trim().toLowerCase());
}

export function buildBookingMethodSummary(source: HouseRulesSource): BookingMethodSummary {
  const mode = resolveBookingMode(source);

  if (mode === "INSTANT_BOOK") {
    return {
      mode,
      title: "Instant booking",
      description: source.requireGoodTrackRecord
        ? "Book immediately without waiting for host approval (requires a positive stay track record)."
        : "Your reservation is confirmed immediately upon booking without waiting for host approval.",
      confirmationWindowHours: null,
    };
  }

  return {
    mode,
    title: "Request to book",
    description: `The host has ${REQUEST_TO_BOOK_RESPONSE_HOURS} hours to review and confirm your reservation request.`,
    confirmationWindowHours: REQUEST_TO_BOOK_RESPONSE_HOURS,
  };
}

export function buildHouseRulesSummary(source: HouseRulesSource): HouseRulesSummary {
  const bookingMethod = buildBookingMethodSummary(source);
  const timeZone = resolvePropertyTimeZone({
    propertyTimeZone: source.propertyTimeZone,
    city: source.city,
    country: source.country,
  });
  const timeZoneDisplay = formatPropertyTimeZoneDisplay(timeZone);

  const checkInStartFormatted = formatClockTime(source.checkInStart);
  const checkInEndIsFlexible = isFlexibleTime(source.checkInEnd);
  const checkInEndFormatted = checkInEndIsFlexible ? null : formatClockTime(source.checkInEnd);
  const checkOutFormatted = formatClockTime(source.checkOutTime);

  const checkInSummary = checkInStartFormatted
    ? checkInEndFormatted
      ? `Check-in: ${checkInStartFormatted} – ${checkInEndFormatted}`
      : checkInEndIsFlexible
        ? `Check-in: From ${checkInStartFormatted} (flexible end time)`
        : `Check-in after ${checkInStartFormatted}`
    : checkInEndFormatted
      ? `Check-in before ${checkInEndFormatted}`
      : checkInEndIsFlexible
        ? "Flexible check-in time"
        : null;

  const checkOutSummary = checkOutFormatted
    ? `Checkout before ${checkOutFormatted}`
    : isFlexibleTime(source.checkOutTime)
      ? "Flexible checkout time"
      : null;

  const checkInOutPreview = [
    ...(checkInSummary ? [checkInSummary] : []),
    ...(checkOutSummary ? [checkOutSummary] : []),
    `Local time: ${timeZoneDisplay}`,
  ];

  const checkInOutEntries: HouseRuleEntry[] = [
    ...(checkInSummary ? [{ id: "check-in", icon: "checkin" as const, label: checkInSummary }] : []),
    ...(checkOutSummary ? [{ id: "check-out", icon: "checkout" as const, label: checkOutSummary }] : []),
    {
      id: "timezone",
      icon: "timezone",
      label: `Property timezone: ${timeZoneDisplay}`,
    },
  ];

  const standardRules: HouseRuleEntry[] = [];

  if (typeof source.guests === "number" && source.guests > 0) {
    standardRules.push({
      id: "max-guests",
      icon: "guests",
      label: `${source.guests} ${source.guests === 1 ? "guest" : "guests"} maximum overnight`,
    });
  }

  if (source.petsAllowed === false) {
    standardRules.push({
      id: "pets",
      icon: "pets",
      label: "No pets allowed",
    });
  } else if (source.petsAllowed === true) {
    const petParts: string[] = [];
    if (typeof source.maxPets === "number" && source.maxPets > 0) {
      petParts.push(`up to ${source.maxPets} ${source.maxPets === 1 ? "pet" : "pets"}`);
    }
    if (source.dogsAllowed === true && source.catsAllowed === false) {
      petParts.push("dogs allowed, no cats");
    } else if (source.catsAllowed === true && source.dogsAllowed === false) {
      petParts.push("cats allowed, no dogs");
    }
    standardRules.push({
      id: "pets",
      icon: "pets",
      label: petParts.length > 0 ? `Pets allowed (${petParts.join(", ")})` : "Pets allowed",
    });
  }

  if (source.smokingAllowed === false) {
    standardRules.push({
      id: "smoking",
      icon: "smoking",
      label: "No smoking, vaping, or e-cigarettes",
    });
  } else if (source.smokingAllowed === true) {
    standardRules.push({
      id: "smoking",
      icon: "smoking",
      label: source.smokingLocation === "OUTSIDE_ONLY"
        ? "Smoking, vaping, and e-cigarettes allowed outside only"
        : source.smokingLocation
          ? `Smoking, vaping, and e-cigarettes allowed (${humanizeToken(source.smokingLocation)})`
          : "Smoking, vaping, and e-cigarettes allowed",
    });
  }

  const quietStart = formatClockTime(source.quietHoursStart);
  const quietEnd = formatClockTime(source.quietHoursEnd);
  if (source.quietHours === true) {
    standardRules.push({
      id: "quiet-hours",
      icon: "quiet",
      label: quietStart && quietEnd ? `Quiet hours: ${quietStart} – ${quietEnd}` : "Quiet hours apply",
    });
  } else if (source.quietHours === false) {
    standardRules.push({
      id: "quiet-hours",
      icon: "quiet",
      label: "No scheduled quiet hours",
    });
  }

  if (source.eventsAllowed === false) {
    standardRules.push({
      id: "events",
      icon: "events",
      label: "No parties or events",
    });
  } else if (source.eventsAllowed === true) {
    standardRules.push({
      id: "events",
      icon: "events",
      label: "Parties and events allowed",
    });
  }

  if (source.photographyAllowed === false) {
    standardRules.push({
      id: "photography",
      icon: "photography",
      label: "No commercial photography or filming",
    });
  } else if (source.photographyAllowed === true) {
    standardRules.push({
      id: "photography",
      icon: "photography",
      label: "Commercial photography and filming allowed",
    });
  }

  if (Array.isArray(source.houseRules)) {
    const seen = new Set(standardRules.map((entry) => entry.label.toLowerCase()));
    source.houseRules.forEach((rawRule, index) => {
      if (typeof rawRule !== "string") return;
      const trimmed = rawRule.trim();
      if (!trimmed) return;
      if (source.petsAllowed !== null && matchesStructuredRule(trimmed, /\bpets?\b/)) return;
      if (source.smokingAllowed !== null && matchesStructuredRule(trimmed, /\bsmok|vaping|e-?cig/)) return;
      if (source.eventsAllowed !== null && matchesStructuredRule(trimmed, /\bpart(y|ies)|events?\b/)) return;
      if (source.photographyAllowed !== null && matchesStructuredRule(trimmed, /\bphotograph|filming\b/)) return;
      if (source.quietHours !== null && matchesStructuredRule(trimmed, /\bquiet\s*hours\b/)) return;
      if (seen.has(trimmed.toLowerCase())) return;
      seen.add(trimmed.toLowerCase());
      standardRules.push({
        id: `custom-rule-${index}`,
        icon: "rule",
        label: trimmed,
      });
    });
  }

  const currency = source.currency || "SAR";
  const chargesAndRestrictions: HouseRuleEntry[] = [];

  if (source.petsAllowed === true && source.petRestrictions?.trim()) {
    chargesAndRestrictions.push({
      id: "pet-restrictions",
      icon: "pets",
      label: "Pet restrictions",
      detail: source.petRestrictions.trim(),
    });
  }

  if (source.petsAllowed === true && typeof source.petFee === "number" && source.petFee > 0) {
    chargesAndRestrictions.push({
      id: "pet-fee",
      icon: "deposit",
      label: `Pet fee: ${formatListingPrice(source.petFee, currency)}`,
      detail: "Applies when traveling with pets.",
    });
  }

  if (typeof source.securityDeposit === "number" && source.securityDeposit > 0) {
    chargesAndRestrictions.push({
      id: "security-deposit",
      icon: "deposit",
      label: `Security deposit: ${formatListingPrice(source.securityDeposit, currency)}`,
      detail: "Configured by the host for damage protection.",
    });
  }

  if (typeof source.extraGuestFee === "number" && source.extraGuestFee > 0) {
    chargesAndRestrictions.push({
      id: "extra-guest-fee",
      icon: "guests",
      label: `Extra guest fee: ${formatListingPrice(source.extraGuestFee, currency)} per night`,
      detail: "Applies per additional guest beyond included base occupancy.",
    });
  }

  const additionalRulesText = source.additionalRules?.trim() || null;

  const houseRulesPreview = standardRules.slice(0, 3).map((entry) => entry.label);
  if (houseRulesPreview.length < 3 && additionalRulesText) {
    const firstLine = additionalRulesText.split(/\r?\n/).find((line) => line.trim().length > 0)?.trim();
    if (firstLine) {
      houseRulesPreview.push(firstLine);
    }
  }

  return {
    bookingMethod,
    timeZone,
    timeZoneDisplay,
    checkInSummary,
    checkOutSummary,
    checkInOutPreview,
    checkInOutEntries,
    standardRules,
    additionalRulesText,
    chargesAndRestrictions,
    houseRulesPreview,
  };
}
