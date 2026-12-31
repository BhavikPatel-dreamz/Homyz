import { z } from "zod";

export const FOOTER_LINK_TYPES = [
  "INTERNAL",
  "CMS_PAGE",
  "EXTERNAL",
  "EMAIL",
  "PHONE",
  "ACTION",
] as const;
export type FooterLinkType = (typeof FOOTER_LINK_TYPES)[number];

export const FOOTER_PLACEMENTS = ["ALL", "CLIENT", "HOST"] as const;
export type FooterPlacement = (typeof FOOTER_PLACEMENTS)[number];

export const FOOTER_AUTH_VISIBILITY = ["ALL", "GUEST", "AUTHENTICATED"] as const;
export type FooterAuthVisibility = (typeof FOOTER_AUTH_VISIBILITY)[number];

export const FOOTER_ACTION_KEYS = ["scroll_top", "open_cookie_preferences"] as const;
export type FooterActionKey = (typeof FOOTER_ACTION_KEYS)[number];

export const FOOTER_SOCIAL_PLATFORMS = [
  "facebook",
  "twitter",
  "instagram",
  "linkedin",
  "youtube",
  "tiktok",
  "whatsapp",
  "snapchat",
] as const;
export type FooterSocialPlatform = (typeof FOOTER_SOCIAL_PLATFORMS)[number];

export const FOOTER_COLUMN_LAYOUTS = ["auto", "3-col", "4-col"] as const;
export const FOOTER_SPACING_PRESETS = ["compact", "default", "relaxed"] as const;
export const FOOTER_PADDING_PRESETS = ["compact", "default", "spacious"] as const;
export const FOOTER_HOST_MODES = ["workspace_bar", "full_footer", "hidden"] as const;
export const FOOTER_BOTTOM_ALIGNMENTS = ["left", "center", "right"] as const;
export const FOOTER_LEGAL_PLACEMENTS = [
  "inline_with_copyright",
  "left",
  "center",
  "right",
] as const;
export const FOOTER_BOTTOM_INLINE_ORDERS = ["after_copyright", "before_copyright"] as const;

export interface InternalRouteOption {
  path: string;
  label: string;
  category: "Core" | "Hosting" | "Account" | "Legal & Info" | "CMS Page";
  description?: string;
}

