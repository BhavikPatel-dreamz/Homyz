import { CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { invalidateCmsCache } from "@/lib/cms/cache";
import {
  type CampaignEffectiveStatus,
  type CampaignOffer,
  type CampaignPayload,
  type CampaignType,
  type PropertySelection,
  type AudienceTargeting,
  FUNDING_SOURCE_LABELS,
  formatDiscountSummary,
  formatAudienceSummary,
  formatSelectionSummary,
  DEFAULT_PROPERTY_SELECTION,
  DEFAULT_AUDIENCE_TARGETING,
  DEFAULT_CAMPAIGN_APPEARANCE,
  generateCampaignSlug,
  getCampaignEffectiveStatus,
  getCampaignFinancialReadiness,
  normalizeCouponCode,
  validateCampaignPayload,
} from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/services/audit.service";
import { cmsMediaService } from "@/services/cms-media.service";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { notificationService } from "@/services/notification.service";
import { homepageSectionsService } from "@/services/homepage-sections.service";

export type CampaignListOptions = {
  page?: number;
  limit?: number;
  search?: string;
  campaignType?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
};

type CampaignMetadata = {
  campaignType?: CampaignType;
  paused?: boolean;
  couponCode?: string | null;
  [key: string]: unknown;
};

function parseMetadata(value: Prisma.JsonValue | null): CampaignMetadata {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as CampaignMetadata)
    : {};
}

function parsePayload(value: Prisma.JsonValue | null): CampaignPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  try {
    return validateCampaignPayload(value);
  } catch {
    // If it's a legacy or slightly different payload, parse as much as possible
    const raw = value as Record<string, unknown>;
    const campaignName = String(raw.campaignName || raw.internalName || raw.title || "Untitled Campaign");
    const publicHeading = String(raw.publicHeading || raw.headline || raw.title || campaignName);
    const campaignType: CampaignType =
      raw.campaignType === "AUTOMATIC_DISCOUNT" || raw.campaignType === "COUPON"
        ? (raw.campaignType as CampaignType)
        : "MARKETING";

    return {
      campaignName,
      campaignType,
      publicHeading,
      subtitle: String(raw.subtitle || raw.subheadline || ""),
      description: String(raw.description || ""),
      slug: String(raw.slug || generateCampaignSlug(campaignName)),
      coverImageAssetId: (raw.coverImageAssetId as string) || (raw.imageAssetId as string) || null,
      coverImageUrl: String(raw.coverImageUrl || raw.imageUrl || ""),
      coverImageAlt: String(raw.coverImageAlt || raw.imageAlt || ""),
      promotionalLabel: String(raw.promotionalLabel || ""),
      appearance: DEFAULT_CAMPAIGN_APPEARANCE,
      cta: {
        label: String((raw.cta as Record<string, unknown>)?.label || raw.ctaText || ""),
        targetType: "NONE",
        targetReference: String((raw.cta as Record<string, unknown>)?.targetReference || raw.ctaUrl || ""),
      },
      offer: (raw.offer as CampaignOffer) || {},
      schedule: {
        startImmediately: Boolean((raw.schedule as Record<string, unknown>)?.startImmediately),
        startAt: ((raw.schedule as Record<string, unknown>)?.startAt as string) || (raw.startDate as string) || null,
        endAt: ((raw.schedule as Record<string, unknown>)?.endAt as string) || (raw.endDate as string) || null,
        timezone: ((raw.schedule as Record<string, unknown>)?.timezone as string) || "UTC",
      },
      propertySelection: (raw.propertySelection as PropertySelection) || DEFAULT_PROPERTY_SELECTION,
      audience: (raw.audience as AudienceTargeting) || DEFAULT_AUDIENCE_TARGETING,
    };
  }
}

