import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPuckLocalizationService } from "@/services/information-puck-localization.service";
import { SUPPORTED_LOCALES } from "@/lib/i18n/config";

const schema = z.object({ action: z.enum(["generate", "submit_review", "request_changes", "publish", "unpublish"]), locale: z.enum(SUPPORTED_LOCALES.map((locale) => locale.code).filter((locale) => locale !== "en") as ["es", "fr", "de", "hi", "ar"]) });

export const POST = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const { documentId } = await params;
  const { action, locale } = schema.parse(await req.json());
  const actor = await requireApiPermission(req, action === "publish" ? PERMISSIONS.CMS_PUBLISH : action === "unpublish" ? PERMISSIONS.CMS_UNPUBLISH : PERMISSIONS.CMS_EDIT);
  if (action === "generate") return ok(await informationPuckLocalizationService.generateTranslation(documentId, locale, actor.id));
  return ok(await informationPuckLocalizationService.transitionTranslation(documentId, locale, action));
});
