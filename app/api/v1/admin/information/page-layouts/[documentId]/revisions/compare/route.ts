import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { AppError } from "@/lib/api/errors";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLifecycleService } from "@/services/information-page-lifecycle.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  const fromId = req.nextUrl.searchParams.get("from");
  const toId = req.nextUrl.searchParams.get("to");
  if (!fromId || !toId) {
    throw AppError.validation("Provide both 'from' and 'to' revision IDs.");
  }
  return ok(await informationPageLifecycleService.compareRevisions(documentId, fromId, toId));
});