export function transformCampaignView(content: {
  id: string;
  title: string;
  slug: string | null;
  status: CmsContentStatus;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  draftVersionId: string | null;
  publishedVersionId: string | null;
  versions?: { id: string; versionNumber: number; payload?: Prisma.JsonValue; changeSummary?: string | null; createdAt: Date }[];
  publication?: { publishedAt: Date; version: { id: string; versionNumber: number; payload: Prisma.JsonValue } } | null;
  createdBy?: { id: string; name: string | null; email: string | null } | null;
  updatedBy?: { id: string; name: string | null; email: string | null } | null;
}) {
  const metadata = parseMetadata(content.metadata);
  const draftVersion =
    content.versions?.find((v) => v.id === content.draftVersionId) ??
    content.versions?.[0] ??
    null;
  const draftPayload = draftVersion ? parsePayload(draftVersion.payload ?? null) : null;
  const publishedPayload = content.publication ? parsePayload(content.publication.version.payload) : null;
  const payload = draftPayload ?? publishedPayload;

  const campaignType: CampaignType =
    payload?.campaignType ?? metadata.campaignType ?? "MARKETING";

  const effectiveStatus = getCampaignEffectiveStatus({
    publicationState: content.status,
    paused: metadata.paused,
    schedule: payload?.schedule,
  });

  const fundingSource = payload?.offer?.fundingSource ?? null;
  const fundingSourceLabel = fundingSource
    ? fundingSource === "SHARED"
      ? `Shared (${payload?.offer?.platformSharePercent ?? 50}% Homyz / ${payload?.offer?.hostSharePercent ?? 50}% Host)`
      : FUNDING_SOURCE_LABELS[fundingSource]
    : "—";

  const discountSummary = formatDiscountSummary(payload?.offer, campaignType);

  // Compute Host Participation summary & Financial Readiness
  const hostParticipations = (metadata.hostParticipations && typeof metadata.hostParticipations === "object"
    ? metadata.hostParticipations
    : {}) as Record<string, { status: string; acceptedListingIds?: string[]; termsAcknowledged?: boolean }>;

  let hostParticipationSummary = "—";
  let financialReadiness = getCampaignFinancialReadiness(campaignType);

  if (campaignType === "MARKETING") {
    hostParticipationSummary = "N/A (Marketing)";
    financialReadiness = "NOT_APPLICABLE";
  } else if (fundingSource === "HOMYZ") {
    hostParticipationSummary = "Homyz-funded (No consent needed)";
    financialReadiness = "READY";
  } else if (fundingSource === "HOST" || fundingSource === "SHARED") {
    const records = Object.values(hostParticipations);
    const selectedListingIds = payload?.propertySelection?.selectionMethod === "MANUAL"
      ? payload.propertySelection.manualPropertyIds || []
      : [];
    const acceptedRecords = records.filter(
      (record) =>
        record.status === "ACCEPTED" &&
        record.termsAcknowledged === true &&
        Array.isArray(record.acceptedListingIds) &&
        record.acceptedListingIds.length > 0,
    );
    const acceptedListingIds = new Set(acceptedRecords.flatMap((record) => record.acceptedListingIds || []));
    const acceptedSelectedProperties = selectedListingIds.filter((id) => acceptedListingIds.has(id)).length;
    const allManualPropertiesAccepted =
      selectedListingIds.length > 0 && acceptedSelectedProperties === selectedListingIds.length;
    if (records.length === 0) {
      hostParticipationSummary = "Pending Invitations";
      financialReadiness = "AWAITING_HOST_AUTHORIZATION";
    } else if (selectedListingIds.length > 0) {
      if (allManualPropertiesAccepted) {
        hostParticipationSummary = `All ${selectedListingIds.length} ${selectedListingIds.length === 1 ? "Property" : "Properties"} Authorized`;
        financialReadiness = "READY";
      } else {
        const pendingSelected = selectedListingIds.length - acceptedSelectedProperties;
        hostParticipationSummary = `${acceptedSelectedProperties}/${selectedListingIds.length} Properties Authorized (${pendingSelected} pending)`;
        financialReadiness = acceptedSelectedProperties > 0 ? "READY" : "AWAITING_HOST_AUTHORIZATION";
      }
    } else if (acceptedListingIds.size === 0) {
      hostParticipationSummary = "0 Properties Authorized (Pending)";
      financialReadiness = "AWAITING_HOST_AUTHORIZATION";
    } else {
      hostParticipationSummary = `${acceptedRecords.length}/${records.length} Hosts Authorized (${acceptedListingIds.size} properties)`;
      financialReadiness = "READY";
    }
  }

  const selectionSummary = formatSelectionSummary(payload?.propertySelection);
  const audienceSummary = formatAudienceSummary(payload?.audience);
  const manualPropertyCount = payload?.propertySelection?.selectionMethod === "MANUAL"
    ? payload.propertySelection.manualPropertyIds?.length || 0
    : null;

  return {
    id: content.id,
    campaignName: payload?.campaignName ?? content.title,
    publicHeading: payload?.publicHeading ?? content.title,
    subtitle: payload?.subtitle ?? "",
    description: payload?.description ?? "",
    slug: content.slug ?? payload?.slug ?? "",
    campaignType,
    publicationState: content.status,
    effectiveStatus,
    financialReadiness,
    hostParticipationSummary,
    selectionSummary,
    audienceSummary,
    manualPropertyCount,
    propertySelection: payload?.propertySelection ?? DEFAULT_PROPERTY_SELECTION,
    audience: payload?.audience ?? DEFAULT_AUDIENCE_TARGETING,
    paused: Boolean(metadata.paused),
    coverImageUrl: payload?.coverImageUrl ?? "",
    coverImageAlt: payload?.coverImageAlt ?? "",
    promotionalLabel: payload?.promotionalLabel ?? "",
    discountSummary,
    fundingSource,
    fundingSourceLabel,
    couponCode: payload?.offer?.couponCode ?? metadata.couponCode ?? null,
    schedule: payload?.schedule ?? null,
    offer: payload?.offer ?? null,
    cta: payload?.cta ?? null,
    payload,
    draftVersionNumber: draftVersion?.versionNumber ?? null,
    publishedVersionNumber: content.publication?.version.versionNumber ?? null,
    publishedAt: content.publication?.publishedAt ?? null,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
    createdBy: content.createdBy ?? null,
    updatedBy: content.updatedBy ?? null,
    versions: content.versions ?? [],
  };
}

