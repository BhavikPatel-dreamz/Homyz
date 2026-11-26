import { nanoid } from "nanoid";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import {
  type CampaignDisplayMetadata,
  isCampaignPresentationTemplate,
  resolveHomepagePositionOptionLabel,
  type CampaignSectionTemplateId,
  type HomepageSectionsConfiguration,
  type SectionConfig,
  parseHomepageSectionsConfiguration,
  validateHomepageSectionsConfiguration,
} from "@/lib/cms/section-registry";
import { invalidateHomepagePropertySectionsCache } from "@/lib/cms/cache";
import { CmsContentStatus, CmsContentTypeEnum, ListingStatus, ReviewDirection, ReviewStatus } from "@/generated/prisma/enums";
import { financialCampaignDiscountsEnabled } from "@/services/campaign-discount.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { getCampaignEffectiveStatus, type HostParticipationRecord, validateCampaignPayload } from "@/lib/cms/campaign-registry";
import { extractCmsStaticPageSlug, isAllowedInternalRoute, isMarketingSectionTemplate } from "@/lib/cms/marketing-sections";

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
  options: {
    publishing: boolean;
    /** Existing public placements are preserved while lifecycle availability changes. */
    previousPublishedConfiguration?: HomepageSectionsConfiguration | null;
    /** When scoped to one campaign placement publish, validate activation eligibility only for that campaign. */
    scopedCampaignId?: string;
  },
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

    const previousPlacement = options.previousPublishedConfiguration?.sections.find((candidate) =>
      isCampaignPresentationTemplate(candidate.templateId)
      && candidate.templateId === section.templateId
      && candidate.campaignId === section.campaignId
      && ((candidate.id || candidate.sectionKey) === (section.id || section.sectionKey)),
    );
    const isExistingPublishedPlacement = Boolean(previousPlacement);
    // Strict activation validation only applies when publishing a visible
    // placement directly from Promotions & Campaigns for `scopedCampaignId`.
    // Publishing unrelated Homepage Sections must never be blocked by paused,
    // unpublished, expired, or awaiting-eligibility campaigns; the public
    // homepage resolver automatically suppresses them while keeping config.
    const requiresActivationValidation = Boolean(
      options.publishing
      && options.scopedCampaignId
      && section.campaignId === options.scopedCampaignId
      && section.isVisible,
    );

    const campaign = await prisma.cmsContent.findUnique({
      where: { id: section.campaignId },
      include: { publication: { include: { version: true } } },
    });
    if (!campaign || campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      if (!isExistingPublishedPlacement) {
        throw invalidPlacement("The selected campaign no longer exists.");
      }
      // Keep archived/deleted legacy references intact so they cannot block
      // unrelated homepage changes. They are never public-rendered.
      continue;
    }

    const payloadSource = campaign.publication?.version.payload;
    if (!payloadSource) {
      if (requiresActivationValidation) throw invalidPlacement("Publish the campaign before publishing its homepage placement.");
      continue;
    }

    let payload: ReturnType<typeof validateCampaignPayload>;
    try {
      payload = validateCampaignPayload(payloadSource, { isDraft: !options.publishing });
    } catch (error) {
      if (!requiresActivationValidation) {
        // An archived/paused/legacy campaign in the layout must not block
        // publishing unrelated homepage sections.
        continue;
      }
      throw error;
    }
    if (!options.publishing) continue;

    // Disabled rows and non-scoped Homepage Sections rows retain their saved
    // configuration; only explicit campaign placement activation checks below.
    if (!requiresActivationValidation) continue;

    const metadata = campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
      ? campaign.metadata as Record<string, unknown>
      : {};
    const status = getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (campaign.status !== CmsContentStatus.PUBLISHED || (status !== "ACTIVE" && status !== "SCHEDULED")) {
      throw invalidPlacement("Only active or scheduled published campaigns can be published on the homepage.");
    }
    if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) {
      throw invalidPlacement("Financial campaign placements are disabled until financial activation is verified.");
    }
    if (!payload.coverImageUrl.trim()) {
      throw invalidPlacement("Campaign homepage placements require the campaign cover image.");
    }
    // The public homepage serves anonymous visitors only. Campaigns targeting
    // a specific audience will not be shown on the homepage and the placement
    // would never be visible to guests.
    if (payload.audience.audienceType !== "ALL") {
      throw invalidPlacement(
        `This campaign targets ${payload.audience.audienceType.toLowerCase().replace("_", " ")} only. The public homepage serves all visitors. Change the campaign audience to All Guests before publishing a homepage placement.`,
      );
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
      revisionNumber: null,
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
    revisionNumber: homepage.CmsHomepageRevision[0]?.revisionNumber ?? null,
    publishedAt: homepage.publishedAt,
  };
}

export type CampaignPlacementAvailabilityStatus =
  | "VISIBLE"
  | "MANUALLY_HIDDEN"
  | "CAMPAIGN_PAUSED"
  | "CAMPAIGN_UNPUBLISHED"
  | "CAMPAIGN_EXPIRED"
  | "CAMPAIGN_SCHEDULED"
  | "AWAITING_ELIGIBILITY"
  | "AUDIENCE_RESTRICTED";

