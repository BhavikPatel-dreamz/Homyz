import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { informationPublicService } from "@/services/information-public.service";
import { InformationAudience } from "@/generated/prisma/enums";

export const GET = apiHandler(async (request) => {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const locale = request.nextUrl.searchParams.get("locale")?.slice(0, 12) || "en";
  const audienceValue = request.nextUrl.searchParams.get("audience");
  const audience = audienceValue && Object.values(InformationAudience).includes(audienceValue as InformationAudience) ? audienceValue as InformationAudience : undefined;
  return ok({ items: await informationPublicService.searchPublished(query, locale, audience) });
});
