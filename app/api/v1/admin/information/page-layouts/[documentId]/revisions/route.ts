import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  return ok(await informationPageLayoutService.revisions(documentId));
});
