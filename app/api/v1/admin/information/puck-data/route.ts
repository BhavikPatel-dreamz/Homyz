import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { selectPuckCms, resolvePuckCmsSources } from "@/services/information-puck-data.service";
import { CMS_SOURCE_ENTITIES } from "@/components/page-builder/types/cms-source";

export const GET = apiHandler(async (request) => {
  await requireApiPermission(request, PERMISSIONS.CMS_VIEW);
  const params = request.nextUrl.searchParams;
  const input = z.object({
    entity: z.enum(CMS_SOURCE_ENTITIES), q: z.string().optional(), page: z.coerce.number().int().optional(),
    limit: z.coerce.number().int().optional(), locale: z.string().max(12).optional(),
    categoryId: z.string().optional(), status: z.string().optional(), kind: z.string().optional(),
  }).parse(Object.fromEntries(params));
  return ok(await selectPuckCms(input));
});

export const POST = apiHandler(async (request) => {
  await requireApiPermission(request, PERMISSIONS.CMS_PREVIEW);
  const input = z.object({ sources: z.array(z.unknown()).max(70), locale: z.string().max(12).optional(), currentDocumentId: z.string().optional() }).parse(await request.json());
  return ok(await resolvePuckCmsSources(input.sources as Parameters<typeof resolvePuckCmsSources>[0], { mode: "admin", locale: input.locale, currentDocumentId: input.currentDocumentId }));
});
