import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

const saveSchema = z.object({ version: z.number().int().nonnegative(), data: z.unknown(), checkpoint: z.boolean().default(false) });

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  return ok(await informationPageLayoutService.get(documentId));
});

export const PUT = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { documentId } = await params;
  const input = saveSchema.parse(await req.json());
  return ok(await informationPageLayoutService.save(actor.id, documentId, input));
});