class CampaignsService {
  /**
   * Resolve selectable CTA values to their durable canonical references. This
   * is intentionally server-side: a hand-crafted request must not be able to
   * publish a display name or a destination that is absent from the published
   * Featured Destinations CMS.
   */
  private async normalizeCtaReference(payload: CampaignPayload) {
    const { cta } = payload;
    if (!cta.label.trim() || !cta.targetReference.trim() || cta.targetType === "NONE" || cta.targetType === "CAMPAIGN_PROPERTIES") return;

    if (cta.targetType === "DESTINATION") {
      const featured = await resolveFeaturedDestinations();
      const destination = featured?.locations.find((item) =>
        item.destinationId === cta.targetReference || item.slug === cta.targetReference,
      );
      if (!destination?.destinationId) {
        throw AppError.validation(
          "Select a published featured destination for this CTA.",
          [{ path: "cta.targetReference", message: "The selected destination is not currently published in Featured Destinations." }],
        );
      }
      cta.targetReference = destination.destinationId;
      return;
    }

    if (cta.targetType === "PROPERTY") {
      const property = await prisma.listing.findFirst({
        where: { id: cta.targetReference, published: true, status: "ACTIVE", isPaused: false, deletedAt: null },
        select: { id: true },
      });
      if (!property) {
        throw AppError.validation(
          "Select a published listing for this CTA.",
          [{ path: "cta.targetReference", message: "The selected listing is no longer published." }],
        );
      }
    }
  }

  /**
   * List campaigns with full server-side filters, search, and accurate status counts.
   */
  async listCampaigns(actor: AuthUser, options: CampaignListOptions = {}) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(50, Math.max(1, options.limit || 10));
    const skip = (page - 1) * limit;

    const baseWhere: Prisma.CmsContentWhereInput = {
      type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
      status: { not: CmsContentStatus.ARCHIVED },
    };