export type CampaignPlacementAvailability = {
  status: CampaignPlacementAvailabilityStatus;
  message?: string;
};

type LoadedCampaignRecord = {
  id: string;
  title: string;
  status: CmsContentStatus;
  metadata: unknown;
  publication: { version: { id: string; payload: unknown } } | null;
  versions: Array<{ payload: unknown }>;
};

async function loadReferencedCampaignsMap(sections: SectionConfig[]): Promise<Map<string, LoadedCampaignRecord>> {
  const campaignIds = [
    ...new Set(
      sections
        .filter((section) => isCampaignPresentationTemplate(section.templateId) && Boolean(section.campaignId))
        .map((section) => section.campaignId!),
    ),
  ];
  if (!campaignIds.length) return new Map();

  const campaigns = await prisma.cmsContent.findMany({
    where: { id: { in: campaignIds }, type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN },
    select: {
      id: true,
      title: true,
      status: true,
      metadata: true,
      publication: { select: { version: { select: { id: true, payload: true } } } },
      versions: { orderBy: { versionNumber: "desc" }, take: 1, select: { payload: true } },
    },
  });
  return new Map(campaigns.map((campaign) => [campaign.id, campaign as LoadedCampaignRecord]));
}

function buildCampaignDisplayMetadata(
  campaignsById: Map<string, LoadedCampaignRecord>,
): Record<string, CampaignDisplayMetadata> {
  const result: Record<string, CampaignDisplayMetadata> = {};
  for (const [id, campaign] of campaignsById) {
    const rawPayload = campaign.publication?.version?.payload ?? campaign.versions?.[0]?.payload;
    let campaignName: string | null = null;
    let publicHeading: string | null = null;
    if (rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload)) {
      const record = rawPayload as Record<string, unknown>;
      if (typeof record.campaignName === "string" && record.campaignName.trim()) {
        campaignName = record.campaignName.trim();
      }
      if (typeof record.publicHeading === "string" && record.publicHeading.trim()) {
        publicHeading = record.publicHeading.trim();
      }
    }
    result[id] = {
      campaignId: id,
      campaignName: campaignName || campaign.title?.trim() || null,
      publicHeading,
      publicationStatus: campaign.status,
    };
  }
  return result;
}

async function getCampaignPlacementAvailability(
  configuration: HomepageSectionsConfiguration,
  preloadedCampaigns?: Map<string, LoadedCampaignRecord>,
): Promise<Record<string, CampaignPlacementAvailability>> {
  const placements = configuration.sections.filter((section) =>
    isCampaignPresentationTemplate(section.templateId) && Boolean(section.campaignId),
  );
  if (!placements.length) return {};

  const campaignsById = preloadedCampaigns || await loadReferencedCampaignsMap(placements);
  const propertyEligibility = new Map<string, Promise<boolean>>();

  const isPropertyPlacement = (templateId: string) =>
    templateId === "CAMPAIGN_PROPERTY_CAROUSEL" || templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";

  const availability = await Promise.all(placements.map(async (section) => {
    const key = section.id || section.sectionKey;
    if (!section.isVisible) {
      return [key, { status: "MANUALLY_HIDDEN" as const, message: "This section is hidden by an administrator." }];
    }
    const campaign = campaignsById.get(section.campaignId!);
    const version = campaign?.publication?.version;
    if (!campaign || !version || campaign.status !== CmsContentStatus.PUBLISHED) {
      return [key, { status: "CAMPAIGN_UNPUBLISHED" as const, message: "This section is automatically hidden because its associated campaign is unpublished or archived." }];
    }
    let payload: ReturnType<typeof validateCampaignPayload>;
    try {
      payload = validateCampaignPayload(version.payload);
    } catch {
      return [key, { status: "CAMPAIGN_UNPUBLISHED" as const, message: "This section is automatically hidden because its associated campaign is unavailable." }];
    }
    const metadata = campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
      ? campaign.metadata as Record<string, unknown>
      : {};
    const lifecycle = getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (lifecycle === "PAUSED") {
      return [key, { status: "CAMPAIGN_PAUSED" as const, message: "This section is automatically hidden because its associated campaign is paused." }];
    }
    if (lifecycle === "EXPIRED") {
      return [key, { status: "CAMPAIGN_EXPIRED" as const, message: "This section is automatically hidden because its associated campaign has expired." }];
    }
    if (lifecycle === "SCHEDULED") {
      return [key, { status: "CAMPAIGN_SCHEDULED" as const, message: "This section will appear automatically when its campaign starts." }];
    }
    if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) {
      return [key, { status: "AWAITING_ELIGIBILITY" as const, message: "This section is automatically hidden until its financial campaign is eligible." }];
    }
    // The public homepage serves anonymous visitors only. Campaigns targeting
    // a specific audience (registered guests, new guests, returning guests, etc.)
    // are excluded from the shared homepage payload by the public renderer.
    if (payload.audience.audienceType !== "ALL") {
      return [key, { status: "AUDIENCE_RESTRICTED" as const, message: `This placement is hidden because the campaign targets ${payload.audience.audienceType.toLowerCase().replace("_", " ")} only. The public homepage serves all visitors. Change the campaign audience to All Guests to display it here.` }];
    }
    if (!payload.coverImageUrl.trim()) {
      return [key, { status: "AWAITING_ELIGIBILITY" as const, message: "This section is automatically hidden because the campaign has no cover image." }];
    }
    if (section.templateId === "CAMPAIGN_DESTINATION_SPOTLIGHT" && (
      payload.cta.targetType !== "DESTINATION" || !payload.cta.targetReference.trim()
    )) {
      return [key, { status: "AWAITING_ELIGIBILITY" as const, message: "This section is automatically hidden because Destination Spotlight requires a published Destination CTA on the campaign." }];
    }
    if (isPropertyPlacement(section.templateId)) {
      const eligibilityKey = campaign.id;
      if (!propertyEligibility.has(eligibilityKey)) {
        const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
          ? metadata.hostParticipations as Record<string, HostParticipationRecord>
          : {};
        propertyEligibility.set(eligibilityKey, campaignEligibilityService.resolveCampaignProperties({
          campaignPayload: payload,
          hostParticipations,
          campaignId: campaign.id,
          publishedVersionId: version.id,
          publicOnly: true,
          limit: 1,
        }).then((result) => result.total > 0).catch(() => false));
      }
      const eligibleProperties = await propertyEligibility.get(eligibilityKey)!;
      if (!eligibleProperties) {
        return [key, { status: "AWAITING_ELIGIBILITY" as const, message: "This section is automatically hidden until campaign properties are eligible." }];
      }
    }
    return [key, { status: "VISIBLE" as const }];
  }));
  return Object.fromEntries(availability);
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