/** Verified existing Homyz application routes exposed in the searchable Admin page selector. */
export const HOMYZ_INTERNAL_ROUTES: InternalRouteOption[] = [
  { path: "/", label: "Homepage", category: "Core", description: "Main public discovery landing page" },
  { path: "/listings", label: "Explore Listings", category: "Core", description: "Search & filter stays" },
  { path: "/help", label: "Help Center", category: "Core", description: "Support articles & FAQs" },
  { path: "/giftcards", label: "Gift cards", category: "Core", description: "Gift card availability information" },
  { path: "/become-a-host", label: "Homyz your home", category: "Hosting", description: "Become a host landing page" },
  { path: "/hosting", label: "Homyz for Hosts", category: "Hosting", description: "Public host information" },
  { path: "/host-experiences", label: "Host an Experience", category: "Hosting", description: "Experience hosting information; marketplace unavailable" },
  { path: "/host-services", label: "Provide a Service", category: "Hosting", description: "Service provider information; marketplace unavailable" },
  { path: "/find-a-co-host", label: "Find a co-host", category: "Hosting", description: "Co-host information; public discovery unavailable" },
  { path: "/host/onboarding", label: "Host onboarding", category: "Hosting", description: "Authenticated application flow" },
  { path: "/host/co-host", label: "Manage co-hosts", category: "Hosting", description: "Authenticated existing co-host management" },
  { path: "/host/today", label: "Host workspace (Today)", category: "Hosting", description: "Host reservations & today view" },
  { path: "/host/dashboard", label: "Host analytics dashboard", category: "Hosting", description: "Host reporting & earnings" },
  { path: "/host/listings", label: "Host listings", category: "Hosting", description: "Manage property listings" },
  { path: "/wishlists", label: "Wishlists", category: "Account", description: "Saved favorite properties" },
  { path: "/bookings", label: "Trips", category: "Account", description: "Guest bookings & itineraries" },
  { path: "/messages", label: "Messages", category: "Account", description: "Guest & host inbox" },
  { path: "/login", label: "Log in", category: "Account", description: "User sign-in page" },
  { path: "/signup", label: "Sign up", category: "Account", description: "Create a Homyz account" },
  { path: "/safety", label: "Get help with a safety issue", category: "Legal & Info", description: "Safety help center page" },
  { path: "/accessibility-support", label: "Disability support", category: "Legal & Info", description: "Accessibility assistance" },
  { path: "/accessibility", label: "Accessibility statement", category: "Legal & Info", description: "Accessibility policy" },
  { path: "/cancellation-policy", label: "Cancellation options", category: "Legal & Info", description: "Booking cancellation policies" },
  { path: "/neighborhood-support", label: "Report neighborhood concern", category: "Legal & Info", description: "Neighborhood concerns and reporting guidance" },
  { path: "/anti-discrimination", label: "Nondiscrimination policy", category: "Legal & Info", description: "Community standards" },
  { path: "/payments-and-fees", label: "Payments & Fees", category: "Legal & Info", description: "Payment information" },
  { path: "/contact-support", label: "Contact Support", category: "Legal & Info", description: "Support options" },
  { path: "/hosting-resources", label: "Hosting resources", category: "Legal & Info", description: "Guides for hosts" },
  { path: "/hosting-responsibly", label: "Hosting responsibly", category: "Legal & Info", description: "Local hosting regulations" },
  { path: "/newsroom", label: "Newsroom", category: "Legal & Info", description: "Announcements & press updates" },
  { path: "/careers", label: "Careers", category: "Legal & Info", description: "Open roles at Homyz" },
  { path: "/about", label: "About Us", category: "Legal & Info", description: "Company overview" },
  { path: "/contact", label: "Contact Us", category: "Legal & Info", description: "Support contact details" },
  { path: "/privacy", label: "Privacy", category: "Legal & Info", description: "Privacy policy" },
  { path: "/terms", label: "Terms", category: "Legal & Info", description: "Terms of service" },
  { path: "/cookies", label: "Cookies", category: "Legal & Info", description: "Cookie notice & preferences" },
  { path: "/policies", label: "Policies", category: "Legal & Info", description: "Policy Center (all published policies)" },
];

const UNSAFE_PATTERN = /<\s*script|javascript:|vbscript:|data:text\/html|on[a-z]+\s*=/i;

export function hasUnsafeScriptOrProtocol(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (UNSAFE_PATTERN.test(trimmed)) return true;
  // Strip whitespace/control chars often used to smuggle javascript:
  const collapsed = trimmed.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (
    collapsed.startsWith("javascript:") ||
    collapsed.startsWith("vbscript:") ||
    collapsed.startsWith("data:")
  ) {
    return true;
  }
  return false;
}

export function normalizeFooterDestination(href: string, linkType?: FooterLinkType): string {
  const trimmed = href.trim();
  if (!trimmed) return "";

  if (linkType === "EMAIL") {
    const bare = trimmed.replace(/^mailto:/i, "").trim();
    return bare ? `mailto:${bare}` : "";
  }
  if (linkType === "PHONE") {
    const bare = trimmed.replace(/^tel:/i, "").trim();
    return bare ? `tel:${bare}` : "";
  }
  if (linkType === "ACTION") {
    if (trimmed.startsWith("#")) return trimmed;
    return `#action-${trimmed}`;
  }
  if ((linkType === "INTERNAL" || linkType === "CMS_PAGE") && !trimmed.startsWith("/")) {
    if (/^[a-z0-9/_-]+$/i.test(trimmed)) {
      return `/${trimmed.replace(/^\/+/, "")}`;
    }
  }
  return trimmed;
}

