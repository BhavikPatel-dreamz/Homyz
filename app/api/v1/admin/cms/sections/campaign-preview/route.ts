import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { validateCampaignPayload, type HostParticipationRecord } from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

// Preview uses the same campaign eligibility service as public rendering. It
// intentionally accepts no independent filters or listing IDs.
export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const body = await req.json();
  const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";
  if (!campaignId) throw new Error("Campaign ID is required.");

  const campaign = await prisma.cmsContent.findUnique({
    where: { id: campaignId },
    include: { publication: { include: { version: true } }, versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
  });
  if (!campaign || campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) throw new Error("Campaign not found.");
  // Admin preview must describe the latest editable campaign revision. Public
  // rendering intentionally remains pinned to the published revision.
  const latestRevision = campaign.versions[0] ?? null;
  const previewingDraft = Boolean(latestRevision && latestRevision.id !== campaign.publication?.version.id);
  const payloadSource = previewingDraft
    ? latestRevision?.payload
    : campaign.publication?.version.payload ?? latestRevision?.payload;
  if (!payloadSource) throw new Error("Campaign has no content to preview.");
  const payload = validateCampaignPayload(payloadSource, { isDraft: previewingDraft || campaign.publication === null });
  const metadata = campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
    ? campaign.metadata as Record<string, unknown>
    : {};
  const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
    ? metadata.hostParticipations as Record<string, HostParticipationRecord>
    : {};
  const eligible = await campaignEligibilityService.resolveCampaignProperties({
    campaignPayload: payload,
    hostParticipations,
    campaignId: campaign.id,
    publishedVersionId: campaign.publication?.version.id ?? null,
    publicOnly: true,
    limit: Math.min(50, Math.max(1, Number(body.maxProperties) || 12)),
  });

  return ok({
    campaign: {
      id: campaign.id,
      heading: payload.publicHeading,
      subtitle: payload.subtitle,
      coverImageUrl: payload.coverImageUrl,
      coverImageAlt: payload.coverImageAlt,
      promotionalLabel: payload.promotionalLabel,
    },
    properties: eligible.properties,
    total: eligible.total,
  });
});