async function commitHomepageRevisions(params: {
  actor: AuthUser;
  homepage: HomepageRecord | null;
  draftConfiguration?: HomepageSectionsConfiguration;
  publishedConfiguration?: HomepageSectionsConfiguration;
  changeSummary: string;
  expectedRevisionNumber?: number;
  conflictMessage?: string;
  verifyPublishedPlacement?: { id: string; campaignId: string };
}): Promise<{
  homepageRecord: HomepageRecord | null;
  state: ReturnType<typeof summarize>;
}> {
  const {
    actor,
    homepage,
    draftConfiguration,
    publishedConfiguration,
    changeSummary,
    expectedRevisionNumber,
    conflictMessage = "This homepage configuration has changed. Refresh and try again.",
    verifyPublishedPlacement,
  } = params;
  const currentRevisionNumber = homepage?.CmsHomepageRevision[0]?.revisionNumber ?? 0;
  if (typeof expectedRevisionNumber === "number" && expectedRevisionNumber !== currentRevisionNumber) {
    throw AppError.conflict(conflictMessage);
  }
  if (!draftConfiguration && !publishedConfiguration) {
    const latest = await findHomepage();
    return { homepageRecord: latest, state: summarize(latest) };
  }

  const now = new Date();
  const homepageId = homepage?.id || `cms_home_${nanoid(18)}`;
  let committedPublishedRevisionId: string | undefined;

  await prisma.$transaction(async (tx) => {
    if (!homepage) {
      await tx.cmsHomepage.create({
        data: {
          id: homepageId,
          key: HOMEPAGE_PROPERTY_SECTIONS_KEY,
          title: "Homepage property sections",
          createdById: actor.id,
          updatedById: actor.id,
          updatedAt: now,
        },
      });
    }

    let revisionNumber = currentRevisionNumber;
    let draftRevisionId: string | undefined;
    let publishedRevisionId: string | undefined;
    if (draftConfiguration) {
      revisionNumber += 1;
      draftRevisionId = `cms_home_rev_${nanoid(18)}`;
      await tx.cmsHomepageRevision.create({
        data: {
          id: draftRevisionId,
          homepageId,
          revisionNumber,
          configuration: draftConfiguration as unknown as import("@prisma/client/runtime/client").InputJsonValue,
          changeSummary,
          createdById: actor.id,
        },
      });
    }
    if (publishedConfiguration) {
      revisionNumber += 1;
      publishedRevisionId = `cms_home_rev_${nanoid(18)}`;
      committedPublishedRevisionId = publishedRevisionId;
      await tx.cmsHomepageRevision.create({
        data: {
          id: publishedRevisionId,
          homepageId,
          revisionNumber,
          configuration: publishedConfiguration as unknown as import("@prisma/client/runtime/client").InputJsonValue,
          changeSummary,
          createdById: actor.id,
        },
      });
    }

    await tx.cmsHomepage.update({
      where: { id: homepageId },
      data: {
        ...(draftRevisionId ? { draftRevisionId } : {}),
        ...(publishedRevisionId ? { publishedRevisionId, publishedById: actor.id, publishedAt: now } : {}),
        updatedById: actor.id,
        updatedAt: now,
      },
    });
  });

  const committedHomepage = await findHomepage();
  const state = summarize(committedHomepage);

  if (committedPublishedRevisionId) {
    if (!committedHomepage || committedHomepage.publishedRevisionId !== committedPublishedRevisionId) {
      throw AppError.internal("Failed to verify the committed homepage published revision.");
    }
    if (verifyPublishedPlacement) {
      const persisted = state.publishedConfiguration?.sections.some(
        (section) =>
          (section.id || section.sectionKey) === verifyPublishedPlacement.id
          && section.campaignId === verifyPublishedPlacement.campaignId,
      );
      if (!persisted) {
        throw AppError.internal("Published homepage revision did not contain the expected campaign placement.");
      }
    }
    await invalidateHomepagePropertySectionsCache();
  }

  return { homepageRecord: committedHomepage, state };
}

