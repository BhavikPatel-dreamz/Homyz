import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

const bodySchema = z.object({
  entity: z.enum(["document", "category", "faq", "navigation"]),
  action: z.enum(["submit_review", "request_changes", "approve", "reject", "publish", "archive", "restore"]),
  confirmed: z.boolean().optional(),
});

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const body = bodySchema.parse(await req.json());
  const permission = body.action === "publish" || body.action === "approve"
    ? PERMISSIONS.CMS_PUBLISH
    : body.action === "archive"
      ? PERMISSIONS.CMS_UNPUBLISH
      : PERMISSIONS.CMS_EDIT;
  const actor = await requireApiPermission(req, permission);
  const { id } = await params;
  return ok(await informationAdminService.transition(actor, body.entity, id, body.action, body.confirmed));
});