export function isSafeFooterDestination(value: string, linkType?: FooterLinkType): boolean {
  const trimmed = value.trim();
  if (!trimmed || hasUnsafeScriptOrProtocol(trimmed)) {
    return false;
  }

  if (linkType === "ACTION") {
    return trimmed.startsWith("#") || FOOTER_ACTION_KEYS.includes(trimmed as FooterActionKey);
  }

  if (linkType === "EMAIL" || trimmed.toLowerCase().startsWith("mailto:")) {
    const email = trimmed.replace(/^mailto:/i, "").trim();
    return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email);
  }

  if (linkType === "PHONE" || trimmed.toLowerCase().startsWith("tel:")) {
    const phone = trimmed.replace(/^tel:/i, "").trim();
    return /^\+?[0-9()\-\s.]{5,25}$/.test(phone);
  }

  if (linkType === "EXTERNAL") {
    try {
      const url = new URL(trimmed);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }

  if (linkType === "INTERNAL" || linkType === "CMS_PAGE") {
    if (trimmed.startsWith("//")) return false;
    return trimmed.startsWith("/") || trimmed.startsWith("#");
  }

  // Legacy / unspecified linkType fallback: accept internal relative path, http(s), mailto, tel, or #hash
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  if (trimmed.startsWith("#")) {
    return /^#[a-zA-Z0-9_-]+$/.test(trimmed);
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeSocialUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || hasUnsafeScriptOrProtocol(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const SAFE_COLOR_REGEX =
  /^(transparent|#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\))$/;

export function isSafeCssColor(value: string | undefined): boolean {
  if (!value) return true;
  return SAFE_COLOR_REGEX.test(value.trim());
}

const SafeColorSchema = z
  .string()
  .max(64)
  .refine((val) => isSafeCssColor(val), {
    message: "Color must be a valid hex, rgb/rgba, or hsl/hsla value",
  });

const SafeRouteListSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine((p) => p.startsWith("/") && !p.startsWith("//") && !hasUnsafeScriptOrProtocol(p), {
        message: "Route rules must start with /",
      })
  )
  .optional()
  .default([]);

export const FooterLinkItemSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1, "Link label is required").max(120),
    href: z.string().trim().min(1, "Link destination is required").max(500),
    linkType: z.enum(FOOTER_LINK_TYPES).optional().default("INTERNAL"),
    actionKey: z.enum(FOOTER_ACTION_KEYS).optional(),
    targetPageSlug: z.string().max(120).optional(),
    openInNewTab: z.boolean().optional().default(false),
    enabled: z.boolean().optional().default(true),
    displayOrder: z.number().int().optional().default(0),
    badge: z.string().max(24).optional(),
    authVisibility: z.enum(FOOTER_AUTH_VISIBILITY).optional().default("ALL"),
    translations: z.record(z.string(), z.object({ label: z.string().max(120) })).optional(),
  })
  .superRefine((item, ctx) => {
    const normalized = normalizeFooterDestination(item.href, item.linkType);
    if (!isSafeFooterDestination(normalized, item.linkType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["href"],
        message: "Destination URL or action is invalid or uses an unsafe protocol",
      });
    }
  });

export const FooterColumnSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, "Section heading is required").max(80),
  internalName: z.string().max(80).optional(),
  displayOrder: z.number().int().optional().default(0),
  enabled: z.boolean().optional().default(true),
  placement: z.enum(FOOTER_PLACEMENTS).optional().default("ALL"),
  authVisibility: z.enum(FOOTER_AUTH_VISIBILITY).optional().default("ALL"),
  translations: z.record(z.string(), z.object({ title: z.string().max(80) })).optional(),
  links: z.array(FooterLinkItemSchema).max(30),
});

export const FooterSocialLinkSchema = z.object({
  id: z.string().optional(),
  platform: z.string().trim().min(1, "Platform is required").max(40),
  url: z
    .string()
    .trim()
    .min(1, "Social profile URL is required")
    .max(500)
    .refine((val) => isSafeSocialUrl(val), {
      message: "Social URL must use https:// or http://",
    }),
  label: z.string().max(80).optional(),
  enabled: z.boolean().optional().default(true),
  openInNewTab: z.boolean().optional().default(true),
  displayOrder: z.number().int().optional().default(0),
});

export const FooterBottomLinkSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1, "Legal link label is required").max(80),
    href: z.string().trim().min(1, "Legal link destination is required").max(500),
    linkType: z.enum(FOOTER_LINK_TYPES).optional().default("INTERNAL"),
    actionKey: z.enum(FOOTER_ACTION_KEYS).optional(),
    targetPageSlug: z.string().max(120).optional(),
    openInNewTab: z.boolean().optional().default(false),
    enabled: z.boolean().optional().default(true),
    displayOrder: z.number().int().optional().default(0),
    authVisibility: z.enum(FOOTER_AUTH_VISIBILITY).optional().default("ALL"),
    translations: z.record(z.string(), z.object({ label: z.string().max(80) })).optional(),
  })
  .superRefine((item, ctx) => {
    const normalized = normalizeFooterDestination(item.href, item.linkType);
    if (!isSafeFooterDestination(normalized, item.linkType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["href"],
        message: "Legal destination URL or action is invalid or uses an unsafe protocol",
      });
    }
  });

