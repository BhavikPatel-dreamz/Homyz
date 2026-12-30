import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  return ok(await puckReusableService.getUsage(id));
});

