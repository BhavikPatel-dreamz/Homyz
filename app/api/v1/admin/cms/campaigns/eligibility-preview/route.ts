import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { validateCampaignPayload, type HostParticipationRecord } from "@/lib/cms/campaign-registry";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// POST /api/v1/admin/cms/campaigns/eligibility-preview
export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const body = await req.json();
  const campaignId = body.campaignId as string | undefined;

  let hostParticipations: Record<string, HostParticipationRecord> = {};
  let publishedVersionId: string | null = null;
  if (campaignId) {
    const content = await prisma.cmsContent.findUnique({
      where: { id: campaignId },
      select: { metadata: true, publication: { select: { versionId: true } } },
    });
    const meta = (content?.metadata && typeof content.metadata === "object"
      ? content.metadata
      : {}) as Record<string, unknown>;
    hostParticipations = (meta.hostParticipations || {}) as Record<string, HostParticipationRecord>;
    publishedVersionId = content?.publication?.versionId ?? null;
  }

  // Parse payload using loose validation or full schema
  const payload = validateCampaignPayload(body.payload || body, { isDraft: true });

  const result = await campaignEligibilityService.resolveCampaignProperties({
    campaignPayload: payload,
    hostParticipations,
    campaignId,
    publishedVersionId,
    page: 1,
    limit: 10,
    publicOnly: false,
  });

  return ok({
    summary: result.summary,
    properties: result.properties,
  });
});
