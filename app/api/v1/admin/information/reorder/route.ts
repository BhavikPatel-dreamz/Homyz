import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

const bodySchema = z.object({
  entity: z.enum(["document", "category", "faq", "navigation"]),
  ids: z.array(z.string().cuid()).min(1).max(250),
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = bodySchema.parse(await req.json());
  return ok(await informationAdminService.reorder(actor, body.entity, body.ids));
});
