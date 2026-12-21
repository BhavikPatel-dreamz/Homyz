import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  return ok(await informationAdminService.listRevisions((await params).id));
});
