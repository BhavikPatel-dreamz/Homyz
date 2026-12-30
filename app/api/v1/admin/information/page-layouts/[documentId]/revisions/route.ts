import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLifecycleService } from "@/services/information-page-lifecycle.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  const page = Number.parseInt(req.nextUrl.searchParams.get("page") || "1", 10);
  const limit = Number.parseInt(req.nextUrl.searchParams.get("limit") || "20", 10);
  return ok(await informationPageLifecycleService.listRevisionsPaginated(
    documentId,
    Number.isFinite(page) ? page : 1,
    Number.isFinite(limit) ? limit : 20,
  ));
});
