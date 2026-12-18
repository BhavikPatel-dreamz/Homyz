import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { InformationAudience } from "@/generated/prisma/enums";
import { informationPublicService } from "@/services/information-public.service";

export const GET = apiHandler(async (request) => {
  const params = request.nextUrl.searchParams;
  const locale = params.get("locale")?.slice(0, 12) || "en";
  const audienceValue = params.get("audience");
  const audience = audienceValue === InformationAudience.GUEST || audienceValue === InformationAudience.HOST
    ? audienceValue : undefined;
  const [categories, articles] = await Promise.all([
    informationPublicService.listPublishedCategories(locale, audience, params.get("rootOnly") !== "false"),
    params.get("includeArticles") === "true" ? informationPublicService.listPublishedArticles(locale, audience) : Promise.resolve([]),
  ]);
  return ok({ categories, articles });
});
