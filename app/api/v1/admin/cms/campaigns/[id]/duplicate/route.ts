import { apiHandler } from "@/lib/api/handler";
import { created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  return created(await campaignsService.duplicate(actor, (await params).id));
});
