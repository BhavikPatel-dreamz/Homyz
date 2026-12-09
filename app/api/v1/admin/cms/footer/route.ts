import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsFooterService } from "@/services/cms-footer.service";
import { AppError } from "@/lib/api/errors";

// GET /api/v1/admin/cms/footer?locale=en — Fetch draft, published snapshot, link targets & history
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const { searchParams } = new URL(req.url);
  const locale = searchParams.get("locale") || "en";

  const data = await cmsFooterService.getDraftFooter(locale);
  return ok(data);
});

// POST /api/v1/admin/cms/footer — Save draft, publish, discard draft, restore defaults, or rollback
export const POST = apiHandler(async (req) => {
  const body = await req.json();
  const action = body.action || "draft";
  const locale = body.locale || "en";

  if (action === "draft") {
    const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
    await cmsFooterService.saveDraft(
      actor,
      body.payload,
      body.changeSummary || "Updated footer configuration draft",
      locale,
      body.expectedDraftVersionId
    );
    const refreshed = await cmsFooterService.getDraftFooter(locale);
    return ok(refreshed);
  }

  if (action === "publish") {
    const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    if (body.payload) {
      await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      await cmsFooterService.saveAndPublishFooter(
        actor,
        body.payload,
        body.changeSummary || "Updated & published footer configuration",
        locale,
        body.expectedDraftVersionId,
        body.expectedPublishedVersionId
      );
    } else {
      await cmsFooterService.publishFooter(
        actor,
        body.versionId,
        locale,
        body.expectedPublishedVersionId
      );
    }
    const refreshed = await cmsFooterService.getDraftFooter(locale);
    return ok(refreshed);
  }

  if (action === "discard_draft") {
    const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
    await cmsFooterService.discardDraft(actor, locale, body.expectedDraftVersionId);
    const refreshed = await cmsFooterService.getDraftFooter(locale);
    return ok(refreshed);
  }

  if (action === "restore_defaults") {
    const mode = body.mode === "publish" ? "publish" : "draft";
    const actor = await requireApiPermission(
      req,
      mode === "publish" ? PERMISSIONS.CMS_PUBLISH : PERMISSIONS.CMS_EDIT
    );
    await cmsFooterService.restoreDefaultFooter(actor, mode, locale);
    const refreshed = await cmsFooterService.getDraftFooter(locale);
    return ok(refreshed);
  }

  if (action === "rollback") {
    const actor = await requireApiPermission(req, PERMISSIONS.CMS_ROLLBACK);
    if (!body.versionId) {
      throw AppError.badRequest("versionId is required for rollback");
    }
    await cmsFooterService.rollbackFooter(actor, body.versionId, locale);
    const refreshed = await cmsFooterService.getDraftFooter(locale);
    return ok(refreshed);
  }

  throw AppError.badRequest(`Unsupported action: ${action}`);
});