async function validateMarketingSectionReferences(
  configuration: HomepageSectionsConfiguration,
  options: { strict: boolean },
) {
  if (!options.strict) return;

  const marketingSections = configuration.sections.filter((section) =>
    isMarketingSectionTemplate(section.templateId),
  );
  if (!marketingSections.length) return;

  const reviewIds = [
    ...new Set(
      marketingSections.flatMap((section) =>
        section.templateId === "MARKETING_TESTIMONIALS"
          ? (section.marketingConfig?.selectedReviews || []).map((r) => r.id)
          : [],
      ),
    ),
  ];
  if (reviewIds.length) {
    const approvedReviews = await prisma.review.findMany({
      where: {
        id: { in: reviewIds },
        status: ReviewStatus.PUBLISHED,
        direction: ReviewDirection.GUEST_TO_PROPERTY,
      },
      select: { id: true },
    });
    const approvedSet = new Set(approvedReviews.map((r) => r.id));
    const invalidId = reviewIds.find((id) => !approvedSet.has(id));
    if (invalidId) {
      throw AppError.validation("All selected testimonial reviews must be approved and published guest reviews.");
    }
  }

  const listingIds = [
    ...new Set(
      marketingSections.flatMap((section) => {
        const cta = section.marketingConfig?.cta;
        return cta?.enabled && cta.targetType === "PROPERTY" && cta.targetReference.trim()
          ? [cta.targetReference.trim()]
          : [];
      }),
    ),
  ];
  if (listingIds.length) {
    const activeListings = await prisma.listing.findMany({
      where: {
        id: { in: listingIds },
        published: true,
        status: ListingStatus.ACTIVE,
        isPaused: false,
        deletedAt: null,
      },
      select: { id: true },
    });
    const activeSet = new Set(activeListings.map((l) => l.id));
    if (listingIds.some((id) => !activeSet.has(id))) {
      throw AppError.validation("Marketing CTA destination references an unpublished or inactive listing.");
    }
  }

  const destinationRefs = [
    ...new Set(
      marketingSections.flatMap((section) => {
        const cta = section.marketingConfig?.cta;
        return cta?.enabled && cta.targetType === "DESTINATION" && cta.targetReference.trim()
          ? [cta.targetReference.trim()]
          : [];
      }),
    ),
  ];
  if (destinationRefs.length) {
    const activeDestinations = await prisma.destination.findMany({
      where: {
        isActive: true,
        OR: [{ id: { in: destinationRefs } }, { slug: { in: destinationRefs } }],
      },
      select: { id: true, slug: true },
    });
    const destSet = new Set(activeDestinations.flatMap((d) => [d.id, d.slug]));
    if (destinationRefs.some((ref) => !destSet.has(ref))) {
      throw AppError.validation("Marketing CTA destination references an unavailable destination.");
    }
  }
  const internalPaths = [
    ...new Set(
      marketingSections.flatMap((section) => {
        const cta = section.marketingConfig?.cta;
        return cta?.enabled && cta.targetType === "INTERNAL_PAGE" && cta.targetReference.trim()
          ? [cta.targetReference.trim()]
          : [];
      }),
    ),
  ];
  const candidateStaticSlugs = [
    ...new Set(
      internalPaths
        .map((path) => extractCmsStaticPageSlug(path))
        .filter((slug): slug is string => Boolean(slug)),
    ),
  ];
  const publishedStaticSlugs = candidateStaticSlugs.length
    ? (
        await prisma.cmsContent.findMany({
          where: {
            type: CmsContentTypeEnum.STATIC_PAGE,
            status: CmsContentStatus.PUBLISHED,
            slug: { in: candidateStaticSlugs },
          },
          select: { slug: true },
        })
      )
        .map((row) => row.slug)
        .filter((slug): slug is string => Boolean(slug))
    : [];

  for (const path of internalPaths) {
    if (!isAllowedInternalRoute(path, publishedStaticSlugs)) {
      throw AppError.validation(`Marketing CTA destination "${path}" is not an available internal Homyz page.`);
    }
  }
}

async function createRevision(params: {
  actor: AuthUser;
  configuration: HomepageSectionsConfiguration;
  changeSummary?: string;
  publish: boolean;
  expectedRevisionNumber?: number;
}) {
  const homepage = await findHomepage();
  const previousPublishedConfiguration = homepage?.CmsHomepageRevision.find(
    (revision) => revision.id === homepage?.publishedRevisionId,
  );
  await validateCampaignPlacements(params.configuration, {
    publishing: params.publish,
    previousPublishedConfiguration: previousPublishedConfiguration
      ? parseConfiguration(previousPublishedConfiguration.configuration)
      : null,
  });
  await validateMarketingSectionReferences(params.configuration, {
    strict: params.publish,
  });

  const { state } = await commitHomepageRevisions({
    actor: params.actor,
    homepage,
    draftConfiguration: params.configuration,
    publishedConfiguration: params.publish ? params.configuration : undefined,
    changeSummary: params.changeSummary || (params.publish ? "Published homepage section changes" : "Saved homepage section draft"),
    expectedRevisionNumber: params.expectedRevisionNumber,
  });

  return buildAdminHomepageResponse(state);
}

