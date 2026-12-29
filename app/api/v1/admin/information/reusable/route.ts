import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

const createSchema = z.object({
  kind: z.enum(["PAGE_TEMPLATE", "SAVED_SECTION", "GLOBAL_SECTION"]),
  title: z.string().min(1).max(200),
  slug: z.string().max(80).optional(),
  description: z.string().max(1000).optional(),
  category: z.string().max(80).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  thumbnailUrl: z.string().max(1000).optional(),
  thumbnailAssetId: z.string().max(100).optional(),
  data: z.unknown(),
  translations: z.unknown().optional(),
  publishImmediately: z.boolean().optional(),
});

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const sp = req.nextUrl.searchParams;
  const kind = sp.get("kind");
  const status = sp.get("status");
  const sort = sp.get("sort");
  const page = Number.parseInt(sp.get("page") || "1", 10);
  const limit = Number.parseInt(sp.get("limit") || "12", 10);

  return ok(
    await puckReusableService.list({
      kind: kind === "PAGE_TEMPLATE" || kind === "SAVED_SECTION" || kind === "GLOBAL_SECTION" ? kind : undefined,
      status: status === "DRAFT" || status === "PUBLISHED" || status === "ARCHIVED" || status === "ALL" ? status : undefined,
      category: sp.get("category") || undefined,
      q: sp.get("q") || undefined,
      sort: sort === "updated_asc" || sort === "title_asc" || sort === "usage_desc" ? sort : "updated_desc",
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 12,
    }),
  );
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  const input = createSchema.parse(await req.json());
  return created(await puckReusableService.create(actor, input));
});

