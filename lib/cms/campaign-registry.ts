import { z } from "zod";

/**
 * HOMYZ — Phase 01 / Part 01
 * Authoritative Campaign Registry & Validation Schemas
 *
 * Support strictly three campaign types:
 * 1. MARKETING: No financial discounts; promotes destinations, properties, or seasonal travel.
 * 2. AUTOMATIC_DISCOUNT: Automatically applies financial discount to bookings.
 * 3. COUPON: Requires a unique promo code to unlock discounts.
 */

export const CAMPAIGN_TYPES = ["MARKETING", "AUTOMATIC_DISCOUNT", "COUPON"] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export const DISCOUNT_TYPES = ["PERCENTAGE", "FIXED_AMOUNT"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const FUNDING_SOURCES = ["HOMYZ", "HOST", "SHARED"] as const;
export type FundingSource = (typeof FUNDING_SOURCES)[number];

export const CTA_TARGET_TYPES = [
  "CAMPAIGN_PROPERTIES",
  "DESTINATION",
  "PROPERTY",
  "INTERNAL_PAGE",
  "NONE",
] as const;
export type CtaTargetType = (typeof CTA_TARGET_TYPES)[number];

export type CampaignPublicationState = "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
export type CampaignEffectiveStatus = "DRAFT" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "EXPIRED" | "UNPUBLISHED";
export type CampaignFinancialReadiness =
  | "NOT_APPLICABLE"
  | "READY"
  | "AWAITING_HOST_AUTHORIZATION"
  | "NO_ELIGIBLE_PROPERTIES"
  | "INTEGRATION_PENDING";

export const SELECTION_METHODS = ["AUTOMATIC", "MANUAL", "HYBRID"] as const;
export type SelectionMethod = (typeof SELECTION_METHODS)[number];

export const SELECTION_METHOD_METADATA: Record<
  SelectionMethod,
  { label: string; badgeLabel: string; description: string }
> = {
  AUTOMATIC: {
    label: "Automatic Selection",
    badgeLabel: "Auto",
    description: "Identify properties matching configured location, category, amenities, and criteria.",
  },
  MANUAL: {
    label: "Manual Selection",
    badgeLabel: "Manual",
    description: "Search and hand-pick specific properties in your desired order.",
  },
  HYBRID: {
    label: "Hybrid Selection",
    badgeLabel: "Hybrid",
    description: "Hand-picked properties appear first, followed by matching automatic properties.",
  },
};

export const AUDIENCE_TYPES = ["ALL", "NEW_GUESTS", "RETURNING_GUESTS"] as const;
export type AudienceType = (typeof AUDIENCE_TYPES)[number];

export const AUDIENCE_TYPE_METADATA: Record<
  AudienceType,
  { label: string; description: string }
> = {
  ALL: {
    label: "All Eligible Guests",
    description: "Open to any registered guest or visitor across the platform.",
  },
  NEW_GUESTS: {
    label: "New Guests Only",
    description: "Guests who have never completed a previous booking on Homyz.",
  },
  RETURNING_GUESTS: {
    label: "Returning Guests Only",
    description: "Guests who have completed at least one previous stay on Homyz.",
  },
};

export const PropertyFilterSchema = z.object({
  country: z.string().trim().nullable().optional().default(null),
  city: z.string().trim().nullable().optional().default(null),
  category: z.string().trim().nullable().optional().default(null),
  amenities: z.array(z.string().trim()).default([]),
  minPrice: z.number().nonnegative().nullable().optional().default(null),
  maxPrice: z.number().positive().nullable().optional().default(null),
  featuredOnly: z.boolean().default(false),
  minRating: z.number().min(0).max(5).nullable().optional().default(null),
});
export type PropertyFilter = z.infer<typeof PropertyFilterSchema>;

export const DEFAULT_PROPERTY_FILTER: PropertyFilter = {
  country: null,
  city: null,
  category: null,
  amenities: [],
  minPrice: null,
  maxPrice: null,
  featuredOnly: false,
  minRating: null,
};

export const PropertySelectionSchema = z.object({
  selectionMethod: z.enum(SELECTION_METHODS).default("AUTOMATIC"),
  filters: PropertyFilterSchema.nullable().optional().transform((val) => val ?? DEFAULT_PROPERTY_FILTER).default(DEFAULT_PROPERTY_FILTER),
  manualPropertyIds: z.array(z.string().trim()).default([]),
});
export type PropertySelection = z.infer<typeof PropertySelectionSchema>;

export const DEFAULT_PROPERTY_SELECTION: PropertySelection = {
  selectionMethod: "AUTOMATIC",
  filters: DEFAULT_PROPERTY_FILTER,
  manualPropertyIds: [],
};

export const AudienceTargetingSchema = z.object({
  audienceType: z.enum(AUDIENCE_TYPES).default("ALL"),
  visitorCountries: z.array(z.string().trim().toUpperCase()).default([]),
});
export type AudienceTargeting = z.infer<typeof AudienceTargetingSchema>;

export const DEFAULT_AUDIENCE_TARGETING: AudienceTargeting = {
  audienceType: "ALL",
  visitorCountries: [],
};

export const HOST_PARTICIPATION_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "WITHDRAWN",
] as const;
export type HostParticipationStatus = (typeof HOST_PARTICIPATION_STATUSES)[number];

