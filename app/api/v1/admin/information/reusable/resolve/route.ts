import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

const resolveSchema = z.object({
  ids: z.array(z.string().min(1)).max(50),
  locale: z.string().max(10).optional(),
});

export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const input = resolveSchema.parse(await req.json());
  return ok(
    await puckReusableService.batchResolveGlobalSections(input.ids, {
      mode: "admin_preview",
      locale: input.locale || "en",
    }),
  );
});

