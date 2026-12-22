import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ documentId: string; revisionId: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { documentId, revisionId } = await params;
  const { version } = z.object({ version: z.number().int().positive() }).parse(await req.json());
  return ok(await informationPageLayoutService.restore(actor.id, documentId, revisionId, version));
});