export interface HostParticipationRecord {
  hostId: string;
  status: HostParticipationStatus;
  /** Listings included in the invitation's current financial terms. */
  invitedListingIds?: string[];
  acceptedListingIds: string[];
  declinedListingIds: string[];
  /** Previously accepted listing IDs retained for audit visibility when terms change. */
  previousAcceptedListingIds?: string[];
  termsAcknowledged?: boolean;
  /** Published campaign revision whose terms were sent to the host. */
  invitationCampaignVersionId?: string | null;
  /** Published campaign revision whose financial terms the host accepted. */
  acceptedCampaignVersionId?: string | null;
  /**
   * Stable consent scope for material campaign terms. Excludes editorial copy,
   * imagery, CTA, appearance, homepage placement, and property selection so
   * non-material updates preserve existing Host approvals.
   */
  acceptedFinancialTermsFingerprint?: string | null;
  invitedAt?: string | null;
  lastNotifiedAt?: string | null;
  lastReminderAt?: string | null;
  termsUpdatedAt?: string | null;
  respondedAt: string | null;
  updatedAt: string;
  notes?: string | null;
}

function normalizeNullableIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Returns the legacy offer-only financial terms fingerprint preserved for
 * backward compatibility with stored consent records.
 */
export function getCampaignFinancialTermsFingerprint(payload: CampaignPayload): string {
  const { offer } = payload;
  return JSON.stringify({
    campaignType: payload.campaignType,
    discountType: offer.discountType ?? null,
    discountValue: offer.discountValue ?? null,
    currency: offer.currency?.trim().toUpperCase() || "SAR",
    fundingSource: offer.fundingSource ?? null,
    platformSharePercent: offer.platformSharePercent ?? null,
    hostSharePercent: offer.hostSharePercent ?? null,
    minStayNights: offer.minStayNights ?? null,
    minBookingAmount: offer.minBookingAmount ?? null,
    maxDiscountPerBooking: offer.maxDiscountPerBooking ?? null,
    budget: offer.budget ?? null,
    maxTotalRedemptions: offer.maxTotalRedemptions ?? null,
    maxRedemptionsPerGuest: offer.maxRedemptionsPerGuest ?? null,
    allowHostDiscountCombinations: Boolean(offer.allowHostDiscountCombinations),
  });
}

/**
 * Authoritative material-terms fingerprint governing Host authorization.
 * Includes financial offer conditions AND agreed participation dates, while
 * deliberately excluding editorial fields (name, heading, subtitle, description,
 * cover image, badge, colors, overlay, CTA, homepage placement) and property scope.
 */
export function getCampaignMaterialTermsFingerprint(payload: CampaignPayload): string {
  const { offer, schedule } = payload;
  return JSON.stringify({
    campaignType: payload.campaignType,
    discountType: offer.discountType ?? null,
    discountValue: offer.discountValue ?? null,
    currency: offer.currency?.trim().toUpperCase() || "SAR",
    fundingSource: offer.fundingSource ?? null,
    platformSharePercent: offer.platformSharePercent ?? null,
    hostSharePercent: offer.hostSharePercent ?? null,
    minStayNights: offer.minStayNights ?? null,
    minBookingAmount: offer.minBookingAmount ?? null,
    maxDiscountPerBooking: offer.maxDiscountPerBooking ?? null,
    budget: offer.budget ?? null,
    maxTotalRedemptions: offer.maxTotalRedemptions ?? null,
    maxRedemptionsPerGuest: offer.maxRedemptionsPerGuest ?? null,
    allowHostDiscountCombinations: Boolean(offer.allowHostDiscountCombinations),
    scheduleStartAt: schedule.startImmediately ? null : normalizeNullableIso(schedule.startAt),
    scheduleEndAt: normalizeNullableIso(schedule.endAt),
  });
}

