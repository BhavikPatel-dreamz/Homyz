import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  homepageSectionsService,
  type CampaignPlacementInput,
} from "@/services/homepage-sections.service";

async function requireCampaign(campaignId: string) {
  const campaign = await prisma.cmsContent.findUnique({
    where: { id: campaignId },
    select: { id: true, type: true },
  });
  if (!campaign || campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
    throw AppError.notFound("Campaign not found.");
  }
}

// GET lists the placement drafts/publication states for one campaign.
export const GET = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  await requireCampaign(id);
  return ok(await homepageSectionsService.getCampaignPlacementState(id));
});

// POST saves or publishes only this campaign placement. It never invokes the
// whole-homepage publish endpoint, so unrelated section drafts stay drafts.
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  await requireCampaign(id);
  const body = await req.json();
  const input = body.placement as CampaignPlacementInput | undefined;
  if (!input || typeof input !== "object") throw AppError.validation("Campaign placement configuration is required.");
  const expectedRevisionNumber = typeof body.expectedRevisionNumber === "number"
    ? body.expectedRevisionNumber
    : undefined;

  if (body.action === "PUBLISH") {
    await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
    return ok(await homepageSectionsService.publishCampaignPlacement(actor, id, input, { expectedRevisionNumber }));
  }
  if (body.action === "SAVE_DRAFT") {
    return ok(await homepageSectionsService.saveCampaignPlacementDraft(actor, id, input, { expectedRevisionNumber }));
  }
  throw AppError.validation("Placement action must be SAVE_DRAFT or PUBLISH.");
});
