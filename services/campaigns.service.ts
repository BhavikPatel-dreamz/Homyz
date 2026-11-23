import { CmsContentStatus, CmsContentTypeEnum, ListingStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthUser } from "@/lib/auth/types";
import { AppError } from "@/lib/api/errors";
import { invalidateCmsCache } from "@/lib/cms/cache";
import {
  type CampaignPayload,
  type CampaignType,
  getCampaignEffectiveStatus,
  validateCampaignPayload,
} from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/services/audit.service";
import { cmsService } from "@/services/cms.service";

type CampaignMetadata = { campaignType?: CampaignType; paused?: boolean };

export type CampaignListOptions = {
  page?: number;
  limit?: number;
  search?: string;
  campaignType?: CampaignType;
  effectiveStatus?: string;
  startDate?: string;
  endDate?: string;
};

function metadataOf(value: Prisma.JsonValue | null): CampaignMetadata {
  return value && typeof value === "object" && !Array.isArray(value) ? value as CampaignMetadata : {};
}

function payloadOf(value: Prisma.JsonValue): CampaignPayload | null {
  try {
    return validateCampaignPayload(value);
  } catch {
    return null;
  }
}

function campaignView(content: {
  id: string; title: string; slug: string | null; status: CmsContentStatus; metadata: Prisma.JsonValue | null;
  createdAt: Date; updatedAt: Date; draftVersionId: string | null; publishedVersionId: string | null;
  draftVersion?: { id: string; versionNumber: number; payload: Prisma.JsonValue; createdAt: Date } | null;
  publication?: { publishedAt: Date; version: { id: string; versionNumber: number; payload: Prisma.JsonValue } } | null;
  createdBy?: { id: string; name: string | null; email: string | null } | null;
  updatedBy?: { id: string; name: string | null; email: string | null } | null;
}) {
  const metadata = metadataOf(content.metadata);
  const draftPayload = content.draftVersion ? payloadOf(content.draftVersion.payload) : null;
  const publishedPayload = content.publication ? payloadOf(content.publication.version.payload) : null;
  const payload = draftPayload ?? publishedPayload;
  const effectiveStatus = getCampaignEffectiveStatus({
    publicationState: content.status,
    paused: metadata.paused,
    schedule: payload?.schedule,
  });
  return {
    id: content.id,
    internalName: payload?.internalName ?? content.title,
    campaignType: payload?.campaignType ?? metadata.campaignType ?? "GENERAL_MARKETING",
    publicTitle: payload?.publicTitle ?? content.title,
    slug: content.slug,
    publicationState: content.status,
    effectiveStatus,
    paused: Boolean(metadata.paused),
    payload,
    imageUrl: payload?.imageUrl ?? "",
    imageAlt: payload?.imageAlt ?? "",
    fundingType: payload?.funding.fundingType ?? "NO_DISCOUNT",
    schedule: payload?.schedule ?? null,
    draftVersionNumber: content.draftVersion?.versionNumber ?? null,
    publishedVersionNumber: content.publication?.version.versionNumber ?? null,
    publishedAt: content.publication?.publishedAt ?? null,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
    createdBy: content.createdBy ?? null,
    updatedBy: content.updatedBy ?? null,
    isLegacy: !payload,
  };
}

async function assertReferences(payload: CampaignPayload) {
  if (payload.imageAssetId) {
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { id: payload.imageAssetId }, select: { id: true, url: true } });
    if (!asset) throw AppError.validation("Selected campaign image no longer exists.");
    if (payload.imageUrl && payload.imageUrl !== asset.url) throw AppError.validation("Campaign image must match the selected media asset.");
  }
  if (payload.destinationId) {
    const destination = await prisma.destination.findFirst({ where: { id: payload.destinationId, isActive: true }, select: { id: true } });
    if (!destination) throw AppError.validation("Select an active destination from the directory.");
  }
  if (payload.listingIds.length) {
    const count = await prisma.listing.count({ where: { id: { in: payload.listingIds }, published: true, status: ListingStatus.ACTIVE, isPaused: false, deletedAt: null } });
    if (count !== new Set(payload.listingIds).size) throw AppError.validation("One or more selected listings are no longer eligible.");
  }
  if (payload.collectionId) {
    const collection = await prisma.cmsContent.findFirst({
      where: { id: payload.collectionId, type: CmsContentTypeEnum.PROPERTY_COLLECTION, status: { not: CmsContentStatus.ARCHIVED } },
      select: { id: true },
    });
    if (!collection) throw AppError.validation("Select an existing property collection.");
  }
  const { referenceType, referenceId } = payload.cta;
  if (referenceType === "NONE" && referenceId) throw AppError.validation("A CTA reference requires a supported reference type.");
  if (referenceType !== "NONE" && (!payload.cta.label || !referenceId)) throw AppError.validation("CTA label and reference are required together.");
  if (referenceType === "DESTINATION" && referenceId !== payload.destinationId) throw AppError.validation("CTA destination must match the selected destination.");
  if (referenceType === "COLLECTION" && referenceId !== payload.collectionId) throw AppError.validation("CTA collection must match the selected property collection.");
  if (referenceType === "LISTING" && !payload.listingIds.includes(referenceId)) throw AppError.validation("CTA listing must be one of the selected eligible listings.");
}

