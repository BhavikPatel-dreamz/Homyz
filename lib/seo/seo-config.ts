import { z } from "zod";

export const SEO_CONFIG_HOMEPAGE_KEY = "cms-page-seo";

export const TWITTER_CARD_TYPES = ["summary_large_image", "summary"] as const;
export type TwitterCardType = (typeof TWITTER_CARD_TYPES)[number];

export interface PublicSeoRouteDescriptor {
  path: string;
  label: string;
  category:
    | "Core Pages"
    | "Discovery"
    | "Growth"
    | "Support"
    | "Commerce"
    | "Information Pages"
    | "Help Center"
    | "Hosting Resources"
    | "Policies"
    | "CMS Static Pages";
  description: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultIndexable: boolean;
}

/**
 * Verified public guest-facing App Router pages. Never lists admin, host, auth,
 * checkout, or nonexistent routes.
 */
export const PUBLIC_SEO_ROUTES: readonly PublicSeoRouteDescriptor[] = [
  {
    path: "/",
    label: "Homepage",
    category: "Core Pages",
    description: "Primary Homyz guest landing page and discovery storefront.",
    defaultTitle: "Book Cozy Stays & Vacation Rentals",
    defaultDescription:
      "Explore hand-picked apartments, villas, and unique stays across Riyadh, Jeddah, and top destinations.",
    defaultIndexable: true,
  },
  {
    path: "/listings",
    label: "Explore Stays / All Properties",
    category: "Discovery",
    description: "Public property search, destination discovery, and stay filtering results.",
    defaultTitle: "Stays & Vacation Rentals",
    defaultDescription:
      "Browse verified homes, villas, apartments, and vacation rentals on Homyz.",
    defaultIndexable: true,
  },
  {
    path: "/help",
    label: "Help & Support",
    category: "Support",
    description: "Guest and host Help Center, FAQs, and support guides.",
    defaultTitle: "Help Center",
    defaultDescription:
      "Find help, guides, and answers to common questions about booking and hosting on Homyz.",
    defaultIndexable: true,
  },
  {
    path: "/policies",
    label: "Policy Center",
    category: "Policies",
    description: "Central index of all published Homyz terms, legal notices, and platform policies.",
    defaultTitle: "Policy Center",
    defaultDescription:
      "Review Homyz legal terms, guest and host policies, safety guidelines, and privacy notices.",
    defaultIndexable: true,
  },
];

const PRIVATE_OR_SENSITIVE_PREFIXES = [
  "/admin",
  "/host",
  "/dashboard",
  "/bookings",
  "/messages",
  "/account-settings",
  "/profile",
  "/loyalty",
  "/travel-profile",
  "/book",
  "/wishlists",
  "/api",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify",
  "/accept-invitation",
  "/co-host-invitations",
  "/not-available",
  "/visual-audit",
] as const;

export function sanitizeSeoText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeGoogleVerificationValue(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  // Support pasting full <meta name="google-site-verification" content="..." /> tag safely
  const metaMatch = /content=["']([^"']+)["']/i.exec(trimmed);
  const candidate = (metaMatch ? metaMatch[1] : trimmed).trim();
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(candidate)) {
    throw new Error(
      "Google Search Console verification value must contain only letters, numbers, '-', '_' or '.' (max 128 characters).",
    );
  }
  return candidate;
}

export function normalizeSeoRoutePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "/";
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith("/")) {
    return withLeadingSlash.slice(0, -1);
  }
  return withLeadingSlash;
}

export function isPrivateOrSensitiveRoute(path: string): boolean {
  const normalized = normalizeSeoRoutePath(path).toLowerCase();
  if (normalized.endsWith("/book")) return true;
  return PRIVATE_OR_SENSITIVE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export function isSafeSeoImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isNonProductionEnvironment(): boolean {
  const nodeEnv = process.env.NODE_ENV;
  const appEnv = (process.env.APP_ENV || "").toLowerCase();
  const vercelEnv = (process.env.VERCEL_ENV || "").toLowerCase();
  return (
    nodeEnv === "development" ||
    appEnv === "staging" ||
    appEnv === "preview" ||
    appEnv === "development" ||
    vercelEnv === "preview" ||
    vercelEnv === "development"
  );
}

function isLocalOrStagingHost(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("staging.") ||
      host.startsWith("preview.")
    );
  } catch {
    return true;
  }
}

/**
 * Trusted production website URL resolved strictly from server environment
 * configuration. Never emits localhost/staging URLs in production sitemaps.
 */
export function getTrustedSiteUrl(): string {
  const isProd = process.env.NODE_ENV === "production" && !isNonProductionEnvironment();
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
    process.env.NEXTAUTH_URL,
    "https://homyz.co",
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        if (isProd && isLocalOrStagingHost(parsed.origin)) {
          continue;
        }
        return parsed.origin;
      }
    } catch {
      // Ignore malformed env fallback
    }
  }
  return "https://homyz.co";
}

export const NOISY_LISTING_FILTER_KEYS = new Set([
  "location",
  "placeName",
  "fullAddress",
  "lat",
  "lng",
  "radius",
  "placeId",
  "locationType",
  "checkin",
  "checkIn",
  "startDate",
  "checkout",
  "checkOut",
  "endDate",
  "dateMode",
  "dateFlex",
  "dateFlexibility",
  "stay",
  "flexibleDuration",
  "months",
  "flexibleMonths",
  "guests",
  "adults",
  "children",
  "infants",
  "pets",
  "propertyType",
  "propertyTypes",
  "listingType",
  "minPrice",
  "maxPrice",
  "amenities",
  "accessibility",
  "languages",
  "bedrooms",
  "bathrooms",
  "beds",
  "instantBook",
  "featured",
  "sortBy",
  "neLat",
  "neLng",
  "swLat",
  "swLng",
  "north",
  "south",
  "east",
  "west",
  "source",
  "cmsSection",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
]);