export type CampaignPlacementPosition = {
  mode: "TOP" | "BOTTOM" | "BEFORE" | "AFTER";
  referenceSectionId?: string | null;
};

export type CampaignPlacementInput = {
  id?: string;
  presentation: CampaignSectionTemplateId;
  title?: string;
  subtitle?: string;
  maxProperties?: number;
  isVisible: boolean;
  position?: CampaignPlacementPosition;
};

function normalizeSectionOrder(sections: SectionConfig[]): HomepageSectionsConfiguration {
  return validateHomepageSectionsConfiguration(
    { sections: sections.map((section, index) => ({ ...section, displayOrder: index })) },
    { isDraft: true },
  );
}

function sectionIdentity(section: Pick<SectionConfig, "id" | "sectionKey">): string {
  return section.id || section.sectionKey;
}

function movePlacement(
  sections: SectionConfig[],
  placement: SectionConfig,
  position?: CampaignPlacementPosition,
): SectionConfig[] {
  const placementIdentity = sectionIdentity(placement);
  const withoutPlacement = sections.filter((section) => sectionIdentity(section) !== placementIdentity);
  if (!position || position.mode === "BOTTOM") return [...withoutPlacement, placement];
  if (position.mode === "TOP") return [placement, ...withoutPlacement];

  const referenceIndex = withoutPlacement.findIndex((section) =>
    sectionIdentity(section) === position.referenceSectionId || section.sectionKey === position.referenceSectionId,
  );
  if (referenceIndex < 0) return [...withoutPlacement, placement];
  const insertIndex = position.mode === "BEFORE" ? referenceIndex : referenceIndex + 1;
  return [...withoutPlacement.slice(0, insertIndex), placement, ...withoutPlacement.slice(insertIndex)];
}

/**
 * When publishing a placement relative to a draft section that is not yet
 * published, map to the closest already-published neighbor so the published
 * position still reflects admin intent without publishing draft rows.
 */
function resolvePublishedPosition(
  position: CampaignPlacementPosition | undefined,
  draftSections: SectionConfig[],
  publishedSections: SectionConfig[],
): CampaignPlacementPosition | undefined {
  if (!position || (position.mode !== "BEFORE" && position.mode !== "AFTER") || !position.referenceSectionId) {
    return position;
  }
  const publishedIds = new Set(publishedSections.flatMap((s) => [sectionIdentity(s), s.sectionKey]));
  if (publishedIds.has(position.referenceSectionId)) {
    return position;
  }
  const draftIdx = draftSections.findIndex(
    (s) => sectionIdentity(s) === position.referenceSectionId || s.sectionKey === position.referenceSectionId,
  );
  if (draftIdx < 0) return position;
  if (position.mode === "AFTER") {
    for (let i = draftIdx - 1; i >= 0; i -= 1) {
      const candidateId = sectionIdentity(draftSections[i]);
      if (publishedIds.has(candidateId)) return { mode: "AFTER", referenceSectionId: candidateId };
    }
    return { mode: "TOP" };
  }
  for (let i = draftIdx + 1; i < draftSections.length; i += 1) {
    const candidateId = sectionIdentity(draftSections[i]);
    if (publishedIds.has(candidateId)) return { mode: "BEFORE", referenceSectionId: candidateId };
  }
  return { mode: "BOTTOM" };
}

function upsertCampaignPlacement(params: {
  configuration: HomepageSectionsConfiguration;
  campaignId: string;
  input: CampaignPlacementInput;
  allowCreateWithId?: boolean;
}) {
  const { configuration, campaignId, input, allowCreateWithId = false } = params;
  if (!isCampaignPresentationTemplate(input.presentation)) {
    throw AppError.validation("Choose one of the supported campaign presentation styles.");
  }
  const existing = input.id
    ? configuration.sections.find((section) => sectionIdentity(section) === input.id)
    : undefined;
  if (input.id && !existing && !allowCreateWithId) {
    throw AppError.notFound("Campaign homepage placement not found.");
  }
  if (existing && existing.campaignId !== campaignId) {
    throw AppError.forbidden("This homepage placement belongs to another campaign.");
  }
  const existingIdentity = existing ? sectionIdentity(existing) : undefined;
  if (configuration.sections.some((section) =>
    sectionIdentity(section) !== existingIdentity && section.campaignId === campaignId && section.templateId === input.presentation,
  )) {
    throw AppError.conflict("This campaign already has a placement with that presentation style.");
  }

  const supportsProperties = input.presentation === "CAMPAIGN_PROPERTY_CAROUSEL"
    || input.presentation === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
  const resolvedId = existing?.id || input.id || `campaign_placement_${nanoid(18)}`;
  const placement: SectionConfig = {
    ...(existing || {}),
    id: resolvedId,
    sectionKey: existing?.sectionKey || `campaign-${campaignId}-${input.presentation.toLowerCase()}-${nanoid(8)}`,
    templateId: input.presentation,
    campaignId,
    // Empty overrides deliberately fall back to the published campaign copy.
    title: input.title?.trim() || undefined,
    subtitle: input.subtitle?.trim() || undefined,
    displayOrder: existing?.displayOrder ?? configuration.sections.length,
    isVisible: input.isVisible,
    placement: "HOMEPAGE_PROPERTY_ROWS",
    desktopColumns: existing?.desktopColumns ?? 4,
    mobileScrollMode: existing?.mobileScrollMode ?? "SNAP_HORIZONTAL",
    isSystemManaged: existing?.isSystemManaged ?? false,
    ...(supportsProperties ? { maxProperties: Math.max(1, Math.min(50, input.maxProperties || existing?.maxProperties || 12)) } : { maxProperties: undefined }),
    // Campaign presentation always inherits selection/audience from the
    // campaign. Never carry generic property-row settings into this record.
    propertyQuery: undefined,
  };

  return {
    placement,
    configuration: normalizeSectionOrder(movePlacement(configuration.sections, placement, input.position)),
  };
}

