import { apiHandler } from "@/lib/api/handler";
import { created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  return created(await informationAdminService.getOrCreateWorkingDraft(actor, id));
});