export const DEFAULT_FOOTER_APPEARANCE = {
  backgroundColor: "#F3F4F5",
  textColor: "#000000",
  headingColor: "#1F1F1F",
  linkColor: "#000000",
  mutedTextColor: "#727272",
  borderColor: "rgba(31,31,31,0.9)",
  accentColor: "#FCDF9C",
  columnLayout: "3-col" as (typeof FOOTER_COLUMN_LAYOUTS)[number],
  sectionSpacing: "default" as (typeof FOOTER_SPACING_PRESETS)[number],
  footerPadding: "default" as (typeof FOOTER_PADDING_PRESETS)[number],
};

export const FooterAppearanceSchema = z
  .object({
    backgroundColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.backgroundColor),
    textColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.textColor),
    headingColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.headingColor),
    linkColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.linkColor),
    mutedTextColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.mutedTextColor),
    borderColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.borderColor),
    accentColor: SafeColorSchema.optional().default(DEFAULT_FOOTER_APPEARANCE.accentColor),
    columnLayout: z.enum(FOOTER_COLUMN_LAYOUTS).optional().default("3-col"),
    sectionSpacing: z.enum(FOOTER_SPACING_PRESETS).optional().default("default"),
    footerPadding: z.enum(FOOTER_PADDING_PRESETS).optional().default("default"),
  })
  .optional()
  .default(DEFAULT_FOOTER_APPEARANCE);

export const DEFAULT_FOOTER_DISPLAY_SETTINGS = {
  footerVisible: true,
  showLegalLinks: true,
  showCopyright: true,
  showLicensingInfo: true,
  showDividers: true,
  authVisibility: "ALL" as FooterAuthVisibility,
  clientEnabled: true,
  hostEnabled: true,
  hostMode: "workspace_bar" as (typeof FOOTER_HOST_MODES)[number],
  copyrightPlacement: "left" as (typeof FOOTER_BOTTOM_ALIGNMENTS)[number],
  legalLinksPlacement: "inline_with_copyright" as (typeof FOOTER_LEGAL_PLACEMENTS)[number],
  licensingPlacement: "right" as (typeof FOOTER_BOTTOM_ALIGNMENTS)[number],
  bottomLinksOrder: "after_copyright" as (typeof FOOTER_BOTTOM_INLINE_ORDERS)[number],
  showLegalSeparatorDot: true,
  hiddenRoutes: [] as string[],
  visibleRoutes: [] as string[],
};

export const FooterDisplaySettingsSchema = z
  .object({
    footerVisible: z.boolean().optional().default(true),
    showLegalLinks: z.boolean().optional().default(true),
    showCopyright: z.boolean().optional().default(true),
    showLicensingInfo: z.boolean().optional().default(true),
    showDividers: z.boolean().optional().default(true),
    authVisibility: z.enum(FOOTER_AUTH_VISIBILITY).optional().default("ALL"),
    clientEnabled: z.boolean().optional().default(true),
    hostEnabled: z.boolean().optional().default(true),
    hostMode: z.enum(FOOTER_HOST_MODES).optional().default("workspace_bar"),
    copyrightPlacement: z.enum(FOOTER_BOTTOM_ALIGNMENTS).optional().default("left"),
    legalLinksPlacement: z
      .enum(FOOTER_LEGAL_PLACEMENTS)
      .optional()
      .default("inline_with_copyright"),
    licensingPlacement: z.enum(FOOTER_BOTTOM_ALIGNMENTS).optional().default("right"),
    bottomLinksOrder: z.enum(FOOTER_BOTTOM_INLINE_ORDERS).optional().default("after_copyright"),
    showLegalSeparatorDot: z.boolean().optional().default(true),
    hiddenRoutes: SafeRouteListSchema,
    visibleRoutes: SafeRouteListSchema,
  })
  .optional()
  .default(DEFAULT_FOOTER_DISPLAY_SETTINGS);

