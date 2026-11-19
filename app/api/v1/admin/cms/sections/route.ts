import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { listSectionTemplates } from "@/lib/cms/section-registry";
import { homepageSectionsService } from "@/services/homepage-sections.service";

// GET /api/v1/admin/cms/sections — Templates plus the persisted homepage draft.
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  return ok({
    templates: listSectionTemplates(),
    homepage: await homepageSectionsService.getAdminState(),
  });
});

// POST /api/v1/admin/cms/sections — Save an immutable homepage-section draft.
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  return ok(await homepageSectionsService.saveDraft(actor, body.configuration, {
    changeSummary: typeof body.changeSummary === "string" ? body.changeSummary : undefined,
    expectedRevisionNumber: typeof body.expectedRevisionNumber === "number" ? body.expectedRevisionNumber : undefined,
  }));
});