export const CAMPAIGN_TYPE_METADATA: Record<
  CampaignType,
  {
    label: string;
    badgeLabel: string;
    description: string;
    hasFinancialOffer: boolean;
    requiresCouponCode: boolean;
  }
> = {
  MARKETING: {
    label: "Marketing Campaign",
    badgeLabel: "Marketing",
    description: "Promote destinations, properties or seasonal travel without financial discounts.",
    hasFinancialOffer: false,
    requiresCouponCode: false,
  },
  AUTOMATIC_DISCOUNT: {
    label: "Automatic Discount Campaign",
    badgeLabel: "Auto Discount",
    description: "Automatically apply a financial discount to eligible bookings.",
    hasFinancialOffer: true,
    requiresCouponCode: false,
  },
  COUPON: {
    label: "Coupon Campaign",
    badgeLabel: "Coupon Code",
    description: "Give eligible guests discounts using promotional codes.",
    hasFinancialOffer: true,
    requiresCouponCode: true,
  },
};

export const FUNDING_SOURCE_LABELS: Record<FundingSource, string> = {
  HOMYZ: "Homyz-funded",
  HOST: "Host-funded",
  SHARED: "Shared-funded",
};

export const CampaignCtaSchema = z.object({
  label: z.string().trim().max(50).default(""),
  targetType: z.enum(CTA_TARGET_TYPES).default("NONE"),
  targetReference: z.string().trim().max(250).default(""),
});
export type CampaignCta = z.infer<typeof CampaignCtaSchema>;

/**
 * Appearance travels with the campaign payload, so the editor preview, draft
 * revisions, and published placements all resolve exactly the same values.
 * Only six-digit hex colors are accepted: this keeps inline styles safe while
 * still giving editors precise colour control.
 */
export const DEFAULT_CAMPAIGN_APPEARANCE = {
  headlineColor: "#FFFFFF",
  subtitleColor: "#FFFFFF",
  descriptionColor: "#FFFFFF",
  ctaTextColor: "#111827",
  ctaBackgroundColor: "#FFFFFF",
  badgeTextColor: "#111827",
  badgeBackgroundColor: "#FBBF24",
  overlayColor: "#000000",
  overlayOpacity: 55,
} as const;

const HexColorSchema = z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Use a six-digit HEX color, for example #FFFFFF.")
  .transform((value) => value.toUpperCase());

export const CampaignAppearanceSchema = z.object({
  headlineColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.headlineColor),
  subtitleColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.subtitleColor),
  descriptionColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.descriptionColor),
  ctaTextColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.ctaTextColor),
  ctaBackgroundColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.ctaBackgroundColor),
  badgeTextColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.badgeTextColor),
  badgeBackgroundColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.badgeBackgroundColor),
  overlayColor: HexColorSchema.default(DEFAULT_CAMPAIGN_APPEARANCE.overlayColor),
  overlayOpacity: z.number().int().min(0).max(80).default(DEFAULT_CAMPAIGN_APPEARANCE.overlayOpacity),
});
export type CampaignAppearance = z.infer<typeof CampaignAppearanceSchema>;

/** Resolve legacy campaigns to the same defaults without changing their stored revision. */
export function resolveCampaignAppearance(value: unknown): CampaignAppearance {
  const result = CampaignAppearanceSchema.safeParse(value);
  return result.success ? result.data : { ...DEFAULT_CAMPAIGN_APPEARANCE };
}

/** Whether an appearance block was explicitly persisted (as opposed to a legacy fallback). */
export function hasCampaignAppearanceConfig(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  return Boolean(raw.appearance && typeof raw.appearance === "object" && !Array.isArray(raw.appearance));
}

