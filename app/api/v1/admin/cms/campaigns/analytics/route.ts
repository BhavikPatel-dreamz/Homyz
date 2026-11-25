import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignAnalyticsService } from "@/services/campaign-analytics.service";

export const dynamic = "force-dynamic";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const query = req.nextUrl.searchParams;
  return ok(await campaignAnalyticsService.getDashboard({
    campaignId: query.get("campaignId"),
    campaignType: query.get("campaignType") as "MARKETING" | "AUTOMATIC_DISCOUNT" | "COUPON" | "ALL" | null,
    from: query.get("from"),
    to: query.get("to"),
  }));
});
