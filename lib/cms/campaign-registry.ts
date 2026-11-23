import { z } from "zod";

/**
 * Part 01 campaign definitions. They intentionally describe editorial and
 * future-offer eligibility only; no value here is used by checkout, pricing,
 * discounts, settlements, or payouts.
 */
export const CAMPAIGN_TYPES = [
  "SEASONAL",
  "DESTINATION",
  "FEATURED_PROPERTY",
  "PROMOTIONAL_OFFER",
  "GENERAL_MARKETING",
] as const;

export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export const CAMPAIGN_TYPE_REGISTRY: Record<CampaignType, {
  label: string;
  description: string;
  supportsFunding: boolean;
  requiredReference: "destination" | "listingCollection" | null;
}> = {
  SEASONAL: {
    label: "Seasonal campaign",
    description: "Promote a time-bound travel season or holiday.",
    supportsFunding: false,
    requiredReference: null,
  },
  DESTINATION: {
    label: "Destination campaign",
    description: "Promote one verified destination.",
    supportsFunding: false,
    requiredReference: "destination",
  },
  FEATURED_PROPERTY: {
    label: "Featured property campaign",
    description: "Promote an eligible listing collection.",
    supportsFunding: false,
    requiredReference: "listingCollection",
  },
  PROMOTIONAL_OFFER: {
    label: "Promotional offer campaign",
    description: "Store a future pricing offer configuration. Pricing activation is pending Part 02.",
    supportsFunding: true,
    requiredReference: null,
  },
  GENERAL_MARKETING: {
    label: "General marketing campaign",
    description: "Promote marketplace discovery without financial offers.",
    supportsFunding: false,
    requiredReference: null,
  },
};

export const CampaignCtaSchema = z.object({
  label: z.string().trim().max(50).default(""),
  referenceType: z.enum(["NONE", "DESTINATION", "LISTING", "COLLECTION"]).default("NONE"),
  referenceId: z.string().trim().max(120).default(""),
});

export const CampaignScheduleSchema = z.object({
  startAt: z.string().datetime().nullable().optional().default(null),
  endAt: z.string().datetime().nullable().optional().default(null),
  timezone: z.string().trim().min(1).max(80).default("UTC"),
  startImmediately: z.boolean().default(false),
});

export const CampaignFundingSchema = z.object({
  fundingType: z.enum(["PLATFORM", "HOST", "SHARED", "NO_DISCOUNT"]).default("NO_DISCOUNT"),
  plannedDiscountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]).nullable().optional().default(null),
  proposedDiscountValue: z.number().nonnegative().nullable().optional().default(null),
  maximumProposedDiscount: z.number().nonnegative().nullable().optional().default(null),
  plannedBudget: z.number().nonnegative().nullable().optional().default(null),
  currency: z.string().trim().length(3).default("SAR"),
  platformSharePercent: z.number().min(0).max(100).nullable().optional().default(null),
  hostSharePercent: z.number().min(0).max(100).nullable().optional().default(null),
  internalFundingNotes: z.string().max(2000).default(""),
  integrationPending: z.boolean().default(true),
});

export const CampaignPayloadSchema = z.object({
  campaignType: z.enum(CAMPAIGN_TYPES),
  internalName: z.string().trim().min(1, "Internal campaign name is required").max(120),
  publicTitle: z.string().trim().min(1, "Public title is required").max(160),
  subtitle: z.string().max(280).default(""),
  description: z.string().max(4000).default(""),
  internalNotes: z.string().max(4000).default(""),
  imageAssetId: z.string().trim().max(120).nullable().optional().default(null),
  imageUrl: z.string().trim().max(1000).default(""),
  imageAlt: z.string().trim().max(250).default(""),
  headline: z.string().trim().max(200).default(""),
  promotionalLabel: z.string().trim().max(80).default(""),
  supportingText: z.string().max(500).default(""),
  cta: CampaignCtaSchema.default({ label: "", referenceType: "NONE", referenceId: "" }),
  destinationId: z.string().trim().max(120).nullable().optional().default(null),
  listingIds: z.array(z.string().trim().min(1)).max(50).default([]),
  collectionId: z.string().trim().max(120).nullable().optional().default(null),
  schedule: CampaignScheduleSchema.default({ startAt: null, endAt: null, timezone: "UTC", startImmediately: false }),
  funding: CampaignFundingSchema.default({ fundingType: "NO_DISCOUNT", currency: "SAR", integrationPending: true }),
});

export type CampaignPayload = z.infer<typeof CampaignPayloadSchema>;

export function getCampaignEffectiveStatus(input: {
  publicationState: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED" | "SCHEDULED";
  paused?: boolean;
  schedule?: CampaignPayload["schedule"];
  now?: Date;
}): "DRAFT" | "UNPUBLISHED" | "ARCHIVED" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "EXPIRED" {
  if (input.publicationState === "DRAFT") return "DRAFT";
  if (input.publicationState === "UNPUBLISHED") return "UNPUBLISHED";
  if (input.publicationState === "ARCHIVED") return "ARCHIVED";
  const now = input.now ?? new Date();
  const start = input.schedule?.startAt ? new Date(input.schedule.startAt) : null;
  const end = input.schedule?.endAt ? new Date(input.schedule.endAt) : null;
  if (end && end.getTime() <= now.getTime()) return "EXPIRED";
  if (input.paused) return "PAUSED";
  if (start && start.getTime() > now.getTime()) return "SCHEDULED";
  return "ACTIVE";
}

export function validateCampaignPayload(payload: unknown): CampaignPayload {
  const campaign = CampaignPayloadSchema.parse(payload);
  const { startAt, endAt, timezone } = campaign.schedule;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
  } catch {
    throw new z.ZodError([{ code: "custom", path: ["schedule", "timezone"], message: "Timezone must be a valid IANA timezone." }]);
  }
  if (startAt && endAt && new Date(startAt).getTime() >= new Date(endAt).getTime()) {
    throw new z.ZodError([{ code: "custom", path: ["schedule", "endAt"], message: "End date must be after the start date." }]);
  }
  const definition = CAMPAIGN_TYPE_REGISTRY[campaign.campaignType];
  if (definition.requiredReference === "destination" && !campaign.destinationId) {
    throw new z.ZodError([{ code: "custom", path: ["destinationId"], message: "A destination campaign requires a destination." }]);
  }
  if (definition.requiredReference === "listingCollection" && !campaign.collectionId && campaign.listingIds.length === 0) {
    throw new z.ZodError([{ code: "custom", path: ["listingIds"], message: "Select a collection or at least one eligible listing." }]);
  }
  if (campaign.campaignType !== "PROMOTIONAL_OFFER" && campaign.funding.fundingType !== "NO_DISCOUNT") {
    throw new z.ZodError([{ code: "custom", path: ["funding", "fundingType"], message: "Funding is available only for promotional offer campaigns." }]);
  }
  if (campaign.campaignType === "PROMOTIONAL_OFFER" && campaign.funding.fundingType !== "NO_DISCOUNT") {
    if (!campaign.funding.plannedDiscountType || campaign.funding.proposedDiscountValue === null) {
      throw new z.ZodError([{ code: "custom", path: ["funding"], message: "A future offer needs a planned discount type and value." }]);
    }
    if (campaign.funding.fundingType === "SHARED" &&
      (campaign.funding.platformSharePercent ?? 0) + (campaign.funding.hostSharePercent ?? 0) !== 100) {
      throw new z.ZodError([{ code: "custom", path: ["funding"], message: "Shared funding allocations must total 100%." }]);
    }
  }
  return campaign;
}
