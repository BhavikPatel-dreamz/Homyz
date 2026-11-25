import { nanoid } from "nanoid";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import {
  isCampaignPresentationTemplate,
  type HomepageSectionsConfiguration,
  parseHomepageSectionsConfiguration,
  validateHomepageSectionsConfiguration,
} from "@/lib/cms/section-registry";
import { invalidateHomepagePropertySectionsCache } from "@/lib/cms/cache";
import { CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import { financialCampaignDiscountsEnabled } from "@/services/campaign-discount.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { getCampaignEffectiveStatus, type HostParticipationRecord, validateCampaignPayload } from "@/lib/cms/campaign-registry";

export const HOMEPAGE_PROPERTY_SECTIONS_KEY = "homepage-property-sections";

type HomepageRecord = {
  id: string;
  title: string;
  draftRevisionId: string | null;
  publishedRevisionId: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  CmsHomepageRevision: Array<{
    id: string;
    revisionNumber: number;
    configuration: unknown;
    createdAt: Date;
  }>;
};

function parseConfiguration(value: unknown): HomepageSectionsConfiguration {
  return parseHomepageSectionsConfiguration(value);
}

/**
 * Homepage placements only keep presentation settings. Campaign selection,
 * audience, schedule and listing rules remain authoritative in the published
 * campaign revision.
 */
async function validateCampaignPlacements(
  configuration: HomepageSectionsConfiguration,
  options: { publishing: boolean },
) {
  const placements = configuration.sections.flatMap((section, index) =>
    isCampaignPresentationTemplate(section.templateId) ? [{ section, index }] : [],
  );
  const seen = new Set<string>();

  for (const { section, index } of placements) {
    const path = `configuration.sections.${index}`;
    const invalidPlacement = (message: string) => AppError.validation(message, [{ path, message }]);
    const duplicateKey = `${section.campaignId}:${section.templateId}`;
    if (seen.has(duplicateKey)) {
      throw invalidPlacement("This campaign already has a placement using the selected presentation style.");
    }
    seen.add(duplicateKey);

    const campaign = await prisma.cmsContent.findUnique({
      where: { id: section.campaignId },
      include: { publication: { include: { version: true } } },
    });
    if (!campaign || campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw invalidPlacement("The selected campaign no longer exists.");
    }

    const payloadSource = options.publishing
      ? campaign.publication?.version.payload
      : campaign.publication?.version.payload;
    if (!payloadSource) {
      if (options.publishing) throw invalidPlacement("Publish the campaign before publishing its homepage placement.");
      continue;
    }

    const payload = validateCampaignPayload(payloadSource, { isDraft: !options.publishing });
    if (!options.publishing) continue;

    const metadata = campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
      ? campaign.metadata as Record<string, unknown>
      : {};
    const status = getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (campaign.status !== CmsContentStatus.PUBLISHED || status !== "ACTIVE") {
      throw invalidPlacement("Only active published campaigns can be published on the homepage.");
    }
    if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) {
      throw invalidPlacement("Financial campaign placements are disabled until financial activation is verified.");
    }
    if (!payload.coverImageUrl.trim()) {
      throw invalidPlacement("Campaign homepage placements require the campaign cover image.");
    }
    if ((section.templateId === "CAMPAIGN_HERO" || section.templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL") && !payload.publicHeading.trim()) {
      throw invalidPlacement("Campaign Hero Banner requires public campaign content.");
    }
    if (section.templateId === "CAMPAIGN_DESTINATION_SPOTLIGHT" && (
      payload.cta.targetType !== "DESTINATION" || !payload.cta.targetReference.trim()
    )) {
      throw invalidPlacement("Destination Spotlight requires the campaign's canonical destination CTA.");
    }
    if (section.templateId === "CAMPAIGN_PROPERTY_CAROUSEL" || section.templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL") {
      const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
        ? metadata.hostParticipations as Record<string, HostParticipationRecord>
        : {};
      const eligible = await campaignEligibilityService.resolveCampaignProperties({
        campaignPayload: payload,
        hostParticipations,
        campaignId: campaign.id,
        publishedVersionId: campaign.publication?.version.id ?? null,
        publicOnly: true,
        limit: 1,
      });
      if (!eligible.total) {
        const { summary } = eligible;
        const reason = summary.totalMatching === 0
          ? "The campaign does not currently select any listings."
          : summary.eligiblePropertiesCount === 0
          ? "Its selected listings are not published and active."
          : summary.awaitingHostCount > 0
          ? `${summary.awaitingHostCount} selected listing${summary.awaitingHostCount === 1 ? " is" : "s are"} awaiting host participation authorization.`
          : summary.hostDeclinedCount > 0
          ? `${summary.hostDeclinedCount} selected listing${summary.hostDeclinedCount === 1 ? " has" : "s have"} declined host participation.`
          : "No selected listing is financially ready for this campaign.";
        throw invalidPlacement(`Campaign Property Carousel requires at least one eligible published property. ${reason}`);
      }
    }
  }
}

function summarize(homepage: HomepageRecord | null) {
  if (!homepage) {
    return {
      exists: false,
      status: "UNCONFIGURED" as const,
      draftConfiguration: { sections: [] },
      publishedConfiguration: null,
      draftRevisionNumber: null,
      publishedRevisionNumber: null,
      publishedAt: null,
    };
  }

  const draft = homepage.CmsHomepageRevision.find((revision) => revision.id === homepage.draftRevisionId) || null;
  const published = homepage.CmsHomepageRevision.find((revision) => revision.id === homepage.publishedRevisionId) || null;
  return {
    exists: true,
    status: published ? "PUBLISHED" as const : "DRAFT" as const,
    draftConfiguration: parseConfiguration(draft?.configuration || published?.configuration || { sections: [] }),
    publishedConfiguration: published ? parseConfiguration(published.configuration) : null,
    draftRevisionNumber: draft?.revisionNumber ?? null,
    publishedRevisionNumber: published?.revisionNumber ?? null,
    publishedAt: homepage.publishedAt,
  };
}

async function findHomepage() {
  return prisma.cmsHomepage.findUnique({
    where: { key: HOMEPAGE_PROPERTY_SECTIONS_KEY },
    include: {
      CmsHomepageRevision: {
        orderBy: { revisionNumber: "desc" },
      },
    },
  }) as Promise<HomepageRecord | null>;
}

async function createRevision(params: {
  actor: AuthUser;
  configuration: HomepageSectionsConfiguration;
  changeSummary?: string;
  publish: boolean;
  expectedRevisionNumber?: number;
}) {
  await validateCampaignPlacements(params.configuration, { publishing: params.publish });
  const homepage = await findHomepage();
  const currentRevisionNumber = homepage?.CmsHomepageRevision[0]?.revisionNumber ?? 0;
  if (
    typeof params.expectedRevisionNumber === "number" &&
    params.expectedRevisionNumber !== currentRevisionNumber
  ) {
    throw new Error("This homepage configuration has changed. Refresh and try again.");
  }

  const now = new Date();
  const homepageId = homepage?.id || `cms_home_${nanoid(18)}`;
  const revisionId = `cms_home_rev_${nanoid(18)}`;
  const revisionNumber = currentRevisionNumber + 1;

  await prisma.$transaction(async (tx) => {
    if (!homepage) {
      await tx.cmsHomepage.create({
        data: {
          id: homepageId,
          key: HOMEPAGE_PROPERTY_SECTIONS_KEY,
          title: "Homepage property sections",
          createdById: params.actor.id,
          updatedById: params.actor.id,
          updatedAt: now,
        },
      });
    }

    await tx.cmsHomepageRevision.create({
      data: {
        id: revisionId,
        homepageId,
        revisionNumber,
        configuration: params.configuration as unknown as import("@prisma/client/runtime/client").InputJsonValue,
        changeSummary: params.changeSummary || (params.publish ? "Published homepage section changes" : "Saved homepage section draft"),
        createdById: params.actor.id,
      },
    });

    await tx.cmsHomepage.update({
      where: { id: homepageId },
      data: {
        draftRevisionId: revisionId,
        updatedById: params.actor.id,
        updatedAt: now,
        ...(params.publish
          ? {
              publishedRevisionId: revisionId,
              publishedById: params.actor.id,
              publishedAt: now,
            }
          : {}),
      },
    });
  });

  if (params.publish) await invalidateHomepagePropertySectionsCache();
  return summarize(await findHomepage());
}

class HomepageSectionsService {
  async getAdminState() {
    return summarize(await findHomepage());
  }

  async getPublishedConfiguration(): Promise<HomepageSectionsConfiguration | null> {
    const homepage = await findHomepage();
    const published = homepage?.CmsHomepageRevision.find((revision) => revision.id === homepage.publishedRevisionId);
    return published ? parseConfiguration(published.configuration) : null;
  }

  async saveDraft(
    actor: AuthUser,
    configurationInput: unknown,
    options: { changeSummary?: string; expectedRevisionNumber?: number } = {},
  ) {
    return createRevision({
      actor,
      configuration: validateHomepageSectionsConfiguration(configurationInput),
      changeSummary: options.changeSummary,
      expectedRevisionNumber: options.expectedRevisionNumber,
      publish: false,
    });
  }

  async publish(
    actor: AuthUser,
    configurationInput: unknown,
    options: { changeSummary?: string; expectedRevisionNumber?: number } = {},
  ) {
    return createRevision({
      actor,
      configuration: validateHomepageSectionsConfiguration(configurationInput),
      changeSummary: options.changeSummary,
      expectedRevisionNumber: options.expectedRevisionNumber,
      publish: true,
    });
  }

  async unpublish(actor: AuthUser) {
    const homepage = await findHomepage();
    if (!homepage?.publishedRevisionId) throw new Error("Homepage property sections are not published.");
    await prisma.cmsHomepage.update({
      where: { id: homepage.id },
      data: {
        publishedRevisionId: null,
        publishedAt: null,
        publishedById: null,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    });
    await invalidateHomepagePropertySectionsCache();
    return summarize(await findHomepage());
  }
}

export const homepageSectionsService = new HomepageSectionsService();
