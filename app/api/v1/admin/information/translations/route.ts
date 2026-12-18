import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const query = req.nextUrl.searchParams;
  if (query.get("action") === "export") {
    return ok(await informationAdminService.exportTranslations(query.get("locale") ?? undefined));
  }
  return ok(await informationAdminService.translationDashboard());
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  if (body.action === "import") return ok(await informationAdminService.importTranslations(actor, body.payload));
  if (body.action === "workflow") {
    if (body.workflow?.action === "approve" || body.workflow?.action === "publish") {
      await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    }
    const workflow = body.workflow ?? {};
    return ok(await informationAdminService.transitionTranslation(actor, workflow.entity, workflow.id, workflow.locale, workflow.action, workflow.confirmed === true));
  }
  return ok({});
});
