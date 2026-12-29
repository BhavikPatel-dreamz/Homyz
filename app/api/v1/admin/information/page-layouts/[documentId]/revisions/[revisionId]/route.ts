import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLifecycleService } from "@/services/information-page-lifecycle.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string; revisionId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId, revisionId } = await params;
  return ok(await informationPageLifecycleService.getRevisionPreview(documentId, revisionId));
});

