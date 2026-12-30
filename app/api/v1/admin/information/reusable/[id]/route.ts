import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

const updateSchema = z.object({
  expectedVersion: z.number().int().positive(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).optional(),
  category: z.string().max(80).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  thumbnailUrl: z.string().max(1000).nullable().optional(),
  thumbnailAssetId: z.string().max(100).nullable().optional(),
  data: z.unknown().optional(),
  translations: z.unknown().optional(),
  createRevision: z.boolean().optional(),
  summary: z.string().max(300).optional(),
});

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  return ok(await puckReusableService.getById(id));
});

export const PATCH = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const input = updateSchema.parse(await req.json());
  return ok(await puckReusableService.update(actor, id, input));
});

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_MANAGE);
  const { id } = await params;
  return ok(await puckReusableService.deleteItem(actor, id));
});

