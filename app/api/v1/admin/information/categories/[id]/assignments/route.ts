import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  return ok(await informationAdminService.listCategoryAssignments(id, req.nextUrl.searchParams.get("locale") || "en"));
});

const mutation = z.object({
  documentId: z.string().cuid(),
  action: z.enum(["add", "remove", "move"]),
  destinationCategoryId: z.string().cuid().optional(),
});

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const value = mutation.parse(await req.json());
  return ok(await informationAdminService.changeCategoryAssignment(actor, id, value.documentId, value.action, value.destinationCategoryId));
});

export const PUT = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const { ids } = z.object({ ids: z.array(z.string().cuid()).min(1).max(250) }).parse(await req.json());
  return ok(await informationAdminService.reorderCategoryAssignments(actor, id, ids));
});
