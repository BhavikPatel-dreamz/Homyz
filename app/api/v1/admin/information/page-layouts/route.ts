import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { SAMPLE_TEMPLATE_IDS } from "@/components/page-builder/config/sample-templates";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

const createSchema = z.object({
  title: z.string().min(1).max(200),
  templateId: z.enum(SAMPLE_TEMPLATE_IDS),
  data: z.unknown(),
  checkpoint: z.boolean().optional().default(false),
});

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const query = req.nextUrl.searchParams.get("query") || undefined;
  return ok(await informationPageLayoutService.list({ query }));
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const input = createSchema.parse(await req.json());
  return created(await informationPageLayoutService.create(actor.id, input));
});
