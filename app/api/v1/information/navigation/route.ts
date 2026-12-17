import { InformationAudience, InformationNavigationPlacement } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { informationPublicService } from "@/services/information-public.service";

// Public navigation is intentionally limited to independently published
// assignments and independently published targets. Draft review items cannot
// leak through this endpoint.
export const GET = apiHandler(async (req) => {
  const placement = req.nextUrl.searchParams.get("placement") as InformationNavigationPlacement | null;
  const audience = req.nextUrl.searchParams.get("audience") as InformationAudience | null;
  const locale = req.nextUrl.searchParams.get("locale") || "en";
  if (!placement || !Object.values(InformationNavigationPlacement).includes(placement)) {
    return ok([]);
  }
  const data = await informationPublicService.listPublishedNavigation(
    placement,
    locale,
    audience && Object.values(InformationAudience).includes(audience) ? audience : undefined,
  );
  const response = ok(data);
  response.headers.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
  return response;
});