export function parsePositivePageNumber(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

export function buildDestinationCanonicalPath(params: {
  city: string;
  country?: string;
  countryCode?: string;
  page?: number;
}): string {
  const sp = new URLSearchParams({
    city: params.city,
    destination: params.city,
  });
  if (params.country) sp.set("country", params.country);
  if (params.countryCode) sp.set("countryCode", params.countryCode);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  return `/listings?${sp.toString()}`;
}

export function hasDisqualifyingSearchFilters(
  allParams: Record<string, string | string[] | undefined>,
): boolean {
  for (const [key, value] of Object.entries(allParams)) {
    if (value === undefined) continue;
    const strVal = Array.isArray(value) ? value[0] : value;
    if (!strVal || !strVal.trim()) continue;
    if (NOISY_LISTING_FILTER_KEYS.has(key) || key.startsWith("utm_")) {
      return true;
    }
  }
  return false;
}

export function toAbsoluteSeoUrl(urlOrPath: string | null | undefined, baseUrl = getTrustedSiteUrl()): string | undefined {
  const trimmed = typeof urlOrPath === "string" ? urlOrPath.trim() : "";
  if (!trimmed || !isSafeSeoImageUrl(trimmed)) return undefined;
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return new URL(trimmed).toString();
    }
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return undefined;
  }
}

export function formatSeoTitle(rawTitle: string, titleTemplate: string, siteName: string): string {
  const cleanTitle = sanitizeSeoText(rawTitle);
  const cleanSiteName = sanitizeSeoText(siteName) || "Homyz";
  if (!cleanTitle) return cleanSiteName;

  // Avoid duplicate site suffixes such as "About Us | Homyz | Homyz"
  const escapedSite = cleanSiteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(\\|\\s*|—\\s*|-\\s*)${escapedSite}$`, "i").test(cleanTitle)) {
    return cleanTitle;
  }
  if (cleanTitle.toLowerCase() === cleanSiteName.toLowerCase()) {
    return cleanTitle;
  }
  const template = sanitizeSeoText(titleTemplate) || `%s | ${cleanSiteName}`;
  if (template.includes("%s")) {
    return template.replace("%s", cleanTitle);
  }
  return `${cleanTitle} | ${cleanSiteName}`;
}

export const SeoImageFieldSchema = z
  .string()
  .trim()
  .max(1000, "Image URL is too long.")
  .refine((val) => isSafeSeoImageUrl(val), "Image URL must use a valid relative media path or http(s) URL.");

export const PageSeoOverrideSchema = z.object({
  metaTitle: z.string().transform(sanitizeSeoText).pipe(z.string().max(160)).default(""),
  metaDescription: z.string().transform(sanitizeSeoText).pipe(z.string().max(320)).default(""),
  indexable: z.boolean().default(true),
  ogTitle: z.string().transform(sanitizeSeoText).pipe(z.string().max(160)).default(""),
  ogDescription: z.string().transform(sanitizeSeoText).pipe(z.string().max(320)).default(""),
  ogImageUrl: SeoImageFieldSchema.default(""),
  ogImageAssetId: z.string().trim().max(120).nullable().optional().default(null),
  updatedAt: z.string().optional(),
});
export type PageSeoOverride = z.infer<typeof PageSeoOverrideSchema>;

export const ResourceSeoOverrideSchema = z.object({
  metaTitle: z.string().transform(sanitizeSeoText).pipe(z.string().max(160)).default(""),
  metaDescription: z.string().transform(sanitizeSeoText).pipe(z.string().max(320)).default(""),
  ogImageUrl: SeoImageFieldSchema.default(""),
  ogImageAssetId: z.string().trim().max(120).nullable().optional().default(null),
});
export type ResourceSeoOverride = z.infer<typeof ResourceSeoOverrideSchema>;

export const PageSeoConfigurationSchema = z.object({
  pages: z.record(z.string(), PageSeoOverrideSchema).default({}),
});
export type PageSeoConfiguration = z.infer<typeof PageSeoConfigurationSchema>;

export const SeoRecommendation = {
  TITLE_MIN: 30,
  TITLE_MAX: 60,
  DESCRIPTION_MIN: 70,
  DESCRIPTION_MAX: 160,
} as const;

export function getTitleLengthHint(len: number): { tone: "neutral" | "good" | "warn"; label: string } {
  if (len === 0) return { tone: "neutral", label: "Uses automatic or default title" };
  if (len < SeoRecommendation.TITLE_MIN) return { tone: "neutral", label: `${len} chars · Short (recommended 50–60)` };
  if (len <= SeoRecommendation.TITLE_MAX) return { tone: "good", label: `${len} chars · Ideal search length` };
  return { tone: "warn", label: `${len} chars · May truncate in search results (>60)` };
}

export function getDescriptionLengthHint(len: number): { tone: "neutral" | "good" | "warn"; label: string } {
  if (len === 0) return { tone: "neutral", label: "Uses automatic or default description" };
  if (len < SeoRecommendation.DESCRIPTION_MIN) return { tone: "neutral", label: `${len} chars · Short (recommended 120–160)` };
  if (len <= SeoRecommendation.DESCRIPTION_MAX) return { tone: "good", label: `${len} chars · Ideal snippet length` };
  return { tone: "warn", label: `${len} chars · May truncate in search snippets (>160)` };
}
