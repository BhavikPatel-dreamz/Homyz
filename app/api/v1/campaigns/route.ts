import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { campaignsService } from "@/services/campaigns.service";

/** Public metadata only. This route never activates discounts or pricing. */
export const GET = apiHandler(async () => ok(await campaignsService.listPublic()));
