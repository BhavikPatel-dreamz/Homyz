import { z } from "zod";

export const MARKETING_SECTION_TEMPLATES = [
  "MARKETING_BANNER",
  "MARKETING_IMAGE_TEXT",
  "MARKETING_FEATURES_BENEFITS",
  "MARKETING_APP_DOWNLOAD",
  "MARKETING_LOYALTY_REFERRAL",
  "MARKETING_TESTIMONIALS",
] as const;

export type MarketingSectionTemplateId = (typeof MARKETING_SECTION_TEMPLATES)[number];

export function isMarketingSectionTemplate(
  templateId: string,
): templateId is MarketingSectionTemplateId {
  return (MARKETING_SECTION_TEMPLATES as readonly string[]).includes(templateId);
}

export const MARKETING_SECTION_META: Record<
  MarketingSectionTemplateId,
  {
    id: MarketingSectionTemplateId;
    name: string;
    description: string;
    icon: string;
    badgeColor: string;
  }
> = {
  MARKETING_BANNER: {
    id: "MARKETING_BANNER",
    name: "Marketing Banner",
    description: "Editorial announcements, travel experiences, and platform promotions.",
    icon: "🖼️",
    badgeColor: "bg-sky-100 text-sky-800",
  },
  MARKETING_IMAGE_TEXT: {
    id: "MARKETING_IMAGE_TEXT",
    name: "Image + Text Section",
    description: "Split visual showcase paired with headline, copy, and optional CTA.",
    icon: "📰",
    badgeColor: "bg-teal-100 text-teal-800",
  },
  MARKETING_FEATURES_BENEFITS: {
    id: "MARKETING_FEATURES_BENEFITS",
    name: "Features & Benefits",
    description: "Highlight up to 6 key trust, service, or platform benefits in a grid.",
    icon: "✨",
    badgeColor: "bg-violet-100 text-violet-800",
  },
  MARKETING_APP_DOWNLOAD: {
    id: "MARKETING_APP_DOWNLOAD",
    name: "App Download Section",
    description: "Promote mobile apps with verified store links and optional QR code.",
    icon: "📱",
    badgeColor: "bg-indigo-100 text-indigo-800",
  },
  MARKETING_LOYALTY_REFERRAL: {
    id: "MARKETING_LOYALTY_REFERRAL",
    name: "Loyalty & Referral Promotion",
    description: "Direct guests to StayElite rewards or referral credit destinations.",
    icon: "🎁",
    badgeColor: "bg-amber-100 text-amber-800",
  },
  MARKETING_TESTIMONIALS: {
    id: "MARKETING_TESTIMONIALS",
    name: "Testimonials Section",
    description: "Showcase selected approved guest reviews from real completed stays.",
    icon: "💬",
    badgeColor: "bg-emerald-100 text-emerald-800",
  },
};

export const MARKETING_INTERNAL_PAGE_OPTIONS = [
  { path: "/", label: "Homepage", description: "/" },
  { path: "/listings", label: "Explore Stays / All Properties", description: "/listings" },
  { path: "/become-a-host", label: "Become a Host", description: "/become-a-host" },
  { path: "/profile/tab/loyalty", label: "StayElite Rewards", description: "/profile/tab/loyalty" },
  { path: "/loyalty/activity", label: "StayElite Activity", description: "/loyalty/activity" },
  { path: "/profile/tab/invite", label: "Referral Credits", description: "/profile/tab/invite" },
  { path: "/giftcards", label: "Gift Cards", description: "/giftcards" },
  { path: "/help", label: "Help & Support", description: "/help" },
  { path: "/wishlists", label: "Saved Wishlists", description: "/wishlists" },
] as const;

export const LOYALTY_INTERNAL_PAGE_OPTIONS = MARKETING_INTERNAL_PAGE_OPTIONS.filter((opt) =>
  opt.path === "/profile/tab/loyalty" ||
  opt.path === "/loyalty/activity" ||
  opt.path === "/profile/tab/invite" ||
  opt.path === "/giftcards" ||
  opt.path === "/become-a-host",
);

