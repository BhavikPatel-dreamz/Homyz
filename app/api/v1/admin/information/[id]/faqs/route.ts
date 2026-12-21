import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const { sourceFaqId } = z.object({ sourceFaqId: z.string().cuid() }).parse(await req.json());
  return ok(await informationAdminService.attachFaqToDraft(actor, id, sourceFaqId));
});

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const { faqId } = z.object({ faqId: z.string().cuid() }).parse(await req.json());
  return ok(await informationAdminService.removeFaqFromDraft(actor, id, faqId));
});