export const CampaignScheduleSchema = z.object({
  startImmediately: z.boolean().default(false),
  startAt: z.string().datetime().nullable().optional().default(null),
  endAt: z.string().datetime().nullable().optional().default(null),
  timezone: z.string().trim().min(1).max(80).default("UTC"),
});
export type CampaignSchedule = z.infer<typeof CampaignScheduleSchema>;

export const CampaignOfferSchema = z.object({
  discountType: z.enum(DISCOUNT_TYPES).nullable().optional().default(null),
  discountValue: z.number().positive("Discount value must be greater than 0").nullable().optional().default(null),
  currency: z.string().trim().length(3).default("SAR"),
  fundingSource: z.enum(FUNDING_SOURCES).nullable().optional().default(null),
  platformSharePercent: z.number().min(0).max(100).nullable().optional().default(null),
  hostSharePercent: z.number().min(0).max(100).nullable().optional().default(null),
  maxDiscountPerBooking: z.number().positive().nullable().optional().default(null),
  minBookingAmount: z.number().positive().nullable().optional().default(null),
  minStayNights: z.number().int().positive().nullable().optional().default(null),
  couponCode: z.string().trim().max(50).nullable().optional().default(null),
  // Advanced limits
  budget: z.number().positive().nullable().optional().default(null),
  maxTotalRedemptions: z.number().int().positive().nullable().optional().default(null),
  maxRedemptionsPerGuest: z.number().int().positive().nullable().optional().default(null),
  allowHostDiscountCombinations: z.boolean().default(false),
});
export type CampaignOffer = z.infer<typeof CampaignOfferSchema>;

export const DEFAULT_CAMPAIGN_OFFER: CampaignOffer = {
  discountType: null,
  discountValue: null,
  currency: "SAR",
  fundingSource: null,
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
};

export const CampaignSeoSchema = z.object({
  metaTitle: z.string().trim().max(160).default(""),
  metaDescription: z.string().trim().max(320).default(""),
  ogImageUrl: z.string().trim().max(1000).default(""),
  ogImageAssetId: z.string().trim().max(120).nullable().optional().default(null),
});
export type CampaignSeo = z.infer<typeof CampaignSeoSchema>;

export const DEFAULT_CAMPAIGN_SEO: CampaignSeo = {
  metaTitle: "",
  metaDescription: "",
  ogImageUrl: "",
  ogImageAssetId: null,
};

export const CampaignPayloadSchema = z.object({
  campaignName: z.string().trim().min(1, "Campaign name is required").max(120),
  campaignType: z.enum(CAMPAIGN_TYPES),
  publicHeading: z.string().trim().min(1, "Public heading is required").max(160),
  subtitle: z.string().trim().max(280).default(""),
  description: z.string().trim().max(4000).default(""),
  slug: z.string().trim().min(1, "Campaign slug is required").max(120),
  coverImageAssetId: z.string().trim().max(120).nullable().optional().default(null),
  coverImageUrl: z.string().trim().max(1000).default(""),
  coverImageAlt: z.string().trim().max(250).default(""),
  promotionalLabel: z.string().trim().max(80).default(""),
  seo: CampaignSeoSchema.optional().default(DEFAULT_CAMPAIGN_SEO),
  appearance: CampaignAppearanceSchema.default(DEFAULT_CAMPAIGN_APPEARANCE),
  cta: CampaignCtaSchema.default({ label: "", targetType: "NONE", targetReference: "" }),
  offer: CampaignOfferSchema.default(DEFAULT_CAMPAIGN_OFFER),
  schedule: CampaignScheduleSchema.default({ startImmediately: false, startAt: null, endAt: null, timezone: "UTC" }),
  propertySelection: PropertySelectionSchema.default(DEFAULT_PROPERTY_SELECTION),
  audience: AudienceTargetingSchema.default(DEFAULT_AUDIENCE_TARGETING),
});

// Keep fields with schema defaults optional in the public TypeScript shape so
// older integrations that construct a CampaignPayload remain source-compatible.
// `validateCampaignPayload` always resolves it before persistence or rendering.
export type CampaignPayload = Omit<z.infer<typeof CampaignPayloadSchema>, "appearance" | "seo"> & {
  appearance?: CampaignAppearance;
  seo?: CampaignSeo;
};

/**
 * Normalizes coupon codes: trim, uppercase, remove invalid characters.
 */
