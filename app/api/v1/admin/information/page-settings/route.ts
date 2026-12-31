import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { pageSettingsService } from "@/services/page-settings.service";

const upsertSchema = z.object({
  internalName: z.string().max(200).optional().nullable(),
  publicTitle: z.string().max(200).optional().nullable(),
  slug: z.string().max(200).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  pageType: z.enum(["LANDING", "ARTICLE", "POLICY", "CATEGORY", "HELP_CENTER", "HOSTING_RESOURCES", "CUSTOM"]).optional(),
  parentDocumentId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  featuredMediaAssetId: z.string().optional().nullable(),
  statusDisplay: z.string().max(100).optional().nullable(),
  seoTitle: z.string().max(200).optional().nullable(),
  metaDescription: z.string().max(500).optional().nullable(),
  canonicalUrl: z.string().url().optional().nullable(),
  robotsIndex: z.boolean().optional(),
  robotsFollow: z.boolean().optional(),
  searchVisibility: z.boolean().optional(),
  breadcrumbTitle: z.string().max(200).optional().nullable(),
  structuredData: z.unknown().optional(),
  ogTitle: z.string().max(200).optional().nullable(),
  ogDescription: z.string().max(500).optional().nullable(),
  ogImageAssetId: z.string().optional().nullable(),
  ogUrl: z.string().url().optional().nullable(),
  twitterCard: z.enum(["SUMMARY", "SUMMARY_LARGE_IMAGE", "APP", "PLAYER"]).optional(),
  twitterSite: z.string().max(100).optional().nullable(),
  twitterCreator: z.string().max(100).optional().nullable(),
  headerVisible: z.boolean().optional(),
  footerVisible: z.boolean().optional(),
  breadcrumbVisible: z.boolean().optional(),
  contentWidth: z.enum(["NARROW", "STANDARD", "WIDE", "FULL"]).optional(),
  fullWidthLayout: z.boolean().optional(),
  pageBackground: z.string().optional().nullable(),
  sectionSpacing: z.enum(["COMPACT", "COMFORTABLE", "SPACIOUS"]).optional(),
  themeSettings: z.unknown().optional(),
  defaultLocale: z.literal("en").optional(),
  availableLocales: z.array(z.enum(["en", "ar"])).optional(),
  localizedSlugs: z.object({ en: z.string().optional(), ar: z.string().optional() }).optional(),
  customCss: z.string().max(10000).optional().nullable(),
  customHeadScripts: z.string().max(5000).optional().nullable(),
  customBodyScripts: z.string().max(5000).optional().nullable(),
  sitemapEnabled: z.boolean().optional(),
  sitemapPriority: z.number().min(0).max(1).optional(),
  sitemapChangeFreq: z.enum(["ALWAYS", "HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY", "NEVER"]).optional(),
  noindex: z.boolean().optional(),
  nofollow: z.boolean().optional(),
});

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const documentId = req.nextUrl.searchParams.get("documentId");
  if (!documentId) {
    return ok(await pageSettingsService.listAvailableLocales());
  }
  const settings = await pageSettingsService.get(documentId);
  return ok(settings);
});

export const PUT = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const documentId = req.nextUrl.searchParams.get("documentId");
  if (!documentId) {
    throw AppError.validation("documentId is required");
  }
  const input = upsertSchema.parse(await req.json());
  if ((input.customHeadScripts?.trim() || input.customBodyScripts?.trim()) && !actor.permissions?.includes("*") && !actor.permissions?.includes(PERMISSIONS.CMS_MANAGE)) {
    throw AppError.forbidden("Custom scripts require cms.manage permission.");
  }
  const settings = await pageSettingsService.upsert(actor.id, documentId, input);
  return ok(settings);
});

export const DELETE = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_MANAGE);
  const documentId = req.nextUrl.searchParams.get("documentId");
  if (!documentId) {
    throw AppError.validation("documentId is required");
  }
  await pageSettingsService.delete(documentId);
  return ok({ success: true });
});