function campaignPlacementsFor(
  campaignId: string,
  homepage: ReturnType<typeof summarize>,
) {
  const published = homepage.publishedConfiguration?.sections.filter((section) =>
    section.campaignId === campaignId && isCampaignPresentationTemplate(section.templateId),
  ) || [];
  const publishedIds = new Set(published.map((section) => section.id || section.sectionKey));
  // A generic Homepage Sections draft can predate an existing published
  // placement. Keep that public placement visible to the campaign manager
  // rather than incorrectly presenting it as "Not Added".
  const combined = new Map<string, SectionConfig>();
  for (const section of published) combined.set(section.id || section.sectionKey, section);
  for (const section of homepage.draftConfiguration.sections) {
    if (section.campaignId === campaignId && isCampaignPresentationTemplate(section.templateId)) {
      combined.set(section.id || section.sectionKey, section);
    }
  }
  return [...combined.values()]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((section) => ({
      ...section,
      id: section.id || section.sectionKey,
      publicationState: publishedIds.has(section.id || section.sectionKey) ? "PUBLISHED" as const : "DRAFT" as const,
    }));
}

async function getRecommendedCampaignPresentation(campaignId: string): Promise<CampaignSectionTemplateId> {
  const campaign = await prisma.cmsContent.findUnique({
    where: { id: campaignId },
    include: { publication: { include: { version: true } } },
  });
  const payloadSource = campaign?.publication?.version.payload;
  if (!payloadSource) return "CAMPAIGN_HERO";
  try {
    const payload = validateCampaignPayload(payloadSource);
    if (payload.campaignType === "COUPON") return "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
    if (payload.campaignType === "AUTOMATIC_DISCOUNT") return "CAMPAIGN_PROPERTY_CAROUSEL";
    if (payload.cta.targetType === "DESTINATION" && payload.cta.targetReference.trim()) {
      return "CAMPAIGN_DESTINATION_SPOTLIGHT";
    }
  } catch {
    // A draft or legacy campaign has no valid public presentation yet.
  }
  return "CAMPAIGN_HERO";
}

async function buildAdminHomepageResponse(state: ReturnType<typeof summarize>) {
  const allSections = [
    ...state.draftConfiguration.sections,
    ...(state.publishedConfiguration?.sections || []),
  ];
  const campaignsById = await loadReferencedCampaignsMap(allSections);
  const [campaignPlacementAvailability, campaignMetadata] = await Promise.all([
    getCampaignPlacementAvailability(state.draftConfiguration, campaignsById),
    Promise.resolve(buildCampaignDisplayMetadata(campaignsById)),
  ]);
  return {
    ...state,
    campaignPlacementAvailability,
    campaignMetadata,
  };
}

class HomepageSectionsService {
  async getAdminState() {
    const state = summarize(await findHomepage());
    return buildAdminHomepageResponse(state);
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
      configuration: validateHomepageSectionsConfiguration(configurationInput, { isDraft: true }),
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
      configuration: validateHomepageSectionsConfiguration(configurationInput, { isDraft: false }),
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
    const state = summarize(await findHomepage());
    return buildAdminHomepageResponse(state);
  }

