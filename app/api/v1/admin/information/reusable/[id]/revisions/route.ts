import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  const fromId = req.nextUrl.searchParams.get("from");
  const toId = req.nextUrl.searchParams.get("to");
  if (fromId && toId) {
    return ok(await puckReusableService.compareRevisions(id, fromId, toId));
  }
  const page = Number.parseInt(req.nextUrl.searchParams.get("page") || "1", 10);
  const limit = Number.parseInt(req.nextUrl.searchParams.get("limit") || "15", 10);
  return ok(await puckReusableService.listRevisions(
    id,
    Number.isFinite(page) ? page : 1,
    Number.isFinite(limit) ? limit : 15,
  ));
});

