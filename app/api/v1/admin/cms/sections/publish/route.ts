import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { homepageSectionsService } from "@/services/homepage-sections.service";

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  return ok(await homepageSectionsService.publish(actor, body.configuration, {
    changeSummary: typeof body.changeSummary === "string" ? body.changeSummary : undefined,
    expectedRevisionNumber: typeof body.expectedRevisionNumber === "number" ? body.expectedRevisionNumber : undefined,
  }));
});
