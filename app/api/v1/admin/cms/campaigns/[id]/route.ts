import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignsService } from "@/services/campaigns.service";

export const GET = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  return ok(await campaignsService.get((await params).id));
});

export const PUT = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  return ok(await campaignsService.update(actor, (await params).id, body));
});

export const DELETE = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const campaign = await campaignsService.get((await params).id);
  // Archive through the shared CMS service endpoint semantics is deliberately
  // kept out of the campaign service until campaigns need a dedicated restore UI.
  const { cmsService } = await import("@/services/cms.service");
  return ok(await cmsService.archiveContent(actor, campaign.id));
});