export const FooterConfigPayloadSchema = z.object({
  columns: z.array(FooterColumnSchema).max(12),
  socialLinks: z.array(FooterSocialLinkSchema).max(16).optional().default([]),
  bottomLinks: z.array(FooterBottomLinkSchema).max(12).optional().default([]),
  copyrightNotice: z.string().max(240).optional().default("© 2026 Homyz Inc. All rights reserved."),
  companyName: z.string().max(120).optional().default("Homyz Inc."),
  copyrightYear: z.string().max(16).optional().default("2026"),
  autoCopyrightYear: z.boolean().optional().default(false),
  licensingInfo: z.string().max(300).optional().default(""),
  commercialRegistration: z.string().max(120).optional().default(""),
  legalNotice: z.string().max(600).optional().default(""),
  showBackToTop: z.boolean().optional().default(true),
  showSocialIcons: z.boolean().optional().default(true),
  displaySettings: FooterDisplaySettingsSchema,
  appearance: FooterAppearanceSchema,
  translations: z
    .record(
      z.string(),
      z.object({
        copyrightNotice: z.string().optional(),
        legalNotice: z.string().optional(),
        licensingInfo: z.string().optional(),
        commercialRegistration: z.string().optional(),
      })
    )
    .optional(),
});

export type FooterConfigPayload = z.infer<typeof FooterConfigPayloadSchema>;
export type FooterColumnPayload = z.infer<typeof FooterColumnSchema>;
export type FooterLinkPayload = z.infer<typeof FooterLinkItemSchema>;
export type FooterSocialPayload = z.infer<typeof FooterSocialLinkSchema>;
export type FooterBottomLinkPayload = z.infer<typeof FooterBottomLinkSchema>;
export type FooterDisplaySettings = z.infer<typeof FooterDisplaySettingsSchema>;
export type FooterAppearance = z.infer<typeof FooterAppearanceSchema>;