  async getCampaignPlacementState(campaignId: string, savedPlacementId?: string) {
    const homepageRecord = await findHomepage();
    const homepage = summarize(homepageRecord);
    const campaignPlacements = campaignPlacementsFor(campaignId, homepage);
    const campaignsById = await loadReferencedCampaignsMap(homepage.draftConfiguration.sections);
    const campaignMetadata = buildCampaignDisplayMetadata(campaignsById);
    const draftAvailability = campaignPlacements.length
      ? await getCampaignPlacementAvailability({ sections: campaignPlacements }, campaignsById)
      : {};
    const placements = campaignPlacements.map((placement) => {
      const draftSections = homepage.draftConfiguration.sections;
      const publishedSections = homepage.publishedConfiguration?.sections || [];
      const inDraft = draftSections.some((section) => sectionIdentity(section) === placement.id);
      const sections = inDraft ? draftSections : publishedSections;
      const index = sections.findIndex((section) => sectionIdentity(section) === placement.id);
      const previous = index > 0 ? sections[index - 1] : null;
      return {
        ...placement,
        availability: draftAvailability[placement.id] || { status: "VISIBLE" as const },
        position: index < 0
          ? { mode: "BOTTOM" as const }
          : index === 0
            ? { mode: "TOP" as const }
            : index === sections.length - 1
              ? { mode: "BOTTOM" as const }
              : previous
                ? { mode: "AFTER" as const, referenceSectionId: sectionIdentity(previous) }
                : { mode: "BOTTOM" as const },
      };
    });
    return {
      placements,
      savedPlacementId,
      positionOptions: homepage.draftConfiguration.sections.map((section) => ({
        id: sectionIdentity(section),
        label: resolveHomepagePositionOptionLabel(section, campaignMetadata),
      })),
      draftRevisionNumber: homepage.draftRevisionNumber,
      publishedRevisionNumber: homepage.publishedRevisionNumber,
      // Scoped publishing can create a draft and a published revision in one
      // transaction. The newest revision is the only safe optimistic-lock
      // token for the next placement mutation.
      revisionNumber: homepageRecord?.CmsHomepageRevision[0]?.revisionNumber ?? null,
      recommendedPresentation: await getRecommendedCampaignPresentation(campaignId),
    };
  }

  async getCampaignPlacementSummaries(campaignIds: string[]) {
    const requested = new Set(campaignIds);
    const homepage = summarize(await findHomepage());
    const publishedIds = new Set(
      homepage.publishedConfiguration?.sections
        .filter((section) => section.campaignId && requested.has(section.campaignId) && isCampaignPresentationTemplate(section.templateId))
        .map((section) => sectionIdentity(section)) || [],
    );
    const byCampaign = new Map<string, Array<SectionConfig>>();
    const add = (section: SectionConfig) => {
      if (!section.campaignId || !requested.has(section.campaignId) || !isCampaignPresentationTemplate(section.templateId)) return;
      const current = byCampaign.get(section.campaignId) || [];
      if (!current.some((item) => sectionIdentity(item) === sectionIdentity(section))) current.push(section);
      byCampaign.set(section.campaignId, current);
    };
    for (const section of homepage.publishedConfiguration?.sections || []) add(section);
    for (const section of homepage.draftConfiguration.sections) add(section);

    return Object.fromEntries(campaignIds.map((campaignId) => {
      const placements = (byCampaign.get(campaignId) || []).sort((a, b) => a.displayOrder - b.displayOrder);
      const published = placements.filter((section) => publishedIds.has(sectionIdentity(section)));
      const visiblePublished = published.find((section) => section.isVisible);
      const status = !placements.length
        ? "NOT_ADDED"
        : visiblePublished
          ? "PUBLISHED"
          : published.length
            ? "HIDDEN"
            : "DRAFT";
      return [campaignId, {
        status,
        styles: placements.map((section) => section.templateId),
        placementIds: placements.map((section) => sectionIdentity(section)),
      }];
    }));
  }

  async saveCampaignPlacementDraft(
    actor: AuthUser,
    campaignId: string,
    input: CampaignPlacementInput,
    options: { expectedRevisionNumber?: number } = {},
  ) {
    const homepageRecord = await findHomepage();
    const homepage = summarize(homepageRecord);
    if (!input.id && homepage.publishedConfiguration?.sections.some((section) =>
      section.campaignId === campaignId && section.templateId === input.presentation,
    )) {
      throw AppError.conflict("This campaign already has a placement with that presentation style.");
    }
    const draftBase = input.id && !homepage.draftConfiguration.sections.some((section) => sectionIdentity(section) === input.id)
      ? normalizeSectionOrder([
          ...homepage.draftConfiguration.sections,
          ...(homepage.publishedConfiguration?.sections.filter((section) => sectionIdentity(section) === input.id && section.campaignId === campaignId) || []),
        ])
      : homepage.draftConfiguration;
    const nextDraft = upsertCampaignPlacement({
      configuration: draftBase,
      campaignId,
      input,
    });
    await validateCampaignPlacements(nextDraft.configuration, { publishing: false });
    await commitHomepageRevisions({
      actor,
      homepage: homepageRecord,
      draftConfiguration: nextDraft.configuration,
      expectedRevisionNumber: options.expectedRevisionNumber,
      conflictMessage: "Homepage sections changed while this placement was being edited. Reload and try again.",
      changeSummary: `Saved campaign homepage placement draft (${nextDraft.placement.templateId})`,
    });
    return this.getCampaignPlacementState(campaignId, sectionIdentity(nextDraft.placement));
  }