export function normalizeCouponCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const cleaned = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Generates an SEO & URL friendly slug from text.
 */
export function generateCampaignSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Normalizes any incoming campaign payload (including legacy CMS payloads and nested wrappers)
 * into a canonical shape matching CampaignPayloadSchema.
 */
export function normalizeCampaignRaw(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  let raw = input as Record<string, unknown>;
  // Unwrap nested payload if passed as { payload: ... }
  if (raw.payload && typeof raw.payload === "object" && !Array.isArray(raw.payload)) {
    raw = raw.payload as Record<string, unknown>;
  }

  // Normalize name, public heading, and slug
  const campaignName = String(raw.campaignName || raw.internalName || raw.title || "Untitled Campaign").trim();
  const publicHeading = String(raw.publicHeading || raw.headline || raw.publicTitle || campaignName).trim();
  const slug = String(raw.slug || generateCampaignSlug(campaignName)).trim();

  const rawOffer = (raw.offer && typeof raw.offer === "object" && !Array.isArray(raw.offer))
    ? (raw.offer as Record<string, unknown>)
    : (raw.funding && typeof raw.funding === "object" && !Array.isArray(raw.funding))
    ? (raw.funding as Record<string, unknown>)
    : {};
  const rawCampaignType = String(raw.campaignType || "").toUpperCase();
  const rawOfferMode = String(raw.offerMode || rawOffer.offerMode || "").toUpperCase();
  const rawCouponCode = rawOffer.couponCode ? String(rawOffer.couponCode).trim() : "";

  // Map legacy campaign types to canonical Marketing / Automatic / Coupon
  let campaignType: CampaignType = "MARKETING";
  if (rawCampaignType === "AUTOMATIC_DISCOUNT") {
    campaignType = "AUTOMATIC_DISCOUNT";
  } else if (rawCampaignType === "COUPON" || rawOfferMode === "COUPON") {
    campaignType = "COUPON";
  } else if (
    rawCampaignType === "PROMOTIONAL_OFFER" ||
    ["AUTOMATIC", "TARGETED"].includes(rawOfferMode)
  ) {
    campaignType = rawCouponCode ? "COUPON" : "AUTOMATIC_DISCOUNT";
  }

  // Cover image normalization
  const coverImageAssetId = (raw.coverImageAssetId as string) || (raw.imageAssetId as string) || null;
  const coverImageUrl = String(raw.coverImageUrl || raw.imageUrl || "").trim();
  const coverImageAlt = String(raw.coverImageAlt || raw.imageAlt || "").trim();
  const promotionalLabel = String(raw.promotionalLabel || "").trim();
  // Preserve a supplied value for schema validation. Legacy payloads without
  // this field receive defaults, but malformed editor input is rejected rather
  // than silently converted to a different color.
  const appearance = raw.appearance === undefined ? { ...DEFAULT_CAMPAIGN_APPEARANCE } : raw.appearance;
  const rawSeo = (raw.seo && typeof raw.seo === "object" && !Array.isArray(raw.seo))
    ? (raw.seo as Record<string, unknown>)
    : {};
  const seo: CampaignSeo = {
    metaTitle: String(rawSeo.metaTitle || "").trim(),
    metaDescription: String(rawSeo.metaDescription || "").trim(),
    ogImageUrl: String(rawSeo.ogImageUrl || "").trim(),
    ogImageAssetId: typeof rawSeo.ogImageAssetId === "string" && rawSeo.ogImageAssetId.trim()
      ? rawSeo.ogImageAssetId.trim()
      : null,
  };

  // CTA normalization
  const rawCta = (raw.cta && typeof raw.cta === "object" && !Array.isArray(raw.cta))
    ? (raw.cta as Record<string, unknown>)
    : {};
  const rawTarget = String(rawCta.targetType || rawCta.referenceType || "NONE").toUpperCase();
  const targetType = rawTarget === "PROPERTIES_RESULTS"
    ? "CAMPAIGN_PROPERTIES"
    : ["NONE", "CAMPAIGN_PROPERTIES", "DESTINATION", "PROPERTY", "INTERNAL_PAGE"].includes(rawTarget)
    ? rawTarget
    : "NONE";
  const targetReference = String(rawCta.targetReference || rawCta.referenceId || rawCta.referenceUrl || "").trim();
  const ctaLabel = String(rawCta.label || raw.ctaLabel || raw.ctaText || "").trim();

  // Property Selection normalization
  let propertySelection = raw.propertySelection as Record<string, unknown> | undefined;
  if (!propertySelection) {
    if (Array.isArray(raw.listingIds) && raw.listingIds.length > 0) {
      propertySelection = {
        selectionMethod: "MANUAL",
        filters: DEFAULT_PROPERTY_FILTER,
        manualPropertyIds: raw.listingIds,
      };
    } else {
      propertySelection = DEFAULT_PROPERTY_SELECTION;
    }
  } else if (!propertySelection.filters) {
    propertySelection = {
      ...propertySelection,
      filters: DEFAULT_PROPERTY_FILTER,
    };
  }

  // Audience normalization
  const audience = raw.audience || DEFAULT_AUDIENCE_TARGETING;

  // Schedule normalization
  const rawSchedule = (raw.schedule && typeof raw.schedule === "object" && !Array.isArray(raw.schedule))
    ? (raw.schedule as Record<string, unknown>)
    : {};
  const schedule = {
    startImmediately: Boolean(rawSchedule.startImmediately ?? raw.startImmediately),
    startAt: (rawSchedule.startAt as string) || (raw.startDate as string) || (raw.startAt as string) || null,
    endAt: (rawSchedule.endAt as string) || (raw.endDate as string) || (raw.endAt as string) || null,
    timezone: (rawSchedule.timezone as string) || (raw.timezone as string) || "UTC",
  };

  // Offer normalization
  const rawDiscountType = String(rawOffer.discountType || rawOffer.plannedDiscountType || "").toUpperCase();
  const rawFundingSource = String(rawOffer.fundingSource || rawOffer.fundingType || "").toUpperCase();

  const offer = {
    discountType: rawDiscountType === "FIXED" ? "FIXED_AMOUNT" : rawDiscountType || null,
    discountValue: typeof rawOffer.discountValue === "number"
      ? rawOffer.discountValue
      : typeof rawOffer.proposedDiscountValue === "number"
      ? rawOffer.proposedDiscountValue
      : null,
    currency: String(rawOffer.currency || "SAR").trim(),
    fundingSource: rawFundingSource === "PLATFORM" || rawFundingSource === "PLATFORM_FUNDED"
      ? "HOMYZ"
      : rawFundingSource === "NO_DISCOUNT"
      ? null
      : rawFundingSource || null,
    platformSharePercent: typeof rawOffer.platformSharePercent === "number" ? rawOffer.platformSharePercent : null,
    hostSharePercent: typeof rawOffer.hostSharePercent === "number" ? rawOffer.hostSharePercent : null,
    maxDiscountPerBooking: typeof rawOffer.maxDiscountPerBooking === "number" ? rawOffer.maxDiscountPerBooking : null,
    minBookingAmount: typeof rawOffer.minBookingAmount === "number" ? rawOffer.minBookingAmount : null,
    minStayNights: typeof rawOffer.minStayNights === "number" ? rawOffer.minStayNights : null,
    couponCode: rawOffer.couponCode ? String(rawOffer.couponCode).trim() : null,
    budget: typeof rawOffer.budget === "number" ? rawOffer.budget : null,
    maxTotalRedemptions: typeof rawOffer.maxTotalRedemptions === "number" ? rawOffer.maxTotalRedemptions : null,
    maxRedemptionsPerGuest: typeof rawOffer.maxRedemptionsPerGuest === "number" ? rawOffer.maxRedemptionsPerGuest : null,
    allowHostDiscountCombinations: Boolean(rawOffer.allowHostDiscountCombinations),
  };

  return {
    campaignName,
    campaignType,
    publicHeading,
    subtitle: String(raw.subtitle || raw.subheadline || "").trim(),
    description: String(raw.description || "").trim(),
    slug,
    coverImageAssetId,
    coverImageUrl,
    coverImageAlt,
    promotionalLabel,
    seo,
    appearance,
    cta: {
      label: ctaLabel,
      targetType,
      targetReference,
    },
    offer,
    schedule,
    propertySelection,
    audience,
  };
}

