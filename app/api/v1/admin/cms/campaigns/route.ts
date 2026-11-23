import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const params = req.nextUrl.searchParams;
  return ok(await campaignsService.list({
    page: Number.parseInt(params.get("page") || "1", 10),
    limit: Number.parseInt(params.get("limit") || "12", 10),
    search: params.get("search") || undefined,
    campaignType: (params.get("type") || undefined) as never,
    effectiveStatus: params.get("status") || undefined,
    startDate: params.get("startDate") || undefined,
    endDate: params.get("endDate") || undefined,
  }));
});

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  const body = await req.json();
  const campaign = await campaignsService.create(actor, {
    slug: body.slug,
    payload: body.payload,
    changeSummary: body.changeSummary,
  });
  if (!body.publish) return created(campaign);
  await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
  return created(await campaignsService.publish(actor, campaign.id));
});