  async publishCampaignPlacement(
    actor: AuthUser,
    campaignId: string,
    input: CampaignPlacementInput,
    options: { expectedRevisionNumber?: number } = {},
  ) {
    const homepageRecord = await findHomepage();
    const homepage = summarize(homepageRecord);
    // Keep every other draft-only section in the draft revision. The public
    // revision is deliberately rebuilt from the prior public snapshot only.
    const nextDraft = upsertCampaignPlacement({
      configuration: input.id && !homepage.draftConfiguration.sections.some((section) => sectionIdentity(section) === input.id)
        ? normalizeSectionOrder([
            ...homepage.draftConfiguration.sections,
            ...(homepage.publishedConfiguration?.sections.filter((section) => sectionIdentity(section) === input.id && section.campaignId === campaignId) || []),
          ])
        : homepage.draftConfiguration,
      campaignId,
      input,
    });
    const publishedBase = homepage.publishedConfiguration || { sections: [] };
    const matchingPublished = !input.id
      ? publishedBase.sections.find(
          (section) => section.campaignId === campaignId && section.templateId === input.presentation,
        )
      : undefined;
    const publishedTargetId = matchingPublished ? sectionIdentity(matchingPublished) : sectionIdentity(nextDraft.placement);
    const resolvedPublishedPosition = resolvePublishedPosition(
      input.position,
      homepage.draftConfiguration.sections,
      publishedBase.sections,
    );
    const nextPublished = upsertCampaignPlacement({
      configuration: publishedBase,
      campaignId,
      input: {
        ...input,
        id: publishedTargetId,
        position: resolvedPublishedPosition,
      },
      allowCreateWithId: true,
    });
    await validateCampaignPlacements(nextDraft.configuration, { publishing: false });
    await validateCampaignPlacements(nextPublished.configuration, {
      publishing: true,
      previousPublishedConfiguration: homepage.publishedConfiguration,
      scopedCampaignId: campaignId,
    });
    await commitHomepageRevisions({
      actor,
      homepage: homepageRecord,
      draftConfiguration: nextDraft.configuration,
      publishedConfiguration: nextPublished.configuration,
      expectedRevisionNumber: options.expectedRevisionNumber,
      conflictMessage: "Homepage sections changed while this placement was being edited. Reload and try again.",
      changeSummary: `Published campaign homepage placement (${nextDraft.placement.templateId})`,
      verifyPublishedPlacement: {
        id: sectionIdentity(nextPublished.placement),
        campaignId,
      },
    });
    return this.getCampaignPlacementState(campaignId, sectionIdentity(nextPublished.placement));
  }

  async unpublishCampaignPlacement(
    actor: AuthUser,
    campaignId: string,
    placementId: string,
    options: { expectedRevisionNumber?: number } = {},
  ) {
    const homepageRecord = await findHomepage();
    const homepage = summarize(homepageRecord);
    const published = homepage.publishedConfiguration;
    const target = published?.sections.find((section) => sectionIdentity(section) === placementId && section.campaignId === campaignId);
    if (!target) throw AppError.notFound("Published campaign homepage placement not found.");
    const nextPublished = normalizeSectionOrder(published!.sections.filter((section) => sectionIdentity(section) !== placementId));
    await validateCampaignPlacements(nextPublished, {
      publishing: true,
      previousPublishedConfiguration: homepage.publishedConfiguration,
    });
    await commitHomepageRevisions({
      actor,
      homepage: homepageRecord,
      publishedConfiguration: nextPublished,
      expectedRevisionNumber: options.expectedRevisionNumber,
      conflictMessage: "Homepage sections changed while this placement was being edited. Reload and try again.",
      changeSummary: "Unpublished campaign homepage placement",
    });
    return this.getCampaignPlacementState(campaignId, placementId);
  }

  async removeCampaignPlacement(
    actor: AuthUser,
    campaignId: string,
    placementId: string,
    options: { expectedRevisionNumber?: number } = {},
  ) {
    const homepageRecord = await findHomepage();
    const homepage = summarize(homepageRecord);
    const draftTarget = homepage.draftConfiguration.sections.find((section) => sectionIdentity(section) === placementId && section.campaignId === campaignId);
    const publishedTarget = homepage.publishedConfiguration?.sections.find((section) => sectionIdentity(section) === placementId && section.campaignId === campaignId);
    if (!draftTarget && !publishedTarget) throw AppError.notFound("Campaign homepage placement not found.");
    const nextDraft = normalizeSectionOrder(homepage.draftConfiguration.sections.filter((section) => sectionIdentity(section) !== placementId));
    const nextPublished = homepage.publishedConfiguration
      ? normalizeSectionOrder(homepage.publishedConfiguration.sections.filter((section) => sectionIdentity(section) !== placementId))
      : undefined;
    await validateCampaignPlacements(nextDraft, { publishing: false });
    if (nextPublished) {
      await validateCampaignPlacements(nextPublished, {
        publishing: true,
        previousPublishedConfiguration: homepage.publishedConfiguration,
      });
    }
    await commitHomepageRevisions({
      actor,
      homepage: homepageRecord,
      draftConfiguration: nextDraft,
      publishedConfiguration: publishedTarget ? nextPublished : undefined,
      expectedRevisionNumber: options.expectedRevisionNumber,
      conflictMessage: "Homepage sections changed while this placement was being edited. Reload and try again.",
      changeSummary: "Removed campaign homepage placement",
    });
    return this.getCampaignPlacementState(campaignId);
  }
}

export const homepageSectionsService = new HomepageSectionsService();