/**
 * Validates the full campaign payload according to business rules.
 */
export function validateCampaignPayload(
  input: unknown,
  options: { isDraft?: boolean } = {}
): CampaignPayload {
  const normalized = normalizeCampaignRaw(input);
  const campaign = CampaignPayloadSchema.parse(normalized) as CampaignPayload & { appearance: CampaignAppearance };

  // Timezone validation
  const { timezone, startAt, endAt } = campaign.schedule;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
  } catch {
    throw new z.ZodError([
      { code: "custom", path: ["schedule", "timezone"], message: `Invalid IANA timezone "${timezone}".` },
    ]);
  }

  // Schedule dates validation
  if (startAt && endAt) {
    const startTime = new Date(startAt).getTime();
    const endTime = new Date(endAt).getTime();
    if (Number.isNaN(startTime) || Number.isNaN(endTime)) {
      throw new z.ZodError([
        { code: "custom", path: ["schedule", "endAt"], message: "Invalid date format provided for schedule." },
      ]);
    }
    if (endTime <= startTime) {
      throw new z.ZodError([
        { code: "custom", path: ["schedule", "endAt"], message: "End date must be after the start date." },
      ]);
    }
  }

  // Clean offer fields based on campaign type
  if (campaign.campaignType === "MARKETING") {
    // Clear financial fields for marketing campaigns
    campaign.offer = { ...DEFAULT_CAMPAIGN_OFFER };
  } else {
    // AUTOMATIC_DISCOUNT or COUPON
    const { discountType, discountValue, fundingSource, platformSharePercent, hostSharePercent, couponCode } =
      campaign.offer;

    if (!options.isDraft) {
      // Strict validation required before publishing
      if (!discountType) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "discountType"], message: "Discount type (Percentage or Fixed Amount) is required." },
        ]);
      }
      if (discountValue === null || discountValue === undefined || discountValue <= 0) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "discountValue"], message: "Discount value must be greater than 0." },
        ]);
      }
      if (discountType === "PERCENTAGE" && discountValue > 100) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "discountValue"], message: "Percentage discount cannot exceed 100%." },
        ]);
      }

      if (!fundingSource) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "fundingSource"], message: "Funding source is required." },
        ]);
      }

      if (fundingSource === "SHARED") {
        const platform = platformSharePercent ?? 0;
        const host = hostSharePercent ?? 0;
        if (platform + host !== 100) {
          throw new z.ZodError([
            {
              code: "custom",
              path: ["offer", "platformSharePercent"],
              message: `Shared funding requires Homyz (${platform}%) and Host (${host}%) contributions to equal 100%.`,
            },
          ]);
        }
      }

      if (campaign.campaignType === "COUPON") {
        const normalizedCode = normalizeCouponCode(couponCode);
        if (!normalizedCode || normalizedCode.length < 2) {
          throw new z.ZodError([
            {
              code: "custom",
              path: ["offer", "couponCode"],
              message: "Coupon campaign requires a valid coupon code (min 2 characters).",
            },
          ]);
        }
        campaign.offer.couponCode = normalizedCode;
      } else {
        campaign.offer.couponCode = null;
      }
    } else {
      // Draft validation: permit partial configuration, but validate entered numbers
      if (typeof discountValue === "number" && discountValue <= 0) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "discountValue"], message: "Discount value must be greater than 0." },
        ]);
      }
      if (discountType === "PERCENTAGE" && typeof discountValue === "number" && discountValue > 100) {
        throw new z.ZodError([
          { code: "custom", path: ["offer", "discountValue"], message: "Percentage discount cannot exceed 100%." },
        ]);
      }
      if (campaign.campaignType === "COUPON" && couponCode) {
        campaign.offer.couponCode = normalizeCouponCode(couponCode);
      }
    }
  }

  // A campaign-property CTA resolves the campaign at render time. Editorial
  // banners have no CTA at all. Neither may retain a stale reference from a
  // previously selected destination, property, or internal page.
  if (campaign.cta.targetType === "NONE") {
    campaign.cta.label = "";
    campaign.cta.targetReference = "";
  } else if (campaign.cta.targetType === "CAMPAIGN_PROPERTIES") {
    campaign.cta.targetReference = "";
  }

  // CTA target validation
  if (campaign.cta.targetType !== "NONE" && campaign.cta.label.trim()) {
    if (["DESTINATION", "PROPERTY", "INTERNAL_PAGE"].includes(campaign.cta.targetType)) {
      if (!options.isDraft && !campaign.cta.targetReference?.trim()) {
        throw new z.ZodError([
          {
            code: "custom",
            path: ["cta", "targetReference"],
            message: `Target reference is required when CTA target is ${campaign.cta.targetType}.`,
          },
        ]);
      }
      if (
        campaign.cta.targetType === "INTERNAL_PAGE" &&
        campaign.cta.targetReference &&
        (!campaign.cta.targetReference.startsWith("/") || campaign.cta.targetReference.startsWith("//"))
      ) {
        throw new z.ZodError([
          {
            code: "custom",
            path: ["cta", "targetReference"],
            message: "Internal CTA routes must start with a single '/'.",
          },
        ]);
      }
    }
  }

  return campaign;
}