    // First load all non-archived campaigns to compute authoritative lifecycle stats
    const allCampaigns = await prisma.cmsContent.findMany({
      where: baseWhere,
      select: {
        id: true,
        status: true,
        metadata: true,
        draftVersionId: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          select: { id: true, payload: true },
        },
        publication: { select: { version: { select: { payload: true } } } },
      },
    });

    const now = new Date();
    const stats = {
      total: allCampaigns.length,
      draft: 0,
      scheduled: 0,
      active: 0,
      paused: 0,
      expired: 0,
    };

    // Map each campaign to its effective lifecycle status
    const campaignStatusMap = new Map<string, CampaignEffectiveStatus>();
    for (const c of allCampaigns) {
      const meta = parseMetadata(c.metadata);
      const payload = parsePayload(c.versions?.[0]?.payload ?? c.publication?.version?.payload ?? null);
      const effStatus = getCampaignEffectiveStatus({
        publicationState: c.status,
        paused: meta.paused,
        schedule: payload?.schedule,
        now,
      });
      campaignStatusMap.set(c.id, effStatus);

      if (c.status === CmsContentStatus.DRAFT) {
        stats.draft++;
      } else if (c.status === CmsContentStatus.PUBLISHED) {
        if (meta.paused) {
          stats.paused++;
        } else if (effStatus === "EXPIRED") {
          stats.expired++;
        } else if (effStatus === "SCHEDULED") {
          stats.scheduled++;
        } else if (effStatus === "ACTIVE") {
          stats.active++;
        }
      }
    }

    // Now build filter query
    const where: Prisma.CmsContentWhereInput = { ...baseWhere };

    if (options.search?.trim()) {
      const q = options.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { slug: { contains: q, mode: "insensitive" } },
      ];
    }

    // Filter by campaign type
    if (options.campaignType && options.campaignType !== "ALL") {
      where.metadata = {
        path: ["campaignType"],
        equals: options.campaignType,
      };
    }

    // Filter by effective status if requested
    if (options.status && options.status !== "ALL") {
      const targetStatus = options.status.toUpperCase();
      const matchingIds = Array.from(campaignStatusMap.entries())
        .filter(([, status]) => status === targetStatus)
        .map(([id]) => id);

      where.id = { in: matchingIds };
    }

    const [totalMatching, records] = await Promise.all([
      prisma.cmsContent.count({ where }),
      prisma.cmsContent.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
          },
          publication: { include: { version: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    const items = await Promise.all(
      records.map(async (record) => {
        const view = transformCampaignView(record);
        if (view.campaignType !== "MARKETING" && (view.fundingSource === "HOST" || view.fundingSource === "SHARED")) {
          const payloadRaw = record.publication?.version?.payload || record.versions?.[0]?.payload;
          if (payloadRaw) {
            try {
              const parsedPayload = validateCampaignPayload(payloadRaw);
              const meta = parseMetadata(record.metadata);
              const hostParticipations =
                meta.hostParticipations && typeof meta.hostParticipations === "object"
                  ? (meta.hostParticipations as Record<string, import("@/lib/cms/campaign-registry").HostParticipationRecord>)
                  : {};
              const summary = await campaignEligibilityService.summarizeCampaignHostParticipation({
                campaignId: record.id,
                campaignPayload: parsedPayload,
                hostParticipations,
                publishedVersionId: record.publication?.version?.id || null,
              });
              return {
                ...view,
                hostParticipationSummary: summary.hostParticipationSummary,
                financialReadiness: summary.financialReadiness,
              };
            } catch {
              // Keep base view summary if legacy draft payload does not validate strictly
            }
          }
        }
        return view;
      }),
    );
    const placementSummaries = await homepageSectionsService.getCampaignPlacementSummaries(items.map((item) => item.id));

    return {
      items: items.map((item) => ({ ...item, homepagePlacement: placementSummaries[item.id] })),
      total: totalMatching,
      page,
      limit,
      totalPages: Math.ceil(totalMatching / limit) || 1,
      stats,
    };
  }

  /**
   * Get single campaign by ID with complete version history.
   */
  async getCampaign(id: string) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: {
        publication: { include: { version: true } },
        versions: {
          orderBy: { versionNumber: "desc" },
          select: {
            id: true,
            versionNumber: true,
            changeSummary: true,
            createdAt: true,
            payload: true,
          },
        },
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    const view = transformCampaignView(content);
    if (view.campaignType !== "MARKETING" && (view.fundingSource === "HOST" || view.fundingSource === "SHARED")) {
      const payloadRaw = content.publication?.version?.payload || content.versions?.[0]?.payload;
      if (payloadRaw) {
        try {
          const parsedPayload = validateCampaignPayload(payloadRaw);
          const meta = parseMetadata(content.metadata);
          const hostParticipations =
            meta.hostParticipations && typeof meta.hostParticipations === "object"
              ? (meta.hostParticipations as Record<string, import("@/lib/cms/campaign-registry").HostParticipationRecord>)
              : {};
          const summary = await campaignEligibilityService.summarizeCampaignHostParticipation({
            campaignId: content.id,
            campaignPayload: parsedPayload,
            hostParticipations,
            publishedVersionId: content.publication?.version?.id || null,
          });
          return {
            ...view,
            hostParticipationSummary: summary.hostParticipationSummary,
            financialReadiness: summary.financialReadiness,
          };
        } catch {
          // Keep transformed summary when draft payload cannot be strictly validated yet
        }
      }
    }

    return view;
  }

  /**
   * Check for duplicate slug or coupon code.
   */
  private async assertNoDuplicateIdentifiers(
    slug: string,
    couponCode: string | null | undefined,
    excludeCampaignId?: string
  ) {
    // 1. Slug check
    const existingSlug = await prisma.cmsContent.findFirst({
      where: {
        type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
        slug,
        status: { not: CmsContentStatus.ARCHIVED },
        ...(excludeCampaignId ? { id: { not: excludeCampaignId } } : {}),
      },
    });

    if (existingSlug) {
      throw AppError.conflict(`A campaign with the slug "${slug}" already exists.`);
    }

    // 2. Coupon code check
    if (couponCode) {
      const normalized = normalizeCouponCode(couponCode);
      if (normalized) {
        const existingCoupon = await prisma.cmsContent.findFirst({
          where: {
            type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
            status: { not: CmsContentStatus.ARCHIVED },
            metadata: {
              path: ["couponCode"],
              equals: normalized,
            },
            ...(excludeCampaignId ? { id: { not: excludeCampaignId } } : {}),
          },
        });

        if (existingCoupon) {
          throw AppError.conflict(`The coupon code "${normalized}" is already in use by another campaign.`);
        }
      }
    }
  }

  /**
   * Create a new campaign draft (Version 1).
   */
  async createCampaignDraft(actor: AuthUser, rawPayload: unknown) {
    const payload = validateCampaignPayload(rawPayload, { isDraft: true });
    await this.normalizeCtaReference(payload);
    const slug = generateCampaignSlug(payload.slug || payload.campaignName);
    payload.slug = slug;

    await this.assertNoDuplicateIdentifiers(slug, payload.offer.couponCode);

    const metadata: CampaignMetadata = {
      campaignType: payload.campaignType,
      paused: false,
      couponCode: payload.offer.couponCode || null,
    };

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Create CmsContent
      const content = await tx.cmsContent.create({
        data: {
          type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
          title: payload.campaignName,
          slug,
          locale: "en",
          status: CmsContentStatus.DRAFT,
          metadata: metadata as Prisma.InputJsonValue,
          createdById: validActorId,
          updatedById: validActorId,
        },
      });

      // 2. Create initial CmsContentVersion
      const version = await tx.cmsContentVersion.create({
        data: {
          contentId: content.id,
          versionNumber: 1,
          title: payload.campaignName,
          slug,
          locale: "en",
          payload: payload as unknown as Prisma.InputJsonValue,
          changeSummary: "Initial campaign draft created",
          createdById: validActorId,
        },
      });

      // 3. Link draftVersionId
      const updated = await tx.cmsContent.update({
        where: { id: content.id },
        data: { draftVersionId: version.id },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
          },
          publication: { include: { version: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      });

      // 4. Record audit log
      await auditService.record({
        actorId: validActorId ?? undefined,
        actorEmail: actor.email,
        action: "CMS_CAMPAIGN_CREATE",
        resourceType: "CMS_CAMPAIGN",
        resourceId: content.id,
        description: `Created campaign draft "${payload.campaignName}" (${payload.campaignType})`,
        metadata: {
          campaignType: payload.campaignType,
          slug,
          couponCode: payload.offer.couponCode,
        },
      });

      return updated;
    });

    const firstVersion = result.versions?.[0];
    if (firstVersion) {
      await cmsMediaService
        .syncVersionMediaReferences(firstVersion.id, payload as unknown as Record<string, unknown>)
        .catch((e) => console.warn("[Campaigns] Media reference sync warning:", e));
    }

    return transformCampaignView(result);
  }

  /**
   * Update existing campaign draft. Creates a new immutable version.
   */
  async updateCampaignDraft(
    actor: AuthUser,
    id: string,
    rawPayload: unknown,
    expectedVersionNumber?: number
  ) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    if (content.status === CmsContentStatus.ARCHIVED) {
      throw AppError.badRequest("Cannot edit an archived campaign.");
    }

    const latestVersion = content.versions[0];
    if (
      expectedVersionNumber !== undefined &&
      latestVersion &&
      latestVersion.versionNumber !== expectedVersionNumber
    ) {
      throw AppError.conflict(
        `Concurrency conflict: You are editing version ${expectedVersionNumber}, but latest version is ${latestVersion.versionNumber}. Please reload and review recent changes.`
      );
    }

    const payload = validateCampaignPayload(rawPayload, { isDraft: true });
    await this.normalizeCtaReference(payload);
    const slug = generateCampaignSlug(payload.slug || payload.campaignName);
    payload.slug = slug;

    await this.assertNoDuplicateIdentifiers(slug, payload.offer.couponCode, id);

    const nextVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;
    const existingMetadata = parseMetadata(content.metadata);
    const updatedMetadata: CampaignMetadata = {
      ...existingMetadata,
      campaignType: payload.campaignType,
      couponCode: payload.offer.couponCode || null,
    };

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Create new immutable version
      const newVersion = await tx.cmsContentVersion.create({
        data: {
          contentId: id,
          versionNumber: nextVersionNumber,
          title: payload.campaignName,
          slug,
          locale: "en",
          payload: payload as unknown as Prisma.InputJsonValue,
          changeSummary: `Updated draft to revision #${nextVersionNumber}`,
          createdById: validActorId,
        },
      });

      // 2. Point content draftVersionId to new version
      const updated = await tx.cmsContent.update({
        where: { id },
        data: {
          title: payload.campaignName,
          slug,
          draftVersionId: newVersion.id,
          metadata: updatedMetadata as Prisma.InputJsonValue,
          updatedById: validActorId,
        },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
          },
          publication: { include: { version: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      });

      // 3. Audit log
      await auditService.record({
        actorId: validActorId ?? undefined,
        actorEmail: actor.email,
        action: "CMS_CAMPAIGN_DRAFT_UPDATE",
        resourceType: "CMS_CAMPAIGN",
        resourceId: id,
        description: `Updated campaign "${payload.campaignName}" to revision #${nextVersionNumber}`,
        metadata: {
          versionNumber: nextVersionNumber,
          campaignType: payload.campaignType,
          slug,
        },
      });

      return updated;
    });

    const firstVersion = result.versions?.[0];
    if (firstVersion) {
      await cmsMediaService
        .syncVersionMediaReferences(firstVersion.id, payload as unknown as Record<string, unknown>)
        .catch((e) => console.warn("[Campaigns] Media reference sync warning:", e));
    }

    // A draft is not public content. Keep the current published homepage
    // cache intact until this exact revision is published.

    return transformCampaignView(result);
  }

  /**
   * Save the current form changes and publish that exact revision atomically.
   */
  async saveAndPublishCampaign(
    actor: AuthUser,
    id: string,
    rawPayload: unknown,
    expectedVersionNumber?: number
  ) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    const latestVersion = content.versions[0];
    if (
      expectedVersionNumber !== undefined &&
      latestVersion &&
      latestVersion.versionNumber !== expectedVersionNumber
    ) {
      throw AppError.conflict(
        `Concurrency conflict: You are publishing from version ${expectedVersionNumber}, but latest version is ${latestVersion.versionNumber}. Please reload.`
      );
    }

    const payload = validateCampaignPayload(rawPayload, { isDraft: false });
    await this.normalizeCtaReference(payload);
    const slug = generateCampaignSlug(payload.slug || payload.campaignName);
    payload.slug = slug;

    await this.assertNoDuplicateIdentifiers(slug, payload.offer.couponCode, id);

    const nextVersionNumber = latestVersion ? latestVersion.versionNumber + 1 : 1;
    const existingMetadata = parseMetadata(content.metadata);
    const updatedMetadata: CampaignMetadata = {
      ...existingMetadata,
      campaignType: payload.campaignType,
      couponCode: payload.offer.couponCode || null,
      paused: false, // Publishing or republishing clears pause
    };

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      // 1. Create new immutable version
      const newVersion = await tx.cmsContentVersion.create({
        data: {
          contentId: id,
          versionNumber: nextVersionNumber,
          title: payload.campaignName,
          slug,
          locale: "en",
          payload: payload as unknown as Prisma.InputJsonValue,
          changeSummary: `Saved & published revision #${nextVersionNumber}`,
          createdById: validActorId,
        },
      });

      // 2. Upsert publication
      await tx.cmsPublication.upsert({
        where: { contentId: id },
        create: {
          contentId: id,
          versionId: newVersion.id,
          publishedById: validActorId,
          publishedAt: new Date(),
        },
        update: {
          versionId: newVersion.id,
          publishedById: validActorId,
          publishedAt: new Date(),
        },
      });

      // 3. Update CmsContent to PUBLISHED
      const updated = await tx.cmsContent.update({
        where: { id },
        data: {
          title: payload.campaignName,
          slug,
          status: CmsContentStatus.PUBLISHED,
          draftVersionId: newVersion.id,
          publishedVersionId: newVersion.id,
          metadata: updatedMetadata as Prisma.InputJsonValue,
          updatedById: validActorId,
        },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
          },
          publication: { include: { version: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      });

      // 4. Audit log
      await auditService.record({
        actorId: validActorId ?? undefined,
        actorEmail: actor.email,
        action: "CMS_CAMPAIGN_PUBLISH",
        resourceType: "CMS_CAMPAIGN",
        resourceId: id,
        description: `Published campaign "${payload.campaignName}" (revision #${nextVersionNumber})`,
        metadata: {
          versionNumber: nextVersionNumber,
          campaignType: payload.campaignType,
          slug,
        },
      });

      return updated;
    });

    if (result.publication?.version) {
      await cmsMediaService
        .syncVersionMediaReferences(result.publication.version.id, payload as unknown as Record<string, unknown>)
        .catch((e) => console.warn("[Campaigns] Media reference sync warning:", e));
    }

    // Invitations are created only after the financial revision is committed
    // and published. Draft saves must never contact hosts.
    await campaignEligibilityService.syncCampaignHostInvitations({ campaignId: id });
    await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");
    return this.getCampaign(id);
  }

  /**
   * Publish current draft of campaign directly.
   */
  async publishCampaign(actor: AuthUser, id: string) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    const latestDraftVersion =
      content.versions.find((v) => v.id === content.draftVersionId) ?? content.versions[0];

    if (!latestDraftVersion) {
      throw AppError.badRequest("No draft version found to publish.");
    }

    const payload = validateCampaignPayload(latestDraftVersion.payload, { isDraft: false });
    await this.normalizeCtaReference(payload);
    const existingMetadata = parseMetadata(content.metadata);
    const updatedMetadata: CampaignMetadata = {
      ...existingMetadata,
      campaignType: payload.campaignType,
      couponCode: payload.offer.couponCode || null,
      paused: false,
    };

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.cmsPublication.upsert({
        where: { contentId: id },
        create: {
          contentId: id,
          versionId: latestDraftVersion.id,
          publishedById: validActorId,
          publishedAt: new Date(),
        },
        update: {
          versionId: latestDraftVersion.id,
          publishedById: validActorId,
          publishedAt: new Date(),
        },
      });

      const updated = await tx.cmsContent.update({
        where: { id },
        data: {
          status: CmsContentStatus.PUBLISHED,
          publishedVersionId: latestDraftVersion.id,
          metadata: updatedMetadata as Prisma.InputJsonValue,
          updatedById: validActorId,
        },
        include: {
          versions: { orderBy: { versionNumber: "desc" } },
          publication: { include: { version: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      });

      await auditService.record({
        actorId: validActorId ?? undefined,
        actorEmail: actor.email,
        action: "CMS_CAMPAIGN_PUBLISH",
        resourceType: "CMS_CAMPAIGN",
        resourceId: id,
        description: `Published campaign "${content.title}" (revision #${latestDraftVersion.versionNumber})`,
        metadata: {
          versionNumber: latestDraftVersion.versionNumber,
          campaignType: payload.campaignType,
        },
      });

      return updated;
    });

    await campaignEligibilityService.syncCampaignHostInvitations({ campaignId: id });
    await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");
    return this.getCampaign(id);
  }

  /**
   * Pause published campaign.
   */
  async pauseCampaign(actor: AuthUser, id: string) {
    const content = await prisma.cmsContent.findUnique({ where: { id } });
    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    if (content.status !== CmsContentStatus.PUBLISHED) {
      throw AppError.badRequest("Only published campaigns can be paused.");
    }

    const metadata = parseMetadata(content.metadata);
    metadata.paused = true;

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const updated = await prisma.cmsContent.update({
      where: { id },
      data: {
        metadata: metadata as Prisma.InputJsonValue,
        updatedById: validActorId,
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        publication: { include: { version: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await auditService.record({
      actorId: validActorId ?? undefined,
      actorEmail: actor.email,
      action: "CMS_CAMPAIGN_PAUSE",
      resourceType: "CMS_CAMPAIGN",
      resourceId: id,
      description: `Paused campaign "${content.title}"`,
    });

    await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");

    const participations = (metadata.hostParticipations && typeof metadata.hostParticipations === "object"
      ? (metadata.hostParticipations as Record<string, { status?: string }>)
      : {});
    const affectedHostIds = Object.entries(participations)
      .filter(([, rec]) => rec?.status === "ACCEPTED" || rec?.status === "PENDING")
      .map(([hostId]) => hostId);
    if (affectedHostIds.length > 0) {
      await Promise.allSettled(
        affectedHostIds.map((hostId) =>
          notificationService.sendCampaignLifecycleNotification({
            hostId,
            campaignId: id,
            campaignName: content.title,
            event: "CAMPAIGN_PAUSED",
            invitationId: `${id}:${hostId}`,
          }),
        ),
      );
    }

    return transformCampaignView(updated);
  }

  /**
   * Resume paused campaign.
   */
  async resumeCampaign(actor: AuthUser, id: string) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: { publication: { include: { version: true } } },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    if (content.status !== CmsContentStatus.PUBLISHED) {
      throw AppError.badRequest("Only published campaigns can be resumed.");
    }

    // Verify schedule expiration
    const payload = parsePayload(content.publication?.version.payload ?? null);
    if (payload?.schedule.endAt) {
      const endTime = new Date(payload.schedule.endAt).getTime();
      if (!Number.isNaN(endTime) && Date.now() >= endTime) {
        throw AppError.badRequest("Cannot resume an expired campaign. Extend the campaign schedule first.");
      }
    }

    const metadata = parseMetadata(content.metadata);
    metadata.paused = false;

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const updated = await prisma.cmsContent.update({
      where: { id },
      data: {
        metadata: metadata as Prisma.InputJsonValue,
        updatedById: validActorId,
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        publication: { include: { version: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await auditService.record({
      actorId: validActorId ?? undefined,
      actorEmail: actor.email,
      action: "CMS_CAMPAIGN_RESUME",
      resourceType: "CMS_CAMPAIGN",
      resourceId: id,
      description: `Resumed campaign "${content.title}"`,
    });

    await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");

    const participations = (metadata.hostParticipations && typeof metadata.hostParticipations === "object"
      ? (metadata.hostParticipations as Record<string, { status?: string }>)
      : {});
    const affectedHostIds = Object.entries(participations)
      .filter(([, rec]) => rec?.status === "ACCEPTED")
      .map(([hostId]) => hostId);
    if (affectedHostIds.length > 0) {
      await Promise.allSettled(
        affectedHostIds.map((hostId) =>
          notificationService.sendCampaignLifecycleNotification({
            hostId,
            campaignId: id,
            campaignName: content.title,
            event: "CAMPAIGN_ACTIVATED",
            invitationId: `${id}:${hostId}`,
          }),
        ),
      );
    }

    return transformCampaignView(updated);
  }

  /**
   * Unpublish campaign.
   */
  async unpublishCampaign(actor: AuthUser, id: string) {
    const content = await prisma.cmsContent.findUnique({ where: { id } });
    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    const updated = await prisma.cmsContent.update({
      where: { id },
      data: {
        status: CmsContentStatus.UNPUBLISHED,
        publishedVersionId: null,
        updatedById: validActorId,
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        publication: { include: { version: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await auditService.record({
      actorId: validActorId ?? undefined,
      actorEmail: actor.email,
      action: "CMS_CAMPAIGN_UNPUBLISH",
      resourceType: "CMS_CAMPAIGN",
      resourceId: id,
      description: `Unpublished campaign "${content.title}"`,
    });

    const unpublishMeta = parseMetadata(content.metadata);
    const participations = (unpublishMeta.hostParticipations && typeof unpublishMeta.hostParticipations === "object"
      ? (unpublishMeta.hostParticipations as Record<string, { status?: string }>)
      : {});
    const affectedHostIds = Object.entries(participations)
      .filter(([, rec]) => rec?.status === "ACCEPTED" || rec?.status === "PENDING")
      .map(([hostId]) => hostId);

    if (content.status === CmsContentStatus.PUBLISHED) {
      await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");
    }

    if (affectedHostIds.length > 0) {
      await Promise.allSettled(
        affectedHostIds.map((hostId) =>
          notificationService.sendCampaignLifecycleNotification({
            hostId,
            campaignId: id,
            campaignName: content.title,
            event: "CAMPAIGN_ENDED",
            invitationId: `${id}:${hostId}`,
          }),
        ),
      );
    }

    return transformCampaignView(updated);
  }

  /**
   * Duplicate campaign as a new independent draft.
   */
  async duplicateCampaign(actor: AuthUser, id: string) {
    const source = await this.getCampaign(id);
    if (!source.payload) {
      throw AppError.badRequest("Cannot duplicate a campaign without valid configuration.");
    }

    const uniqueSuffix = Math.random().toString(36).substring(2, 6);
    const newName = `${source.campaignName} (Copy)`;
    const newSlug = generateCampaignSlug(`${source.slug}-copy-${uniqueSuffix}`);

    const newPayload: CampaignPayload = {
      ...source.payload,
      campaignName: newName,
      slug: newSlug,
      publicHeading: source.payload.publicHeading,
      offer: {
        ...source.payload.offer,
        // If coupon code existed, make sure copy has a unique code or clear it
        couponCode: source.payload.offer.couponCode
          ? `${source.payload.offer.couponCode}_COPY_${uniqueSuffix.toUpperCase()}`
          : null,
      },
    };

    return this.createCampaignDraft(actor, newPayload);
  }

  /**
   * Delete or archive campaign.
   * If financial history exists, safely archive to preserve audit trail.
   * Otherwise, safely hard delete the campaign and its versions/publications.
   */
  async deleteCampaign(actor: AuthUser, id: string) {
    const content = await prisma.cmsContent.findUnique({
      where: { id },
      include: {
        publication: true,
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }

    const metadata = parseMetadata(content.metadata);

    const userExists = actor.id
      ? await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } })
      : null;
    const validActorId = userExists ? actor.id : null;

    await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.cmsPublication.deleteMany({ where: { contentId: id } });
      await tx.cmsContent.update({
        where: { id },
        data: {
          status: CmsContentStatus.ARCHIVED,
          publishedVersionId: null,
          metadata: {
            ...metadata,
            deletedAt: new Date().toISOString(),
            deletedById: validActorId,
          } as Prisma.InputJsonValue,
          updatedById: validActorId,
        },
      });
    });

    await auditService.record({
      actorId: validActorId ?? undefined,
      actorEmail: actor.email,
      action: "CMS_CAMPAIGN_ARCHIVE",
      resourceType: "CMS_CAMPAIGN",
      resourceId: id,
      description: `Archived campaign "${content.title}" to preserve campaign history and references`,
    });

    if (content.status === CmsContentStatus.PUBLISHED || content.publication) {
      await invalidateCmsCache("PROMOTIONAL_CAMPAIGN");
    }
    return { id, action: "ARCHIVED", message: `Campaign "${content.title}" archived successfully.` };
  }
}

export const campaignsService = new CampaignsService();
