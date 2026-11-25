import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

// GET /api/v1/admin/cms/campaigns
export const GET = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const searchParams = req.nextUrl.searchParams;

  const result = await campaignsService.listCampaigns(actor, {
    page: searchParams.get("page") ? Number(searchParams.get("page")) : 1,
    limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : 10,
    search: searchParams.get("search") || undefined,
    campaignType: searchParams.get("type") || undefined,
    status: searchParams.get("status") || undefined,
    startDate: searchParams.get("startDate") || undefined,
    endDate: searchParams.get("endDate") || undefined,
  });

  return ok(result);
});

// POST /api/v1/admin/cms/campaigns (create draft)
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  const body = await req.json();
  const payload = body?.payload ?? body;
  const campaign = await campaignsService.createCampaignDraft(actor, payload);
  return created(campaign);
});