/**
 * Calculates effective lifecycle status based on publication state, pause state, and schedule.
 */
export function getCampaignEffectiveStatus(input: {
  publicationState: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED" | "SCHEDULED";
  paused?: boolean;
  schedule?: CampaignSchedule | null;
  now?: Date;
}): CampaignEffectiveStatus {
  if (input.publicationState === "DRAFT") return "DRAFT";
  if (input.publicationState === "UNPUBLISHED" || input.publicationState === "ARCHIVED") {
    return "UNPUBLISHED";
  }

  const now = input.now ?? new Date();

  // If published but paused
  if (input.paused) return "PAUSED";

  const end = input.schedule?.endAt ? new Date(input.schedule.endAt) : null;
  if (end && !Number.isNaN(end.getTime()) && now.getTime() >= end.getTime()) {
    return "EXPIRED";
  }

  const start = input.schedule?.startAt ? new Date(input.schedule.startAt) : null;
  if (
    !input.schedule?.startImmediately &&
    start &&
    !Number.isNaN(start.getTime()) &&
    now.getTime() < start.getTime()
  ) {
    return "SCHEDULED";
  }

  return "ACTIVE";
}

/**
 * Computes financial readiness according to campaign type and Phase 01 rules.
 */
export function getCampaignFinancialReadiness(
  campaignType: CampaignType
): CampaignFinancialReadiness {
  if (campaignType === "MARKETING") return "NOT_APPLICABLE";
  return "INTEGRATION_PENDING";
}