/** Exact default footer matching the production Homyz footer implementation. */
export const DEFAULT_FOOTER_CONFIG: FooterConfigPayload = {
  columns: [
    {
      id: "col-support",
      title: "Support",
      internalName: "support",
      displayOrder: 1,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-help", label: "Help Center", href: "/help", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-safety", label: "Get help with a safety issue", href: "/safety", linkType: "CMS_PAGE", targetPageSlug: "safety", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-disability", label: "Disability support", href: "/accessibility-support", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-cancellation", label: "Cancellation options", href: "/cancellation-policy", linkType: "CMS_PAGE", targetPageSlug: "cancellation-policy", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-payments", label: "Payments & Fees", href: "/payments-and-fees", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
        { id: "lnk-report", label: "Report neighborhood concern", href: "/neighborhood-support", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 6, authVisibility: "ALL" },
        { id: "lnk-contact-support", label: "Contact Support", href: "/contact-support", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 7, authVisibility: "ALL" },
      ],
    },
    {
      id: "col-hosting",
      title: "Hosting",
      internalName: "hosting",
      displayOrder: 2,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-homyz-home", label: "Homyz your home", href: "/become-a-host", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-homyz-exp", label: "Homyz your experience", href: "/host-experiences", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-homyz-srv", label: "Homyz your service", href: "/host-services", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-for-hosts", label: "Homyz for Hosts", href: "/hosting", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-hosting-res", label: "Hosting resources", href: "/hosting-resources", linkType: "CMS_PAGE", targetPageSlug: "hosting-resources", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
        { id: "lnk-hosting-resp", label: "Hosting responsibly", href: "/hosting-responsibly", linkType: "CMS_PAGE", targetPageSlug: "hosting-responsibly", openInNewTab: false, enabled: true, displayOrder: 6, authVisibility: "ALL" },
        { id: "lnk-find-cohost", label: "Find a co-host", href: "/find-a-co-host", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 7, authVisibility: "ALL" },
      ],
    },
    {
      id: "col-homyz",
      title: "Homyz",
      internalName: "homyz",
      displayOrder: 3,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-newsroom", label: "Newsroom", href: "/newsroom", linkType: "CMS_PAGE", targetPageSlug: "newsroom", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-careers", label: "Careers", href: "/careers", linkType: "CMS_PAGE", targetPageSlug: "careers", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-about", label: "About Us", href: "/about", linkType: "CMS_PAGE", targetPageSlug: "about", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-how", label: "How Homyz Works", href: "/how-it-works", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-homyz-rewards", label: "Homyz Rewards", href: "/policies/guest-loyalty-and-rewards-program", linkType: "CMS_PAGE", targetPageSlug: "guest-loyalty-and-rewards-program", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
        { id: "lnk-giftcards", label: "Gift cards", href: "/giftcards", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 6, authVisibility: "ALL" },
        { id: "lnk-contact", label: "Contact Us", href: "/contact", linkType: "CMS_PAGE", targetPageSlug: "contact", openInNewTab: false, enabled: true, displayOrder: 7, authVisibility: "ALL" },
      ],
    },
  ],
  socialLinks: [
    { id: "soc-fb", platform: "facebook", url: "https://facebook.com", label: "Facebook", enabled: true, openInNewTab: true, displayOrder: 1 },
    { id: "soc-tw", platform: "twitter", url: "https://twitter.com", label: "X (Twitter)", enabled: true, openInNewTab: true, displayOrder: 2 },
    { id: "soc-ig", platform: "instagram", url: "https://instagram.com", label: "Instagram", enabled: true, openInNewTab: true, displayOrder: 3 },
  ],
  bottomLinks: [
    { id: "bot-privacy", label: "Privacy", href: "/privacy", linkType: "CMS_PAGE", targetPageSlug: "privacy", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
    { id: "bot-terms", label: "Terms", href: "/terms", linkType: "CMS_PAGE", targetPageSlug: "terms", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
    { id: "bot-cookies", label: "Cookies", href: "/cookies", linkType: "CMS_PAGE", targetPageSlug: "cookies", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
    { id: "bot-policies", label: "Policies", href: "/policies", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
  ],
  copyrightNotice: "© 2026 Homyz Inc. All rights reserved.",
  companyName: "Homyz Inc.",
  copyrightYear: "2026",
  autoCopyrightYear: false,
  licensingInfo: "",
  commercialRegistration: "",
  legalNotice: "",
  showBackToTop: true,
  showSocialIcons: true,
  displaySettings: { ...DEFAULT_FOOTER_DISPLAY_SETTINGS },
  appearance: { ...DEFAULT_FOOTER_APPEARANCE },
};

function matchesVisibilityRule(
  rule: FooterAuthVisibility | undefined,
  isAuthenticated: boolean
): boolean {
  if (!rule || rule === "ALL") return true;
  if (rule === "AUTHENTICATED") return isAuthenticated;
  if (rule === "GUEST") return !isAuthenticated;
  return true;
}

function matchesPlacementRule(
  placement: FooterPlacement | undefined,
  surface: "CLIENT" | "HOST"
): boolean {
  if (!placement || placement === "ALL") return true;
  return placement === surface;
}

function matchesRoutePattern(pathname: string, patterns: string[]): boolean {
  const cleanPath = pathname.split("?")[0] || "/";
  return patterns.some((pattern) => {
    const cleanPattern = pattern.trim();
    if (!cleanPattern) return false;
    if (cleanPattern === cleanPath) return true;
    if (cleanPattern.endsWith("*")) {
      const prefix = cleanPattern.slice(0, -1);
      return cleanPath.startsWith(prefix);
    }
    return cleanPattern !== "/" && cleanPath.startsWith(`${cleanPattern}/`);
  });
}

export function applyFooterLocale(
  payload: FooterConfigPayload,
  locale: string
): FooterConfigPayload {
  const normalized = (locale || "en").toLowerCase();
  if (normalized === "en") {
    return {
      ...payload,
      columns: payload.columns.map((c) => ({ ...c, links: c.links.map((l) => ({ ...l })) })),
      bottomLinks: (payload.bottomLinks || []).map((b) => ({ ...b })),
      socialLinks: (payload.socialLinks || []).map((s) => ({ ...s })),
    };
  }

  const rootTrans = payload.translations?.[normalized];
  return {
    ...payload,
    copyrightNotice: rootTrans?.copyrightNotice || payload.copyrightNotice,
    legalNotice: rootTrans?.legalNotice || payload.legalNotice,
    licensingInfo: rootTrans?.licensingInfo || payload.licensingInfo,
    commercialRegistration: rootTrans?.commercialRegistration || payload.commercialRegistration,
    columns: payload.columns.map((col) => ({
      ...col,
      title: col.translations?.[normalized]?.title || col.title,
      links: col.links.map((link) => ({
        ...link,
        label: link.translations?.[normalized]?.label || link.label,
      })),
    })),
    bottomLinks: (payload.bottomLinks || []).map((bLink) => ({
      ...bLink,
      label: bLink.translations?.[normalized]?.label || bLink.label,
    })),
    socialLinks: (payload.socialLinks || []).map((s) => ({ ...s })),
  };
}

export function resolveEffectiveCopyrightText(config: FooterConfigPayload): string {
  const currentYear = String(new Date().getFullYear());
  const baseText = (config.copyrightNotice || "").trim();

  if (config.autoCopyrightYear) {
    if (baseText) {
      if (/\b20\d{2}\b/.test(baseText)) {
        return baseText.replace(/\b20\d{2}\b/, currentYear);
      }
      return `${baseText} © ${currentYear}`.trim();
    }
    const company = config.companyName?.trim() || "Homyz Inc.";
    return `© ${currentYear} ${company}. All rights reserved.`;
  }

  if (baseText) return baseText;
  const year = config.copyrightYear?.trim() || "2026";
  const company = config.companyName?.trim() || "Homyz Inc.";
  return `© ${year} ${company}. All rights reserved.`;
}

export function resolveEffectiveLicensingParts(config: FooterConfigPayload): string[] {
  const parts: string[] = [];
  const licensing = config.licensingInfo?.trim();
  const cr = config.commercialRegistration?.trim();
  const extra = config.legalNotice?.trim();
  if (licensing) parts.push(licensing);
  if (cr) parts.push(cr);
  if (extra) parts.push(extra);
  return parts;
}

export interface FooterRuntimeContext {
  surface?: "CLIENT" | "HOST";
  isAuthenticated?: boolean;
  pathname?: string;
}

export function shouldRenderFooterForContext(
  config: FooterConfigPayload,
  ctx: FooterRuntimeContext
): boolean {
  const ds = config.displaySettings ?? DEFAULT_FOOTER_DISPLAY_SETTINGS;
  if (ds.footerVisible === false) return false;

  const surface = ctx.surface ?? "CLIENT";
  if (surface === "CLIENT" && ds.clientEnabled === false) return false;
  if (surface === "HOST" && ds.hostEnabled === false) return false;

  if (!matchesVisibilityRule(ds.authVisibility, ctx.isAuthenticated ?? false)) {
    return false;
  }

  const pathname = ctx.pathname || "/";
  if (ds.visibleRoutes && ds.visibleRoutes.length > 0) {
    if (!matchesRoutePattern(pathname, ds.visibleRoutes)) return false;
  }
  if (ds.hiddenRoutes && ds.hiddenRoutes.length > 0) {
    if (matchesRoutePattern(pathname, ds.hiddenRoutes)) return false;
  }

  return true;
}

export function resolveFooterDisplaySlices(
  config: FooterConfigPayload,
  ctx: FooterRuntimeContext = {}
) {
  const surface = ctx.surface ?? "CLIENT";
  const isAuthenticated = ctx.isAuthenticated ?? false;

  const visibleColumns = (config.columns || [])
    .filter(
      (col) =>
        col.enabled !== false &&
        matchesPlacementRule(col.placement, surface) &&
        matchesVisibilityRule(col.authVisibility, isAuthenticated)
    )
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map((col) => ({
      ...col,
      links: (col.links || [])
        .filter(
          (lnk) =>
            lnk.enabled !== false &&
            matchesVisibilityRule(lnk.authVisibility, isAuthenticated)
        )
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
    }));

  const visibleSocialLinks = (config.socialLinks || [])
    .filter((s) => s.enabled !== false)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  const visibleBottomLinks = (config.bottomLinks || [])
    .filter(
      (b) =>
        b.enabled !== false &&
        matchesVisibilityRule(b.authVisibility, isAuthenticated)
    )
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  return {
    visibleColumns,
    visibleSocialLinks,
    visibleBottomLinks,
  };
}

