import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("save_template"),
    documentId: z.string().min(1),
    title: z.string().min(1).max(200),
    description: z.string().max(1000).optional(),
    category: z.string().max(80).optional(),
    tags: z.array(z.string().max(40)).max(20).optional(),
  }),
  z.object({
    mode: z.literal("detach_global"),
    documentId: z.string().min(1),
    nodeId: z.string().min(1),
    globalSectionId: z.string().min(1),
    expectedVersion: z.number().int().positive().optional(),
  }),
]);

export const POST = apiHandler(async (req) => {
  const input = bodySchema.parse(await req.json());
  if (input.mode === "save_template") {
    const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
    return created(
      await puckReusableService.createTemplateFromPage(actor, input.documentId, input),
    );
  }
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  return ok(
    await puckReusableService.detachGlobalSectionInPage(
      actor,
      input.documentId,
      input.nodeId,
      input.globalSectionId,
      input.expectedVersion,
    ),
  );
});