export const FEATURE_ICON_OPTIONS = [
  { id: "shield", label: "Shield / Security" },
  { id: "check-badge", label: "Verified Badge" },
  { id: "headphones", label: "Support Headset" },
  { id: "calendar", label: "Flexible Dates" },
  { id: "sparkles", label: "Highlights" },
  { id: "home", label: "Curated Homes" },
  { id: "globe", label: "Global Coverage" },
  { id: "award", label: "Quality Award" },
] as const;

export type FeatureIconId = (typeof FEATURE_ICON_OPTIONS)[number]["id"];

export const MarketingHexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Enter a valid 6-digit HEX color (e.g. #18181B).")
  .transform((value) => value.toUpperCase());

export const DEFAULT_MARKETING_DARK_APPEARANCE = {
  headingColor: "#FFFFFF",
  subtitleColor: "#E4E4E7",
  descriptionColor: "#F4F4F5",
  backgroundColor: "#18181B",
  ctaTextColor: "#18181B",
  ctaBackgroundColor: "#FFFFFF",
  badgeTextColor: "#18181B",
  badgeBackgroundColor: "#FBBF24",
  overlayColor: "#000000",
  overlayOpacity: 45,
} as const;

export const DEFAULT_MARKETING_LIGHT_APPEARANCE = {
  headingColor: "#18181B",
  subtitleColor: "#52525B",
  descriptionColor: "#3F3F46",
  backgroundColor: "#FFFFFF",
  ctaTextColor: "#FFFFFF",
  ctaBackgroundColor: "#18181B",
  badgeTextColor: "#92400E",
  badgeBackgroundColor: "#FEF3C7",
  overlayColor: "#000000",
  overlayOpacity: 0,
} as const;

export function getDefaultMarketingAppearance(templateId: MarketingSectionTemplateId) {
  return templateId === "MARKETING_BANNER"
    ? { ...DEFAULT_MARKETING_DARK_APPEARANCE }
    : { ...DEFAULT_MARKETING_LIGHT_APPEARANCE };
}

export const MarketingImageSchema = z.object({
  assetId: z.string().trim().nullable().optional().default(null),
  url: z.string().trim().max(1000).default(""),
  altText: z.string().trim().max(200).default(""),
});
export type MarketingImage = z.infer<typeof MarketingImageSchema>;

export const MARKETING_CTA_TARGET_TYPES = [
  "INTERNAL_PAGE",
  "PROPERTY",
  "DESTINATION",
  "EXTERNAL_URL",
] as const;
export type MarketingCtaTargetType = (typeof MARKETING_CTA_TARGET_TYPES)[number];

export const MarketingCtaSchema = z.object({
  enabled: z.boolean().default(false),
  label: z.string().trim().max(50).default(""),
  targetType: z.enum(MARKETING_CTA_TARGET_TYPES).default("INTERNAL_PAGE"),
  targetReference: z.string().trim().max(500).default(""),
  targetLabel: z.string().trim().max(200).optional().default(""),
});
export type MarketingCta = z.infer<typeof MarketingCtaSchema>;

export const MarketingScheduleSchema = z.object({
  startAt: z.string().trim().nullable().optional().default(null),
  endAt: z.string().trim().nullable().optional().default(null),
  timezone: z.string().trim().min(1).max(100).default("UTC"),
});
export type MarketingSchedule = z.infer<typeof MarketingScheduleSchema>;

export const MarketingAppearanceSchema = z.object({
  headingColor: MarketingHexColorSchema.default("#18181B"),
  subtitleColor: MarketingHexColorSchema.default("#52525B"),
  descriptionColor: MarketingHexColorSchema.default("#3F3F46"),
  backgroundColor: MarketingHexColorSchema.default("#FFFFFF"),
  ctaTextColor: MarketingHexColorSchema.default("#FFFFFF"),
  ctaBackgroundColor: MarketingHexColorSchema.default("#18181B"),
  badgeTextColor: MarketingHexColorSchema.default("#92400E"),
  badgeBackgroundColor: MarketingHexColorSchema.default("#FEF3C7"),
  overlayColor: MarketingHexColorSchema.default("#000000"),
  overlayOpacity: z.number().int().min(0).max(80).default(0),
});
export type MarketingAppearance = z.infer<typeof MarketingAppearanceSchema>;

export const MarketingLayoutSchema = z.object({
  bannerWidth: z.enum(["CONTAINER"]).default("CONTAINER"),
  bannerHeight: z.enum(["COMPACT", "STANDARD"]).default("STANDARD"),
  textAlignment: z.enum(["LEFT", "CENTER"]).default("LEFT"),
  imagePosition: z.enum(["LEFT", "RIGHT"]).default("LEFT"),
  contentAlignment: z.enum(["LEFT", "CENTER"]).default("LEFT"),
  gridColumns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(4),
  loyaltyStyle: z.enum(["COMPACT_BANNER", "IMAGE_AND_TEXT"]).default("IMAGE_AND_TEXT"),
  testimonialsLayout: z.enum(["GRID_CARDS", "CAROUSEL"]).default("GRID_CARDS"),
});
export type MarketingLayout = z.infer<typeof MarketingLayoutSchema>;

export const MarketingFeatureItemSchema = z.object({
  id: z.string().trim().min(1),
  icon: z.enum(["shield", "check-badge", "headphones", "calendar", "sparkles", "home", "globe", "award"]).default("shield"),
  imageUrl: z.string().trim().max(1000).optional().default(""),
  imageAlt: z.string().trim().max(200).optional().default(""),
  title: z.string().trim().max(80).default(""),
  description: z.string().trim().max(240).default(""),
  linkLabel: z.string().trim().max(40).optional().default(""),
  linkUrl: z.string().trim().max(300).optional().default(""),
});
export type MarketingFeatureItem = z.infer<typeof MarketingFeatureItemSchema>;

export const MarketingReviewItemSchema = z.object({
  id: z.string().trim().min(1),
  rating: z.number().min(1).max(5),
  comment: z.string().trim().max(1200).default(""),
  authorName: z.string().trim().max(120).default("Verified Guest"),
  listingTitle: z.string().trim().max(200).optional().default(""),
  createdAt: z.string().trim().nullable().optional().default(null),
});
export type MarketingReviewItem = z.infer<typeof MarketingReviewItemSchema>;

export const MarketingConfigSchema = z.object({
  internalName: z.string().trim().max(120).default(""),
  promotionalLabel: z.string().trim().max(40).default(""),
  image: MarketingImageSchema.default({ assetId: null, url: "", altText: "" }),
  qrImage: MarketingImageSchema.default({ assetId: null, url: "", altText: "" }),
  appleAppStoreUrl: z.string().trim().max(500).default(""),
  googlePlayStoreUrl: z.string().trim().max(500).default(""),
  features: z.array(MarketingFeatureItemSchema).max(6).default([]),
  selectedReviews: z.array(MarketingReviewItemSchema).max(12).default([]),
  maxReviews: z.number().int().min(1).max(12).default(3),
  reviewOrder: z.enum(["CUSTOM", "HIGHEST_RATING", "MOST_RECENT"]).default("CUSTOM"),
  cta: MarketingCtaSchema.default({
    enabled: false,
    label: "",
    targetType: "INTERNAL_PAGE",
    targetReference: "/listings",
    targetLabel: "",
  }),
  appearance: MarketingAppearanceSchema.optional(),
  layout: MarketingLayoutSchema.default({
    bannerWidth: "CONTAINER",
    bannerHeight: "STANDARD",
    textAlignment: "LEFT",
    imagePosition: "LEFT",
    contentAlignment: "LEFT",
    gridColumns: 4,
    loyaltyStyle: "IMAGE_AND_TEXT",
    testimonialsLayout: "GRID_CARDS",
  }),
  schedule: MarketingScheduleSchema.default({
    startAt: null,
    endAt: null,
    timezone: "UTC",
  }),
});
export type MarketingConfig = z.infer<typeof MarketingConfigSchema>;

export function createDefaultMarketingConfig(templateId: MarketingSectionTemplateId): MarketingConfig {
  return {
    internalName: "",
    promotionalLabel: "",
    image: { assetId: null, url: "", altText: "" },
    qrImage: { assetId: null, url: "", altText: "" },
    appleAppStoreUrl: "",
    googlePlayStoreUrl: "",
    features: [],
    selectedReviews: [],
    maxReviews: 3,
    reviewOrder: "CUSTOM",
    cta: {
      enabled: false,
      label: "",
      targetType: "INTERNAL_PAGE",
      targetReference: templateId === "MARKETING_LOYALTY_REFERRAL" ? "/profile/tab/loyalty" : "/listings",
      targetLabel: "",
    },
    appearance: getDefaultMarketingAppearance(templateId),
    layout: {
      bannerWidth: "CONTAINER",
      bannerHeight: "STANDARD",
      textAlignment: "LEFT",
      imagePosition: "LEFT",
      contentAlignment: "LEFT",
      gridColumns: 4,
      loyaltyStyle: "IMAGE_AND_TEXT",
      testimonialsLayout: "GRID_CARDS",
    },
    schedule: {
      startAt: null,
      endAt: null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    },
  };
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isValidHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isSafeMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  return isValidHttpUrl(trimmed);
}

const NON_STATIC_CMS_PREFIXES = new Set([
  "admin",
  "host",
  "api",
  "book",
  "listings",
  "guidebooks",
  "profile",
  "account-settings",
  "bookings",
  "messages",
  "travel-profile",
  "loyalty",
  "giftcards",
  "help",
  "wishlists",
  "stay",
  "ref",
  "travelers",
  "users",
  "not-available",
  "co-host-invitations",
  "visual-audit",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify",
  "accept-invitation",
  "dashboard",
  "featured-destinations",
  "destinations",
]);

export function extractCmsStaticPageSlug(path: string): string | null {
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (MARKETING_INTERNAL_PAGE_OPTIONS.some((opt) => opt.path === trimmed)) return null;
  const match = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/i.exec(trimmed);
  if (!match) return null;
  const slug = match[1].toLowerCase();
  if (NON_STATIC_CMS_PREFIXES.has(slug)) return null;
  return slug;
}

export function isAllowedInternalRoute(
  path: string,
  publishedStaticSlugs?: Iterable<string>,
): boolean {
  const trimmed = path.trim();
  if (!trimmed) return false;
  if (MARKETING_INTERNAL_PAGE_OPTIONS.some((opt) => opt.path === trimmed)) {
    return true;
  }
  const slug = extractCmsStaticPageSlug(trimmed);
  if (!slug) return false;
  if (!publishedStaticSlugs) {
    // Allow valid static-page slug shape during synchronous schema checks;
    // server publish validation and guest rendering verify DB publication.
    return true;
  }
  for (const published of publishedStaticSlugs) {
    if (published.trim().toLowerCase() === slug) return true;
  }
  return false;
}

export function isSafeLinkUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  return isValidHttpUrl(trimmed);
}