function cleanSlug(slug: string) {
  const cleaned = slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleaned)) throw AppError.validation("Campaign slug may contain lowercase letters, numbers, and hyphens only.");
  return cleaned;
}

class CampaignsService {
  async list(options: CampaignListOptions = {}) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(50, Math.max(1, options.limit ?? 12));
    const where: Prisma.CmsContentWhereInput = { type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN };
    if (options.search?.trim()) where.OR = [
      { title: { contains: options.search.trim(), mode: "insensitive" } },
      { slug: { contains: options.search.trim(), mode: "insensitive" } },
    ];
    const all = await prisma.cmsContent.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
        publication: { include: { version: { select: { id: true, versionNumber: true, payload: true } } } },
        versions: { where: { id: { not: "" } }, orderBy: { versionNumber: "desc" }, take: 1, select: { id: true, versionNumber: true, payload: true, createdAt: true } },
      },
    });
    const mapped = all.map((record) => campaignView({ ...record, draftVersion: record.versions[0] ?? null }));
    const filtered = mapped.filter((item) => {
      if (options.campaignType && item.campaignType !== options.campaignType) return false;
      if (options.effectiveStatus && item.effectiveStatus !== options.effectiveStatus) return false;
      const date = item.schedule?.startAt ? new Date(item.schedule.startAt).getTime() : item.createdAt.getTime();
      if (options.startDate && date < new Date(options.startDate).getTime()) return false;
      if (options.endDate && date > new Date(options.endDate).getTime()) return false;
      return true;
    });
    const total = filtered.length;
    const items = filtered.slice((page - 1) * limit, page * limit);
    const statuses = ["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "EXPIRED"] as const;
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      stats: {
        total: mapped.length,
        draft: mapped.filter((item) => item.effectiveStatus === "DRAFT").length,
        scheduled: mapped.filter((item) => item.effectiveStatus === "SCHEDULED").length,
        active: mapped.filter((item) => item.effectiveStatus === "ACTIVE").length,
        paused: mapped.filter((item) => item.effectiveStatus === "PAUSED").length,
        expired: mapped.filter((item) => item.effectiveStatus === "EXPIRED").length,
        statuses,
      },
    };
  }

  async get(id: string) {
    const content = await cmsService.getContentById(id);
    if (content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) throw AppError.notFound("Campaign not found");
    return campaignView({ ...content, draftVersion: content.draftVersion });
  }

  async create(actor: AuthUser, input: { slug: string; payload: unknown; changeSummary?: string }) {
    const payload = validateCampaignPayload(input.payload);
    await assertReferences(payload);
    const content = await cmsService.createContent(actor, {
      type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
      title: payload.internalName,
      slug: cleanSlug(input.slug),
      payload,
      metadata: { campaignType: payload.campaignType, paused: false, campaignFoundationVersion: 1 },
      changeSummary: input.changeSummary || "Created campaign draft",
    });
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: "CAMPAIGN_CREATE", resourceType: "CMS_CAMPAIGN", resourceId: content.id, description: `Created campaign "${payload.internalName}"`, metadata: { campaignType: payload.campaignType } });
    return this.get(content.id);
  }

  async update(actor: AuthUser, id: string, input: { slug: string; payload: unknown; expectedVersionNumber?: number; changeSummary?: string }) {
    const current = await this.get(id);
    if (current.publicationState === "ARCHIVED") throw AppError.badRequest("Archived campaigns cannot be edited.");
    const payload = validateCampaignPayload(input.payload);
    await assertReferences(payload);
    const slug = cleanSlug(input.slug);
    const existing = await prisma.cmsContent.findFirst({ where: { slug, locale: "en", id: { not: id } }, select: { id: true } });
    if (existing) throw AppError.conflict("Campaign slug is already in use.");
    await cmsService.updateDraft(actor, id, { title: payload.internalName, slug, payload, expectedVersionNumber: input.expectedVersionNumber, changeSummary: input.changeSummary || "Updated campaign draft" });
    await prisma.cmsContent.update({ where: { id }, data: { metadata: { ...metadataOf((await prisma.cmsContent.findUniqueOrThrow({ where: { id }, select: { metadata: true } })).metadata), campaignType: payload.campaignType } as Prisma.InputJsonValue } });
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: "CAMPAIGN_UPDATE", resourceType: "CMS_CAMPAIGN", resourceId: id, description: `Updated campaign "${payload.internalName}"`, metadata: { campaignType: payload.campaignType } });
    return this.get(id);
  }

  async publish(actor: AuthUser, id: string, input?: { slug?: string; payload?: unknown; expectedVersionNumber?: number }) {
    if (input?.payload && input.slug) await this.update(actor, id, { slug: input.slug, payload: input.payload, expectedVersionNumber: input.expectedVersionNumber, changeSummary: "Saved and published campaign" });
    const current = await this.get(id);
    if (!current.payload) throw AppError.validation("This legacy campaign must be saved in the new campaign editor before publication.");
    if (current.payload.schedule.endAt && new Date(current.payload.schedule.endAt) <= new Date()) throw AppError.validation("Expired campaigns cannot be published.");
    await cmsService.publishRevision(actor, id);
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: "CAMPAIGN_PUBLISH", resourceType: "CMS_CAMPAIGN", resourceId: id, description: `Published campaign "${current.internalName}"`, metadata: { pricingIntegration: "NOT_ACTIVATED_PART_01" } });
    return this.get(id);
  }

  async unpublish(actor: AuthUser, id: string) {
    const current = await this.get(id);
    await cmsService.unpublishContent(actor, id);
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: "CAMPAIGN_UNPUBLISH", resourceType: "CMS_CAMPAIGN", resourceId: id, description: `Unpublished campaign "${current.internalName}"` });
    return this.get(id);
  }

  async setPaused(actor: AuthUser, id: string, paused: boolean) {
    const current = await this.get(id);
    if (paused && current.publicationState !== "PUBLISHED") throw AppError.badRequest("Only published campaigns can be paused.");
    if (!paused && current.effectiveStatus === "EXPIRED") throw AppError.badRequest("Expired campaigns must be rescheduled before they can resume.");
    const content = await prisma.cmsContent.findUniqueOrThrow({ where: { id }, select: { metadata: true } });
    await prisma.cmsContent.update({ where: { id }, data: { metadata: { ...metadataOf(content.metadata), paused } as Prisma.InputJsonValue, updatedById: actor.id } });
    await invalidateCmsCache(CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN, current.slug);
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: paused ? "CAMPAIGN_PAUSE" : "CAMPAIGN_RESUME", resourceType: "CMS_CAMPAIGN", resourceId: id, description: `${paused ? "Paused" : "Resumed"} campaign "${current.internalName}"` });
    return this.get(id);
  }

  async duplicate(actor: AuthUser, id: string) {
    const source = await this.get(id);
    if (!source.payload) throw AppError.validation("This legacy campaign cannot be duplicated until it is saved in the new editor.");
    const baseSlug = `${source.slug || "campaign"}-copy`;
    let number = 1;
    let slug = baseSlug;
    while (await prisma.cmsContent.findFirst({ where: { slug, locale: "en" }, select: { id: true } })) slug = `${baseSlug}-${++number}`;
    const payload: CampaignPayload = { ...source.payload, internalName: `${source.payload.internalName} (Copy)`, publicTitle: `${source.payload.publicTitle} (Copy)`, schedule: { ...source.payload.schedule, startAt: null, endAt: null, startImmediately: false } };
    const duplicate = await this.create(actor, { slug, payload, changeSummary: `Duplicated from ${id}` });
    await auditService.record({ actorId: actor.id, actorEmail: actor.email, action: "CAMPAIGN_DUPLICATE", resourceType: "CMS_CAMPAIGN", resourceId: duplicate.id, description: `Duplicated campaign "${source.internalName}"`, metadata: { sourceId: id } });
    return duplicate;
  }

  async listPublic() {
    const rows = await prisma.cmsContent.findMany({
      where: { type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN, status: CmsContentStatus.PUBLISHED },
      include: { publication: { include: { version: { select: { id: true, versionNumber: true, payload: true } } } } },
      orderBy: { updatedAt: "desc" },
    });
    return rows.map((content) => campaignView({ ...content, draftVersion: null })).filter((campaign) => campaign.effectiveStatus === "ACTIVE" && campaign.payload).map((campaign) => ({
      id: campaign.id,
      slug: campaign.slug,
      type: campaign.campaignType,
      title: campaign.publicTitle,
      subtitle: campaign.payload!.subtitle,
      description: campaign.payload!.description,
      imageUrl: campaign.imageUrl,
      imageAlt: campaign.imageAlt,
      headline: campaign.payload!.headline,
      promotionalLabel: campaign.payload!.promotionalLabel,
      supportingText: campaign.payload!.supportingText,
      cta: campaign.payload!.cta,
      schedule: campaign.payload!.schedule,
      // Offers remain informational in Part 01. No amount, funding allocation,
      // or discount eligibility is exposed to public consumers.
      offerIntegrationPending: campaign.campaignType === "PROMOTIONAL_OFFER",
    }));
  }
}

export const campaignsService = new CampaignsService();