/**
 * Formats a discount summary string for display.
 */
export function formatDiscountSummary(offer?: CampaignOffer | null, campaignType?: CampaignType): string {
  if (!offer || campaignType === "MARKETING" || !offer.discountType || !offer.discountValue) {
    return "No financial discount";
  }
  if (offer.discountType === "PERCENTAGE") {
    return `${offer.discountValue}% off`;
  }
  return `${offer.currency || "SAR"} ${offer.discountValue.toLocaleString()} off`;
}

/**
 * Formats an audience summary string for table and card displays.
 */
export function formatAudienceSummary(audience?: AudienceTargeting | null): string {
  if (!audience) return "All Guests";
  const typeLabel =
    audience.audienceType === "NEW_GUESTS"
      ? "New Guests Only"
      : audience.audienceType === "RETURNING_GUESTS"
        ? "Returning Guests Only"
        : "All Guests";

  if (audience.visitorCountries && audience.visitorCountries.length > 0) {
    return `${typeLabel} (${audience.visitorCountries.join(", ")})`;
  }
  return typeLabel;
}

/**
 * Formats property selection method and filter summary for table and card displays.
 */
export function formatSelectionSummary(
  selection?: {
    selectionMethod?: SelectionMethod;
    filters?: Partial<PropertyFilter> | null;
    manualPropertyIds?: string[];
  } | null
): string {
  if (!selection) return "Automatic";
  if (selection.selectionMethod === "MANUAL") {
    const count = selection.manualPropertyIds?.length || 0;
    return `Manual (${count} ${count === 1 ? "property" : "properties"})`;
  }
  if (selection.selectionMethod === "HYBRID") {
    const count = selection.manualPropertyIds?.length || 0;
    return `Hybrid (${count} pinned + auto)`;
  }
  const parts: string[] = [];
  if (selection.filters?.country) parts.push(selection.filters.country);
  if (selection.filters?.city) parts.push(selection.filters.city);
  if (selection.filters?.category) parts.push(selection.filters.category);
  return parts.length > 0 ? `Auto (${parts.join(", ")})` : "Automatic (All properties)";
}
