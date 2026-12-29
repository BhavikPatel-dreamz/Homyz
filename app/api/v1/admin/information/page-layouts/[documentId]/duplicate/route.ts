import { apiHandler } from "@/lib/api/handler";
import { created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { documentId } = await params;
  return created(await informationPageLayoutService.duplicate(actor.id, documentId));
});
