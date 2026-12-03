import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { campaignPublicService } from "@/services/campaign-public.service";

/**
 * Public campaign results are resolved per listing request, where audience and
 * listing eligibility can be evaluated safely.  This legacy collection route
 * must not expose unpublished campaign records or activate discounts.
 */
export const GET = apiHandler(async () => {
  return ok(await campaignPublicService.listPublicCampaigns());
});
