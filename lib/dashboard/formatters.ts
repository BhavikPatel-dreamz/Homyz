/**
 * Centralized formatting utilities for Homyz host reporting surfaces.
 * Keeps percentages, ratings, durations, monetary precision, dates,
 * and status labels consistent across Dashboard, Earnings, Insights, and Operations.
 */

export function formatPercentage(
  value: number | null | undefined,
  options: { decimals?: number } = {},
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const decimals = options.decimals ?? 1;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  if (Object.is(rounded, -0) || rounded === 0) return "0%";
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(decimals)}%`;
}

export function formatRating(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return (Math.round(value * 100) / 100).toFixed(2);
}

export function formatStayNights(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  const label = rounded === 1 ? "night" : "nights";
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${label}`;
}

export function formatResponseDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—";
  if (minutes < 60) {
    const rounded = Math.max(1, Math.round(minutes));
    return `${rounded} ${rounded === 1 ? "minute" : "minutes"}`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  if (rem === 0) {
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  return `${hours} ${hours === 1 ? "hour" : "hours"} ${rem} min`;
}

export function formatDurationHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || Number.isNaN(hours)) return "—";
  const rounded = Math.round(hours * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${rounded === 1 ? "hour" : "hours"}`;
}

export function formatExactCurrency(
  cents: number | null | undefined,
  currency = "SAR",
  locale = "en-US",
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  const code = (currency || "SAR").toUpperCase();
  const abs = Math.abs(cents) / 100;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return cents < 0 ? `−${code} ${formatted}` : `${code} ${formatted}`;
}

export function formatSummaryCurrency(
  cents: number | null | undefined,
  currency = "SAR",
  locale = "en-US",
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  const code = (currency || "SAR").toUpperCase();
  const abs = Math.abs(cents) / 100;
  const hasFraction = Math.round(Math.abs(cents)) % 100 !== 0;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(abs);
  return cents < 0 ? `−${code} ${formatted}` : `${code} ${formatted}`;
}

export function formatCompactCurrency(
  cents: number | null | undefined,
  currency = "SAR",
): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  const code = (currency || "SAR").toUpperCase();
  const sign = cents < 0 ? "−" : "";
  const units = Math.abs(cents) / 100;
  if (units >= 1_000_000) {
    return `${sign}${code} ${(units / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (units >= 10_000) {
    return `${sign}${code} ${Math.round(units / 1_000)}k`;
  }
  if (units >= 1_000) {
    return `${sign}${code} ${(units / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${sign}${code} ${Math.round(units)}`;
}

export function formatReportingDate(
  value: string | Date | null | undefined,
  locale = "en-US",
  fallback = "—",
): string {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function formatShortUtcDate(
  value: string | Date | null | undefined,
  locale = "en-US",
  fallback = "—",
): string {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export type PayoutStatusDisplay = {
  label: string;
  description: string;
  tone: "success" | "warning" | "danger" | "muted" | "default";
};

export function describePayoutStatus(
  status: string,
  scheduledDateIso?: string | null,
): PayoutStatusDisplay {
  const isOverdue =
    status === "ELIGIBLE_SETTLEMENT" &&
    Boolean(scheduledDateIso) &&
    new Date(scheduledDateIso as string).getTime() < Date.now() - 48 * 3600_000;

  switch (status) {
    case "PAID":
      return {
        label: "Paid",
        description: "Transfer executed",
        tone: "success",
      };
    case "PROCESSING":
      return {
        label: "Processing",
        description: "Transfer in progress",
        tone: "default",
      };
    case "ELIGIBLE_SETTLEMENT":
      return isOverdue
        ? {
            label: "Eligible (overdue)",
            description: "Past scheduled date — awaiting settlement release",
            tone: "warning",
          }
        : {
            label: "Eligible for settlement",
            description: "Ready for administrator settlement",
            tone: "warning",
          };
    case "SCHEDULED":
      return {
        label: "Scheduled",
        description: "Releases 24 hours after check-in",
        tone: "muted",
      };
    case "ON_HOLD":
      return {
        label: "On hold",
        description: "Paused for review or active dispute",
        tone: "warning",
      };
    case "FAILED":
      return {
        label: "Failed",
        description: "Payout transfer failed — check payout method",
        tone: "danger",
      };
    case "REQUIRES_REVIEW":
      return {
        label: "Requires review",
        description: "Pending financial reconciliation",
        tone: "warning",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        description: "Reservation cancelled",
        tone: "muted",
      };
    default:
      return {
        label: status.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()),
        description: "Status recorded",
        tone: "muted",
      };
  }
}

export function describeListingStatus(
  input?:
    | string
    | null
    | { status?: string | null; published?: boolean; isPaused?: boolean },
  publishedArg?: boolean,
  isPausedArg?: boolean,
): { label: string; tone: "success" | "warning" | "muted"; isDraft: boolean } {
  const status = typeof input === "object" && input !== null ? input.status : input;
  const published =
    typeof input === "object" && input !== null ? input.published : publishedArg;
  const isPaused =
    typeof input === "object" && input !== null ? input.isPaused : isPausedArg;

  if (isPaused) {
    return { label: "Paused", tone: "warning", isDraft: false };
  }
  if (published && status === "ACTIVE") {
    return { label: "Active", tone: "success", isDraft: false };
  }
  if (status === "DRAFT" || status === "IN_PROGRESS" || published === false) {
    return { label: "Draft", tone: "muted", isDraft: true };
  }
  return { label: "Unpublished", tone: "muted", isDraft: false };
}