export function getMarketingSectionValidationErrors(
  section: {
    templateId: string;
    title?: string;
    description?: string;
    marketingConfig?: MarketingConfig;
  },
  options: { strict?: boolean; publishedStaticSlugs?: Iterable<string> } = {},
): string[] {
  if (!isMarketingSectionTemplate(section.templateId)) return [];
  const strict = options.strict ?? false;
  const config = section.marketingConfig ?? createDefaultMarketingConfig(section.templateId);
  const errors: string[] = [];

  if (!config.internalName.trim()) {
    errors.push("Internal section name is required.");
  }
  if (!section.title?.trim()) {
    errors.push("Public heading is required.");
  }

  // Schedule validation
  const { startAt, endAt, timezone } = config.schedule || { timezone: "UTC" };
  if (timezone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
    } catch {
      errors.push(`Invalid timezone "${timezone}".`);
    }
  }
  if (startAt && endAt) {
    const startMs = new Date(startAt).getTime();
    const endMs = new Date(endAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      errors.push("Schedule dates must be valid date-time values.");
    } else if (endMs <= startMs) {
      errors.push("Expiration date must be after start date.");
    }
  }

  // Color validation
  const appearance = config.appearance ?? getDefaultMarketingAppearance(section.templateId);
  const parsedAppearance = MarketingAppearanceSchema.safeParse(appearance);
  if (!parsedAppearance.success) {
    errors.push("All appearance colors must be valid 6-digit HEX values.");
  }

  // Safe media URLs
  if (!isSafeMediaUrl(config.image.url)) {
    errors.push("Image URL must use http(s) or a valid relative media path.");
  }
  if (!isSafeMediaUrl(config.qrImage.url)) {
    errors.push("QR image URL must use http(s) or a valid relative media path.");
  }

  // CTA validation when enabled
  if (config.cta.enabled) {
    if (!config.cta.label.trim()) {
      errors.push("CTA button text is required when the CTA button is enabled.");
    }
    const targetRef = config.cta.targetReference.trim();
    if (config.cta.targetType === "INTERNAL_PAGE" && !isAllowedInternalRoute(targetRef, options.publishedStaticSlugs)) {
      errors.push("Select a supported internal Homyz page for the CTA.");
    } else if (config.cta.targetType === "PROPERTY" && !targetRef) {
      errors.push("Select a published listing for the CTA.");
    } else if (config.cta.targetType === "DESTINATION" && !targetRef) {
      errors.push("Select a featured destination for the CTA.");
    } else if (config.cta.targetType === "EXTERNAL_URL" && !isValidHttpsUrl(targetRef)) {
      errors.push("Enter a valid https:// URL for the external CTA destination.");
    }
  }

  // App store URLs
  if (config.appleAppStoreUrl.trim() && !isValidHttpUrl(config.appleAppStoreUrl)) {
    errors.push("Apple App Store URL must be a valid http(s) URL.");
  }
  if (config.googlePlayStoreUrl.trim() && !isValidHttpUrl(config.googlePlayStoreUrl)) {
    errors.push("Google Play Store URL must be a valid http(s) URL.");
  }

  // Feature items
  if (config.features.length > 6) {
    errors.push("Features & Benefits supports at most 6 items.");
  }
  for (const [idx, feat] of config.features.entries()) {
    if (!feat.title.trim()) {
      errors.push(`Feature item #${idx + 1} requires a title.`);
    }
    if (feat.linkUrl && !isSafeLinkUrl(feat.linkUrl)) {
      errors.push(`Feature item #${idx + 1} has an invalid or unsafe link URL.`);
    }
  }

  if (strict) {
    if (section.templateId === "MARKETING_BANNER" && !config.image.url.trim()) {
      errors.push("Marketing Banner requires a cover image.");
    }
    if (section.templateId === "MARKETING_IMAGE_TEXT") {
      if (!config.image.url.trim()) errors.push("Image + Text Section requires an image.");
      if (!section.description?.trim()) errors.push("Image + Text Section requires a description.");
    }
    if (section.templateId === "MARKETING_FEATURES_BENEFITS" && config.features.length === 0) {
      errors.push("Add at least one feature item.");
    }
    if (section.templateId === "MARKETING_APP_DOWNLOAD") {
      if (!config.appleAppStoreUrl.trim() && !config.googlePlayStoreUrl.trim()) {
        errors.push("Add at least one valid App Store or Google Play link before publishing.");
      }
    }
    if (section.templateId === "MARKETING_LOYALTY_REFERRAL" && !config.image.url.trim() && !section.description?.trim()) {
      errors.push("Loyalty & Referral Promotion requires description or promotional image.");
    }
    if (section.templateId === "MARKETING_TESTIMONIALS" && config.selectedReviews.length === 0) {
      errors.push("Select at least one approved guest review.");
    }
  }

  return errors;
}

export function formatTestimonialReviewerName(rawName: string | null | undefined): string {
  const clean = (rawName || "").trim();
  if (!clean) return "Verified Guest";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

