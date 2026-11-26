import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { seoService } from "@/services/seo.service";
import { sitemapService } from "@/services/sitemap.service";

// GET /api/v1/admin/cms/seo — Load General SEO, Page SEO routes (draft & published), and Search Console readiness
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const [state, readiness] = await Promise.all([
    seoService.getAdminSeoState(),
    sitemapService.getReadinessSummary(),
  ]);
  return ok({ ...state, readiness });
});

// POST /api/v1/admin/cms/seo — Save General SEO settings or Save/Publish/Reset Page SEO overrides
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = (await req.json()) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "SAVE_GENERAL") {
    await seoService.updateGeneralSeo(actor, body.general as Parameters<typeof seoService.updateGeneralSeo>[1]);
    const [state, readiness] = await Promise.all([
      seoService.getAdminSeoState(),
      sitemapService.getReadinessSummary(),
    ]);
    return ok({ ...state, readiness });
  }

  if (action === "SAVE_PAGE_DRAFT") {
    const state = await seoService.saveOrPublishPageOverride(actor, {
      path: typeof body.path === "string" ? body.path : undefined,
      override: (body.override as Record<string, unknown>) || {},
      publish: false,
    });
    const readiness = await sitemapService.getReadinessSummary();
    return ok({ ...state, readiness });
  }

  if (action === "PUBLISH_PAGE") {
    await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    const state = await seoService.saveOrPublishPageOverride(actor, {
      path: typeof body.path === "string" ? body.path : undefined,
      override: (body.override as Record<string, unknown>) || {},
      publish: true,
    });
    const readiness = await sitemapService.getReadinessSummary();
    return ok({ ...state, readiness });
  }

  if (action === "PUBLISH_ALL_DRAFTS") {
    await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    const state = await seoService.saveOrPublishPageOverride(actor, {
      publish: true,
      publishExistingDraftOnly: true,
    });
    const readiness = await sitemapService.getReadinessSummary();
    return ok({ ...state, readiness });
  }

  if (action === "RESET_PAGE_DRAFT") {
    const state = await seoService.saveOrPublishPageOverride(actor, {
      path: typeof body.path === "string" ? body.path : undefined,
      override: null,
      publish: false,
    });
    const readiness = await sitemapService.getReadinessSummary();
    return ok({ ...state, readiness });
  }

  if (action === "RESET_PAGE_PUBLISH") {
    await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    const state = await seoService.saveOrPublishPageOverride(actor, {
      path: typeof body.path === "string" ? body.path : undefined,
      override: null,
      publish: true,
    });
    const readiness = await sitemapService.getReadinessSummary();
    return ok({ ...state, readiness });
  }

  throw AppError.badRequest("Unsupported SEO management action.");
});

