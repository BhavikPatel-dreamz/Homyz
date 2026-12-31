import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPuckLocalizationService } from "@/services/information-puck-localization.service";
import { SUPPORTED_LOCALES } from "@/lib/i18n/config";

const saveSchema = z.object({ locale: z.enum(SUPPORTED_LOCALES.map((locale) => locale.code).filter((locale) => locale !== "en") as ["es", "fr", "de", "hi", "ar"]), data: z.unknown() });

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  const locale = req.nextUrl.searchParams.get("locale") ?? "en";
  return ok(await informationPuckLocalizationService.getDraft(documentId, locale));
});

export const PUT = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { documentId } = await params;
  const input = saveSchema.parse(await req.json());
  return ok(await informationPuckLocalizationService.saveDraft(documentId, input.locale, input.data, actor.id));
});
