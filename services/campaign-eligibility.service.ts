import { BookingStatus, ListingStatus, ReviewStatus, CmsContentTypeEnum, CmsContentStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { notificationService } from "@/services/notification.service";
import {
  type AudienceTargeting,
  type CampaignEffectiveStatus,
  type CampaignOffer,
  type CampaignPayload,
  type CampaignType,
  type DiscountType,
  type FundingSource,
  type HostParticipationRecord,
  type HostParticipationStatus,
  type PropertyFilter,
  type SelectionMethod,
  getCampaignFinancialTermsFingerprint,
  getCampaignMaterialTermsFingerprint,
  validateCampaignPayload,
  getCampaignEffectiveStatus,
} from "@/lib/cms/campaign-registry";

export type HostAuthorizationState =
  | "PENDING"
  | "PARTIALLY_ACCEPTED"
  | "ACCEPTED"
  | "RENEWAL_REQUIRED"
  | "DECLINED"
  | "WITHDRAWN"
  | "NOT_REQUIRED";

type ListingWithHost = Prisma.ListingGetPayload<{
  include: {
    host: {
      select: {
        id: true;
        name: true;
        email: true;
      };
    };
  };
}>;

export interface PropertyCardItem {
  id: string;
  title: string;
  city: string | null;
  country: string | null;
  category: string | null;
  price: number; // in SAR (listing.price / 100)
  rawPrice: number; // in minor units
  photos: string[];
  isFeatured: boolean;
  averageRating: number | null;
  reviewsCount: number;
  hostId: string;
  hostName: string;
  status: ListingStatus;
  published: boolean;
  isPaused: boolean;
  stageAEligible: boolean;
  stageBEligible: boolean;
  stageBStatus: "READY" | "AWAITING_HOST_AUTHORIZATION" | "HOST_DECLINED" | "NOT_APPLICABLE";
  exclusionReasons: string[];
  selectionSource: "MANUAL" | "AUTOMATIC";
}

export interface CampaignEligibilitySummary {
  totalMatching: number;
  eligiblePropertiesCount: number;
  financiallyReadyCount: number;
  awaitingHostCount: number;
  hostDeclinedCount: number;
  excludedCount: number;
  exclusionBreakdown: {
    unlistedOrPaused: number;
    locationMismatch: number;
    categoryMismatch: number;
    priceMismatch: number;
    ratingMismatch: number;
    amenitiesMismatch: number;
    awaitingHostConsent: number;
    hostDeclined: number;
  };
  sampleProperties: PropertyCardItem[];
}

export interface HostInvitationSummaryItem {
  campaignId: string;
  campaignName: string;
  publicHeading: string;
  subtitle: string;
  description: string;
  coverImageUrl: string;
  coverImageAlt: string;
  promotionalLabel: string;
  campaignType: CampaignType;
  effectiveStatus: CampaignEffectiveStatus;
  discountSummary: string;
  fundingSource: "HOMYZ" | "HOST" | "SHARED";
  requiresHostAuthorization: boolean;
  hostSharePercent: number;
  platformSharePercent: number;
  startAt: string | null;
  endAt: string | null;
  status: HostParticipationStatus | "NOT_REQUIRED";
  authorizationStatus: HostAuthorizationState;
  authorizedCount: number;
  pendingCount: number;
  declinedCount: number;
  pendingListingIds: string[];
  invitationId: string | null;
  acceptedListingIds: string[];
  declinedListingIds: string[];
  respondedAt: string | null;
  invitationCampaignVersionId: string | null;
  financialConditions: {
    discountType: DiscountType | null;
    discountValue: number | null;
    currency: string;
    maxDiscountPerBooking: number | null;
    minBookingAmount: number | null;
    minStayNights: number | null;
    allowHostDiscountCombinations: boolean;
    couponCode: string | null;
  };
  earningsPreview: {
    sampleBookingAmount: number;
    totalDiscountAmount: number;
    homyzContributionAmount: number;
    hostContributionAmount: number;
    estimatedNetAccommodationBase: number;
    currency: string;
  };
  eligibleProperties: {
    id: string;
    title: string;
    city: string | null;
    country: string | null;
    price: number;
    photo: string | null;
    authorizationStatus: "READY" | "ACCEPTED" | "PENDING" | "DECLINED" | "WITHDRAWN" | "PLATFORM_FUNDED";
  }[];
}

export interface CampaignParticipationDetails {
  campaignId: string;
  campaignName: string;
  campaignVersionId: string | null;
  requiresHostAuthorization: boolean;
  summary: {
    selectedProperties: number;
    financiallyEligibleProperties: number;
    pendingInvitations: number;
    pendingHosts: number;
    partiallyAcceptedHosts: number;
    renewalRequiredHosts: number;
    acceptedProperties: number;
    pendingProperties: number;
    declinedProperties: number;
    withdrawnParticipations: number;
  };
  hosts: Array<{
    hostId: string;
    hostName: string;
    status: HostParticipationStatus | "NOT_REQUIRED";
    authorizationStatus: HostAuthorizationState;
    authorizedCount: number;
    pendingCount: number;
    pendingListingIds: string[];
    invitedListingIds: string[];
    acceptedListingIds: string[];
    declinedListingIds: string[];
    invitationCampaignVersionId: string | null;
    respondedAt: string | null;
    properties: Array<Pick<PropertyCardItem, "id" | "title" | "city" | "country" | "stageBStatus">>;
  }>;
}

class CampaignEligibilityService {
  /**
   * Resolves properties for a campaign following the 3-stage model:
   * Stage A: Selection & public listing eligibility
   * Stage B: Financial offer readiness & host participation
   */
  async resolveCampaignProperties(
    input: {
      campaignPayload: CampaignPayload;
      hostParticipations?: Record<string, HostParticipationRecord> | null;
      campaignId?: string;
      publishedVersionId?: string | null;
      page?: number;
      limit?: number;
      publicOnly?: boolean;
    }
  ): Promise<{
    properties: PropertyCardItem[];
    total: number;
    summary: CampaignEligibilitySummary;
  }> {
    const { campaignPayload, hostParticipations = {} } = input;
    const page = Math.max(1, input.page || 1);
    const limit = Math.min(100, Math.max(1, input.limit || 20));
    const publicOnly = input.publicOnly ?? false;

    const selection = campaignPayload.propertySelection || {
      selectionMethod: "AUTOMATIC" as SelectionMethod,
      filters: {},
      manualPropertyIds: [],
    };

    const method = selection.selectionMethod;
    const manualIds = Array.isArray(selection.manualPropertyIds)
      ? selection.manualPropertyIds.filter(Boolean)
      : [];

    let manualListings: ListingWithHost[] = [];
    let automaticListings: ListingWithHost[] = [];

    // 1. Fetch Manual Listings if MANUAL or HYBRID
    if ((method === "MANUAL" || method === "HYBRID") && manualIds.length > 0) {
      const fetched = await prisma.listing.findMany({
        where: {
          id: { in: manualIds },
        },
        include: {
          host: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      // Preserve exact manual ordering
      const listingMap = new Map(fetched.map((l) => [l.id, l]));
      manualListings = manualIds
        .map((id) => listingMap.get(id))
        .filter((l): l is NonNullable<typeof l> => Boolean(l));
    }

    // 2. Fetch Automatic Listings if AUTOMATIC or HYBRID
    if (method === "AUTOMATIC" || method === "HYBRID") {
      const autoWhere = this.buildAutomaticWhere(selection.filters, manualIds, method);
      automaticListings = await prisma.listing.findMany({
        where: autoWhere,
        include: {
          host: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        take: 150, // Upper boundary for preview and eligibility evaluation
        orderBy: { updatedAt: "desc" },
      });
    }

    // 3. Combine Listings
    const combinedRaw: { listing: ListingWithHost; source: "MANUAL" | "AUTOMATIC" }[] = [];
    const seenIds = new Set<string>();

    if (method === "MANUAL") {
      for (const l of manualListings) {
        if (!seenIds.has(l.id)) {
          seenIds.add(l.id);
          combinedRaw.push({ listing: l, source: "MANUAL" });
        }
      }
    } else if (method === "AUTOMATIC") {
      for (const l of automaticListings) {
        if (!seenIds.has(l.id)) {
          seenIds.add(l.id);
          combinedRaw.push({ listing: l, source: "AUTOMATIC" });
        }
      }
    } else {
      // HYBRID: manual pinned first, then automatic
      for (const l of manualListings) {
        if (!seenIds.has(l.id)) {
          seenIds.add(l.id);
          combinedRaw.push({ listing: l, source: "MANUAL" });
        }
      }
      for (const l of automaticListings) {
        if (!seenIds.has(l.id)) {
          seenIds.add(l.id);
          combinedRaw.push({ listing: l, source: "AUTOMATIC" });
        }
      }
    }

    // 4. Batch query published review ratings for all combined listings
    const allListingIds = combinedRaw.map((item) => item.listing.id);
    const ratingsMap = await this.getListingRatings(allListingIds);

    // 5. Evaluate Stage A & Stage B for each listing
    const cardItems: PropertyCardItem[] = [];
    const breakdown = {
      unlistedOrPaused: 0,
      locationMismatch: 0,
      categoryMismatch: 0,
      priceMismatch: 0,
      ratingMismatch: 0,
      amenitiesMismatch: 0,
      awaitingHostConsent: 0,
      hostDeclined: 0,
    };

    let totalStageAEligible = 0;
    let totalFinanciallyReady = 0;
    let totalAwaitingHost = 0;
    let totalHostDeclined = 0;

    // Pre-load any referenced accepted campaign versions once per evaluation
    // instead of querying per listing inside the eligibility loop.
    const acceptedVersionIds = [...new Set(
      Object.values(hostParticipations || {})
        .map((rec) => rec?.acceptedCampaignVersionId)
        .filter((id): id is string => Boolean(id)),
    )];
    const versionPayloadsById = await this.loadCampaignVersionPayloads(input.campaignId, acceptedVersionIds);

    for (const { listing, source } of combinedRaw) {
      const ratingInfo = ratingsMap.get(listing.id) || { avgRating: null, count: 0 };
      const reasons: string[] = [];

      // Stage A: Public listing eligibility
      const isPubliclyEligible =
        listing.published === true &&
        listing.status === ListingStatus.ACTIVE &&
        listing.isPaused === false &&
        listing.deletedAt === null;

      if (!isPubliclyEligible) {
        breakdown.unlistedOrPaused++;
        if (listing.published !== true) reasons.push("Listing is unpublished");
        if (listing.status !== ListingStatus.ACTIVE) reasons.push(`Listing status is ${listing.status}`);
        if (listing.isPaused === true) reasons.push("Listing is paused by host");
        if (listing.deletedAt !== null) reasons.push("Listing is deleted");
      }

      // If source is MANUAL, check if it satisfies optional filter thresholds for feedback
      if (source === "MANUAL" && selection.filters) {
        const filters = selection.filters;
        if (filters.minRating && (ratingInfo.avgRating === null || ratingInfo.avgRating < filters.minRating)) {
          breakdown.ratingMismatch++;
          reasons.push(`Rating (${ratingInfo.avgRating ?? "N/A"}) is below filter minimum (${filters.minRating})`);
        }
        if (filters.minPrice !== null && filters.minPrice !== undefined) {
          const sarPrice = (listing.price || 0) / 100;
          if (sarPrice < filters.minPrice) {
            breakdown.priceMismatch++;
            reasons.push(`Price (${sarPrice} SAR) is below minimum (${filters.minPrice} SAR)`);
          }
        }
        if (filters.maxPrice !== null && filters.maxPrice !== undefined) {
          const sarPrice = (listing.price || 0) / 100;
          if (sarPrice > filters.maxPrice) {
            breakdown.priceMismatch++;
            reasons.push(`Price (${sarPrice} SAR) exceeds maximum (${filters.maxPrice} SAR)`);
          }
        }
      }

      // Stage B: Financial readiness & Host participation
      const stageBEval = await this.evaluateStageBReadiness({
        campaignType: campaignPayload.campaignType,
        offer: campaignPayload.offer,
        campaignPayload,
        campaignId: input.campaignId,
        publishedVersionId: input.publishedVersionId,
        hostId: listing.hostId,
        listingId: listing.id,
        hostParticipations,
        versionPayloadsById,
      });

      if (stageBEval.status === "AWAITING_HOST_AUTHORIZATION") {
        totalAwaitingHost++;
        breakdown.awaitingHostConsent++;
        reasons.push("Awaiting Host participation authorization");
      } else if (stageBEval.status === "HOST_DECLINED") {
        totalHostDeclined++;
        breakdown.hostDeclined++;
        reasons.push("Host declined or withdrew campaign participation");
      }

      if (isPubliclyEligible) {
        totalStageAEligible++;
        if (stageBEval.isReady) {
          totalFinanciallyReady++;
        }
      }

      const card: PropertyCardItem = {
        id: listing.id,
        title: listing.title || "Untitled Property",
        city: listing.city || null,
        country: listing.country || null,
        category: listing.propertyType || listing.placeCategory || null,
        price: Math.round((listing.price || 0) / 100),
        rawPrice: listing.price || 0,
        photos: Array.isArray(listing.photos) ? listing.photos : [],
        isFeatured: Boolean(listing.isFeatured),
        averageRating: ratingInfo.avgRating,
        reviewsCount: ratingInfo.count,
        hostId: listing.hostId,
        hostName: listing.host?.name || "Host",
        status: listing.status,
        published: Boolean(listing.published),
        isPaused: Boolean(listing.isPaused),
        stageAEligible: isPubliclyEligible,
        stageBEligible: stageBEval.isReady,
        stageBStatus: stageBEval.status,
        exclusionReasons: reasons,
        selectionSource: source,
      };

      cardItems.push(card);
    }

    const filteredCards = publicOnly
      ? cardItems.filter((c) => c.stageAEligible && c.stageBEligible)
      : cardItems;

    const summary: CampaignEligibilitySummary = {
      totalMatching: combinedRaw.length,
      eligiblePropertiesCount: totalStageAEligible,
      financiallyReadyCount: totalFinanciallyReady,
      awaitingHostCount: totalAwaitingHost,
      hostDeclinedCount: totalHostDeclined,
      excludedCount: combinedRaw.length - (publicOnly ? totalFinanciallyReady : totalStageAEligible),
      exclusionBreakdown: breakdown,
      sampleProperties: cardItems.slice(0, 10),
    };

    const skip = (page - 1) * limit;
    const paginated = filteredCards.slice(skip, skip + limit);

    return {
      properties: paginated,
      total: filteredCards.length,
      summary,
    };
  }

  /**
   * Builds the Prisma WHERE clause for automatic property matching.
   */
  private buildAutomaticWhere(
    filters?: PropertyFilter | null,
    manualIds: string[] = [],
    method: SelectionMethod = "AUTOMATIC"
  ): Prisma.ListingWhereInput {
    const where: Prisma.ListingWhereInput = {
      published: true,
      status: ListingStatus.ACTIVE,
      isPaused: false,
      deletedAt: null,
    };

    // If hybrid, exclude already manually selected listings
    if (method === "HYBRID" && manualIds.length > 0) {
      where.id = { notIn: manualIds };
    }

    if (!filters) return where;

    if (filters.country?.trim()) {
      where.country = {
        contains: filters.country.trim(),
        mode: "insensitive",
      };
    }

    if (filters.city?.trim()) {
      where.city = {
        contains: filters.city.trim(),
        mode: "insensitive",
      };
    }

    if (filters.category?.trim()) {
      where.OR = [
        { propertyType: { equals: filters.category.trim(), mode: "insensitive" } },
        { listingType: { equals: filters.category.trim(), mode: "insensitive" } },
      ];
    }

    if (filters.featuredOnly) {
      where.isFeatured = true;
    }

    if (Array.isArray(filters.amenities) && filters.amenities.length > 0) {
      where.amenities = {
        hasEvery: filters.amenities,
      };
    }

    // Price range in minor units (1 SAR = 100 minor units)
    if (filters.minPrice !== null && filters.minPrice !== undefined && filters.minPrice > 0) {
      where.price = {
        ...(typeof where.price === "object" ? where.price : {}),
        gte: Math.round(filters.minPrice * 100),
      };
    }

    if (filters.maxPrice !== null && filters.maxPrice !== undefined && filters.maxPrice > 0) {
      where.price = {
        ...(typeof where.price === "object" ? where.price : {}),
        lte: Math.round(filters.maxPrice * 100),
      };
    }

    return where;
  }

  /**
   * Batch-fetches immutable campaign version payloads referenced by existing
   * host participation records so material-terms comparison never runs N+1 queries.
   */
  private async loadCampaignVersionPayloads(
    campaignId: string | undefined,
    versionIds: string[],
  ): Promise<Map<string, CampaignPayload>> {
    const map = new Map<string, CampaignPayload>();
    const uniqueIds = [...new Set(versionIds.filter(Boolean))];
    if (!campaignId || uniqueIds.length === 0) return map;

    const versions = await prisma.cmsContentVersion.findMany({
      where: { contentId: campaignId, id: { in: uniqueIds } },
      select: { id: true, payload: true },
    });
    for (const version of versions) {
      try {
        map.set(version.id, validateCampaignPayload(version.payload));
      } catch {
        // Ignore unparseable legacy payloads safely.
      }
    }
    return map;
  }

  /**
   * Authoritative check of whether a Host's stored consent remains valid for the
   * current campaign's material financial terms and participation period.
   * Non-material editorial updates, draft saves, pause/resume, and property
   * list additions/removals never invalidate matching material terms.
   */
  private async doesConsentMatchCampaignTerms(params: {
    hostRecord?: HostParticipationRecord | null;
    campaignPayload: CampaignPayload;
    campaignId?: string;
    publishedVersionId?: string | null;
    versionPayloadsById?: Map<string, CampaignPayload>;
  }): Promise<{ hasPriorAcceptance: boolean; matches: boolean }> {
    const { hostRecord, campaignPayload } = params;
    if (!hostRecord) return { hasPriorAcceptance: false, matches: false };

    const hasPriorAcceptance = Boolean(
      hostRecord.termsAcknowledged === true &&
        ((hostRecord.acceptedListingIds?.length ?? 0) > 0 ||
          hostRecord.acceptedCampaignVersionId ||
          hostRecord.acceptedFinancialTermsFingerprint),
    );
    if (!hasPriorAcceptance) {
      return { hasPriorAcceptance: false, matches: false };
    }

    const currentMaterialFingerprint = getCampaignMaterialTermsFingerprint(campaignPayload);
    const currentLegacyFingerprint = getCampaignFinancialTermsFingerprint(campaignPayload);

    if (hostRecord.acceptedCampaignVersionId) {
      let acceptedPayload = params.versionPayloadsById?.get(hostRecord.acceptedCampaignVersionId);
      if (!acceptedPayload && params.campaignId) {
        const version = await prisma.cmsContentVersion.findFirst({
          where: { id: hostRecord.acceptedCampaignVersionId, contentId: params.campaignId },
          select: { payload: true },
        });
        if (version) {
          try {
            acceptedPayload = validateCampaignPayload(version.payload);
            params.versionPayloadsById?.set(hostRecord.acceptedCampaignVersionId, acceptedPayload);
          } catch {
            acceptedPayload = undefined;
          }
        }
      }
      if (acceptedPayload) {
        const acceptedMaterial = getCampaignMaterialTermsFingerprint(acceptedPayload);
        return {
          hasPriorAcceptance: true,
          matches: acceptedMaterial === currentMaterialFingerprint,
        };
      }
      if (params.publishedVersionId && hostRecord.acceptedCampaignVersionId === params.publishedVersionId) {
        return { hasPriorAcceptance: true, matches: true };
      }
    }

    if (hostRecord.acceptedFinancialTermsFingerprint) {
      const stored = hostRecord.acceptedFinancialTermsFingerprint;
      return {
        hasPriorAcceptance: true,
        matches: stored === currentMaterialFingerprint || stored === currentLegacyFingerprint,
      };
    }

    return { hasPriorAcceptance: true, matches: false };
  }

  /**
   * Authoritative property-level and Host-level authorization state resolver
   * shared across Admin dashboards, Host Promotions UI, notifications, and
   * checkout/homepage eligibility checks.
   */
  private async resolveHostAuthorizationStateForListings(params: {
    campaignPayload: CampaignPayload;
    listingIds: string[];
    hostRecord?: HostParticipationRecord | null;
    campaignId?: string;
    publishedVersionId?: string | null;
    versionPayloadsById?: Map<string, CampaignPayload>;
  }): Promise<{
    requiresHostAuthorization: boolean;
    termsChanged: boolean;
    authorizationStatus: HostAuthorizationState;
    status: HostParticipationStatus | "NOT_REQUIRED";
    acceptedListingIds: string[];
    pendingListingIds: string[];
    declinedListingIds: string[];
  }> {
    const { campaignPayload, listingIds, hostRecord } = params;
    const requiresHostAuthorization =
      campaignPayload.campaignType !== "MARKETING" &&
      (campaignPayload.offer?.fundingSource === "HOST" || campaignPayload.offer?.fundingSource === "SHARED");

    if (!requiresHostAuthorization) {
      return {
        requiresHostAuthorization: false,
        termsChanged: false,
        authorizationStatus: "NOT_REQUIRED",
        status: "NOT_REQUIRED",
        acceptedListingIds: [...listingIds],
        pendingListingIds: [],
        declinedListingIds: [],
      };
    }

    if (hostRecord?.status === "WITHDRAWN") {
      return {
        requiresHostAuthorization: true,
        termsChanged: false,
        authorizationStatus: "WITHDRAWN",
        status: "WITHDRAWN",
        acceptedListingIds: [],
        pendingListingIds: [],
        declinedListingIds: [],
      };
    }

    const termsCheck = await this.doesConsentMatchCampaignTerms({
      hostRecord,
      campaignPayload,
      campaignId: params.campaignId,
      publishedVersionId: params.publishedVersionId,
      versionPayloadsById: params.versionPayloadsById,
    });
    const termsChanged = termsCheck.hasPriorAcceptance && !termsCheck.matches;

    if (termsChanged) {
      return {
        requiresHostAuthorization: true,
        termsChanged: true,
        authorizationStatus: "RENEWAL_REQUIRED",
        status: "PENDING",
        acceptedListingIds: [],
        pendingListingIds: [...listingIds],
        declinedListingIds: [],
      };
    }

    const acceptedSet = new Set(
      hostRecord && hostRecord.status !== "DECLINED" && hostRecord.termsAcknowledged === true && termsCheck.matches
        ? hostRecord.acceptedListingIds || []
        : [],
    );
    const declinedSet = new Set(hostRecord?.declinedListingIds || []);

    const acceptedListingIds: string[] = [];
    const declinedListingIds: string[] = [];
    const pendingListingIds: string[] = [];

    for (const listingId of listingIds) {
      if (acceptedSet.has(listingId)) {
        acceptedListingIds.push(listingId);
      } else if (
        declinedSet.has(listingId) ||
        (hostRecord?.status === "DECLINED" && acceptedSet.size === 0 && declinedSet.size === 0)
      ) {
        declinedListingIds.push(listingId);
      } else {
        pendingListingIds.push(listingId);
      }
    }

    let authorizationStatus: HostAuthorizationState = "PENDING";
    let status: HostParticipationStatus = "PENDING";

    if (acceptedListingIds.length > 0 && pendingListingIds.length > 0) {
      authorizationStatus = "PARTIALLY_ACCEPTED";
      status = "ACCEPTED";
    } else if (acceptedListingIds.length > 0) {
      authorizationStatus = "ACCEPTED";
      status = "ACCEPTED";
    } else if (pendingListingIds.length > 0) {
      // Never surface ACCEPTED when zero selected properties are authorized.
      authorizationStatus = "PENDING";
      status = "PENDING";
    } else if (declinedListingIds.length > 0 || hostRecord?.status === "DECLINED") {
      authorizationStatus = "DECLINED";
      status = "DECLINED";
    }

    return {
      requiresHostAuthorization: true,
      termsChanged: false,
      authorizationStatus,
      status,
      acceptedListingIds,
      pendingListingIds,
      declinedListingIds,
    };
  }

  /**
   * Evaluates Stage B readiness:
   * Marketing campaigns are NOT_APPLICABLE.
   * Homyz-funded campaigns are automatically READY.
   * Host or Shared funded campaigns require explicit property-level Host authorization.
   */
  private async evaluateStageBReadiness(input: {
    campaignType: CampaignType;
    offer?: CampaignOffer | null;
    campaignPayload: CampaignPayload;
    campaignId?: string;
    publishedVersionId?: string | null;
    hostId: string;
    listingId: string;
    hostParticipations?: Record<string, HostParticipationRecord> | null;
    versionPayloadsById?: Map<string, CampaignPayload>;
  }): Promise<{
    status: "READY" | "AWAITING_HOST_AUTHORIZATION" | "HOST_DECLINED" | "NOT_APPLICABLE";
    isReady: boolean;
  }> {
    const { campaignType, offer, hostId, listingId, hostParticipations } = input;

    if (campaignType === "MARKETING") {
      return { status: "NOT_APPLICABLE", isReady: true };
    }

    const fundingSource = offer?.fundingSource;
    if (fundingSource === "HOMYZ") {
      // 100% platform-funded. No individual host consent required.
      return { status: "READY", isReady: true };
    }

    const resolved = await this.resolveHostAuthorizationStateForListings({
      campaignPayload: input.campaignPayload,
      listingIds: [listingId],
      hostRecord: hostParticipations?.[hostId],
      campaignId: input.campaignId,
      publishedVersionId: input.publishedVersionId,
      versionPayloadsById: input.versionPayloadsById,
    });

    if (resolved.acceptedListingIds.includes(listingId)) {
      return { status: "READY", isReady: true };
    }
    if (resolved.status === "WITHDRAWN" || resolved.declinedListingIds.includes(listingId)) {
      return { status: "HOST_DECLINED", isReady: false };
    }
    return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
  }

  /** Resolves all matching campaign properties across bounded 100-item pages. */
  async resolveAllCampaignProperties(input: {
    campaignPayload: CampaignPayload;
    hostParticipations?: Record<string, HostParticipationRecord> | null;
    campaignId?: string;
    publishedVersionId?: string | null;
    publicOnly?: boolean;
  }): Promise<{
    properties: PropertyCardItem[];
    total: number;
    summary: CampaignEligibilitySummary;
  }> {
    const first = await this.resolveCampaignProperties({ ...input, page: 1, limit: 100 });
    const properties = [...first.properties];
    for (let page = 2; properties.length < first.total; page += 1) {
      const next = await this.resolveCampaignProperties({ ...input, page, limit: 100 });
      if (!next.properties.length) break;
      properties.push(...next.properties);
    }
    return {
      properties,
      total: first.total,
      summary: first.summary,
    };
  }

  /**
   * Produces the authoritative Admin summary badge and readiness status using
   * property-level authorization instead of stale host-level status strings.
   */
  async summarizeCampaignHostParticipation(input: {
    campaignId: string;
    campaignPayload: CampaignPayload;
    hostParticipations?: Record<string, HostParticipationRecord> | null;
    publishedVersionId?: string | null;
  }): Promise<{
    hostParticipationSummary: string;
    financialReadiness: "NOT_APPLICABLE" | "READY" | "AWAITING_HOST_AUTHORIZATION" | "NO_ELIGIBLE_PROPERTIES";
  }> {
    if (input.campaignPayload.campaignType === "MARKETING") {
      return {
        hostParticipationSummary: "N/A (Marketing)",
        financialReadiness: "NOT_APPLICABLE",
      };
    }
    if (input.campaignPayload.offer.fundingSource === "HOMYZ") {
      return {
        hostParticipationSummary: "Homyz-funded (No consent needed)",
        financialReadiness: "READY",
      };
    }

    const eligibility = await this.resolveAllCampaignProperties({
      campaignPayload: input.campaignPayload,
      hostParticipations: input.hostParticipations,
      campaignId: input.campaignId,
      publishedVersionId: input.publishedVersionId,
      publicOnly: false,
    });
    const stageA = eligibility.properties.filter((p) => p.stageAEligible);
    if (stageA.length === 0) {
      return {
        hostParticipationSummary: "No eligible properties selected",
        financialReadiness: "NO_ELIGIBLE_PROPERTIES",
      };
    }

    const authorizedCount = stageA.filter((p) => p.stageBStatus === "READY").length;
    const pendingCount = stageA.filter((p) => p.stageBStatus === "AWAITING_HOST_AUTHORIZATION").length;

    if (authorizedCount === stageA.length) {
      return {
        hostParticipationSummary: `All ${stageA.length} ${stageA.length === 1 ? "Property" : "Properties"} Authorized`,
        financialReadiness: "READY",
      };
    }
    if (authorizedCount > 0) {
      return {
        hostParticipationSummary: `${authorizedCount}/${stageA.length} Properties Authorized (${pendingCount} pending)`,
        financialReadiness: "READY",
      };
    }
    return {
      hostParticipationSummary: `0/${stageA.length} Properties Authorized (${pendingCount} pending)`,
      financialReadiness: "AWAITING_HOST_AUTHORIZATION",
    };
  }

  /**
   * Batch fetches average rating and review count for listings.
   */
  private async getListingRatings(
    listingIds: string[]
  ): Promise<Map<string, { avgRating: number | null; count: number }>> {
    const map = new Map<string, { avgRating: number | null; count: number }>();
    if (listingIds.length === 0) return map;

    const grouped = await prisma.review.groupBy({
      by: ["listingId"],
      where: {
        listingId: { in: listingIds },
        status: ReviewStatus.PUBLISHED,
      },
      _avg: {
        rating: true,
      },
      _count: {
        id: true,
      },
    });

    for (const item of grouped) {
      if (item.listingId) {
        map.set(item.listingId, {
          avgRating: item._avg.rating ? Math.round(item._avg.rating * 10) / 10 : null,
          count: item._count.id || 0,
        });
      }
    }

    return map;
  }

  /**
   * Evaluates guest audience targeting rules (Stage C hook).
   */
  async evaluateGuestAudience(
    audience: AudienceTargeting,
    context: {
      guestId?: string | null;
      visitorCountry?: string | null;
    }
  ): Promise<{ eligible: boolean; reason?: string }> {
    // 1. Evaluate visitor country
    if (Array.isArray(audience.visitorCountries) && audience.visitorCountries.length > 0) {
      if (!context.visitorCountry) {
        return {
          eligible: false,
          reason: "Visitor country origin could not be verified",
        };
      }
      const visitorCode = context.visitorCountry.trim().toUpperCase();
      const allowed = audience.visitorCountries.map((c) => c.trim().toUpperCase());
      if (!allowed.includes(visitorCode)) {
        return {
          eligible: false,
          reason: `Campaign is exclusively available to visitors from: ${allowed.join(", ")}`,
        };
      }
    }

    // 2. Evaluate audience type
    if (audience.audienceType === "NEW_GUESTS") {
      if (!context.guestId) {
        return {
          eligible: false,
          reason: "Sign in required to verify new guest promotion eligibility",
        };
      }
      const completedCount = await prisma.booking.count({
        where: {
          userId: context.guestId,
          status: BookingStatus.CONFIRMED,
        },
      });
      if (completedCount > 0) {
        return {
          eligible: false,
          reason: "Offer is exclusively for first-time guests on Homyz",
        };
      }
    } else if (audience.audienceType === "RETURNING_GUESTS") {
      if (!context.guestId) {
        return {
          eligible: false,
          reason: "Sign in required to verify returning guest promotion eligibility",
        };
      }
      const completedCount = await prisma.booking.count({
        where: {
          userId: context.guestId,
          status: BookingStatus.CONFIRMED,
        },
      });
      if (completedCount === 0) {
        return {
          eligible: false,
          reason: "Offer is exclusively for returning guests who completed a previous stay",
        };
      }
    }

    return { eligible: true };
  }

  /**
   * Materializes host invitations for a published host/shared-funded campaign.
   * Participation lives in the existing campaign metadata; this intentionally
   * does not introduce a parallel invitation store.
   */
  async syncCampaignHostInvitations(input: {
    campaignId: string;
    resend?: boolean;
    hostIds?: string[];
  }): Promise<{
    invitationsCreated: number;
    remindersSent: number;
    hosts: number;
    pendingHostsCount: number;
    pendingPropertiesCount: number;
    missingInvitationsCount: number;
    skippedRecentReminderCount: number;
    message: string;
  }> {
    const content = await prisma.cmsContent.findUnique({
      where: { id: input.campaignId },
      select: {
        id: true,
        type: true,
        status: true,
        metadata: true,
        publication: { select: { version: { select: { id: true, payload: true } } } },
      },
    });

    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }
    if (content.status !== CmsContentStatus.PUBLISHED || !content.publication?.version) {
      throw AppError.badRequest("Only published campaigns can send host invitations.");
    }

    const payload = validateCampaignPayload(content.publication.version.payload);
    const requiresHostAuthorization =
      payload.campaignType !== "MARKETING" &&
      (payload.offer.fundingSource === "HOST" || payload.offer.fundingSource === "SHARED");
    if (!requiresHostAuthorization) {
      return {
        invitationsCreated: 0,
        remindersSent: 0,
        hosts: 0,
        pendingHostsCount: 0,
        pendingPropertiesCount: 0,
        missingInvitationsCount: 0,
        skippedRecentReminderCount: 0,
        message: "This campaign does not require host authorization.",
      };
    }

    const metadata = (content.metadata && typeof content.metadata === "object" && !Array.isArray(content.metadata)
      ? { ...content.metadata }
      : {}) as Record<string, unknown>;
    const existing = {
      ...((metadata.hostParticipations as Record<string, HostParticipationRecord>) || {}),
    } as Record<string, HostParticipationRecord>;
    const eligibility = await this.resolveAllCampaignProperties({
      campaignPayload: payload,
      hostParticipations: existing,
      campaignId: content.id,
      publishedVersionId: content.publication.version.id,
      publicOnly: false,
    });
    const invitedByHost = new Map<string, string[]>();
    for (const property of eligibility.properties) {
      if (!property.stageAEligible) continue;
      if (input.hostIds?.length && !input.hostIds.includes(property.hostId)) continue;
      const listingIds = invitedByHost.get(property.hostId) || [];
      listingIds.push(property.id);
      invitedByHost.set(property.hostId, listingIds);
    }

    const versionPayloadsById = await this.loadCampaignVersionPayloads(
      content.id,
      Object.values(existing).map((record) => record.acceptedCampaignVersionId || ""),
    );
    const now = new Date().toISOString();
    const nowMs = Date.now();
    const REMINDER_COOLDOWN_MS = 10_000;
    const notifications: Array<{ hostId: string; remind: boolean; reason: "NEW_INVITATION" | "TERMS_UPDATED" | "REMINDER" }> = [];
    let invitationsCreated = 0;
    let remindersSent = 0;
    let missingInvitationsCount = 0;
    let skippedRecentReminderCount = 0;
    let pendingHostsCount = 0;
    let pendingPropertiesCount = 0;
    let participationSnapshotBackfilled = false;
    const currentTermsFingerprint = getCampaignMaterialTermsFingerprint(payload);

    for (const [hostId, listingIds] of invitedByHost) {
      const previous = existing[hostId];
      const currentListingIds = [...new Set(listingIds)].sort();
      const resolved = await this.resolveHostAuthorizationStateForListings({
        campaignPayload: payload,
        listingIds: currentListingIds,
        hostRecord: previous,
        campaignId: content.id,
        publishedVersionId: content.publication.version.id,
        versionPayloadsById,
      });

      const prevInvitedSet = new Set(previous?.invitedListingIds || []);
      const newPendingIds = resolved.pendingListingIds.filter((id) => !prevInvitedSet.has(id));
      const isPendingAuth =
        resolved.authorizationStatus === "PENDING" ||
        resolved.authorizationStatus === "PARTIALLY_ACCEPTED" ||
        resolved.authorizationStatus === "RENEWAL_REQUIRED";

      if (input.resend) {
        if (!previous) {
          // Resend must never silently bypass uninvited hosts; report clearly so admin sends invitations first.
          if (isPendingAuth) {
            missingInvitationsCount++;
            pendingHostsCount++;
            pendingPropertiesCount += resolved.pendingListingIds.length;
          }
          continue;
        }
        if (isPendingAuth) {
          pendingHostsCount++;
          pendingPropertiesCount += resolved.pendingListingIds.length;
          const lastReminderMs = previous.lastReminderAt ? new Date(previous.lastReminderAt).getTime() : 0;
          if (lastReminderMs > 0 && nowMs - lastReminderMs < REMINDER_COOLDOWN_MS) {
            skippedRecentReminderCount++;
          } else {
            const targetStatus: HostParticipationStatus =
              resolved.status === "NOT_REQUIRED" ? "ACCEPTED" : resolved.status;
            existing[hostId] = {
              ...previous,
              status: targetStatus,
              invitedListingIds: currentListingIds,
              acceptedListingIds: resolved.acceptedListingIds,
              declinedListingIds: resolved.declinedListingIds,
              termsAcknowledged: resolved.acceptedListingIds.length > 0,
              invitationCampaignVersionId: content.publication.version.id,
              acceptedCampaignVersionId:
                resolved.acceptedListingIds.length > 0
                  ? (previous.acceptedCampaignVersionId || content.publication.version.id)
                  : null,
              acceptedFinancialTermsFingerprint:
                resolved.acceptedListingIds.length > 0 ? currentTermsFingerprint : null,
              lastNotifiedAt: now,
              lastReminderAt: now,
              updatedAt: now,
            };
            remindersSent++;
            notifications.push({
              hostId,
              remind: true,
              reason: resolved.termsChanged ? "TERMS_UPDATED" : "REMINDER",
            });
          }
        }
        continue;
      }

      if (isPendingAuth) {
        pendingHostsCount++;
        pendingPropertiesCount += resolved.pendingListingIds.length;
      }

      if (!previous || resolved.termsChanged) {
        const hadRenewedNoticeForCurrentVersion =
          Boolean(
            resolved.termsChanged &&
            previous?.invitationCampaignVersionId === content.publication.version.id &&
            previous?.status === "PENDING",
          );
        if (hadRenewedNoticeForCurrentVersion) {
          continue;
        }
        existing[hostId] = {
          hostId,
          status: "PENDING",
          invitedListingIds: currentListingIds,
          acceptedListingIds: [],
          declinedListingIds: [],
          previousAcceptedListingIds: resolved.termsChanged ? (previous?.acceptedListingIds || []) : [],
          termsAcknowledged: false,
          invitationCampaignVersionId: content.publication.version.id,
          acceptedCampaignVersionId: null,
          acceptedFinancialTermsFingerprint: null,
          invitedAt: previous?.invitedAt || now,
          lastNotifiedAt: now,
          termsUpdatedAt: resolved.termsChanged ? now : null,
          respondedAt: null,
          updatedAt: now,
          notes: null,
        };
        invitationsCreated++;
        notifications.push({ hostId, remind: false, reason: resolved.termsChanged ? "TERMS_UPDATED" : "NEW_INVITATION" });
      } else if (previous.status === "WITHDRAWN") {
        const previousInvitedListingIds = previous.invitedListingIds ?? [];
        if (
          previousInvitedListingIds.length !== currentListingIds.length ||
          previousInvitedListingIds.some((id, index) => id !== currentListingIds[index])
        ) {
          existing[hostId] = {
            ...previous,
            invitedListingIds: currentListingIds,
            invitationCampaignVersionId: content.publication.version.id,
            updatedAt: now,
          };
          participationSnapshotBackfilled = true;
        }
      } else if (newPendingIds.length > 0) {
        // Admin added newly eligible properties: preserve existing accepted/declined
        // authorizations under matching terms and only request consent for new properties.
        const targetStatus: HostParticipationStatus =
          resolved.status === "NOT_REQUIRED" ? "ACCEPTED" : resolved.status;
        existing[hostId] = {
          ...previous,
          status: targetStatus,
          invitedListingIds: currentListingIds,
          acceptedListingIds: resolved.acceptedListingIds,
          declinedListingIds: resolved.declinedListingIds,
          termsAcknowledged: resolved.acceptedListingIds.length > 0,
          acceptedCampaignVersionId:
            resolved.acceptedListingIds.length > 0
              ? (previous.acceptedCampaignVersionId || content.publication.version.id)
              : null,
          acceptedFinancialTermsFingerprint:
            resolved.acceptedListingIds.length > 0 ? currentTermsFingerprint : null,
          invitationCampaignVersionId: content.publication.version.id,
          lastNotifiedAt: now,
          updatedAt: now,
        };
        invitationsCreated++;
        notifications.push({ hostId, remind: false, reason: "NEW_INVITATION" });
      } else {
        // Reconcile drifted host status/scope (e.g. stale ACCEPTED with 0 properties or removed properties)
        // without sending spurious notifications when no new authorization is requested.
        const targetStatus: HostParticipationStatus =
          resolved.status === "NOT_REQUIRED" ? "ACCEPTED" : resolved.status;
        const previousInvitedListingIds = previous.invitedListingIds ?? [];
        const needsReconcile =
          previous.status !== targetStatus ||
          previousInvitedListingIds.length !== currentListingIds.length ||
          previousInvitedListingIds.some((id, index) => id !== currentListingIds[index]) ||
          previous.acceptedListingIds.length !== resolved.acceptedListingIds.length ||
          previous.acceptedListingIds.some((id, index) => id !== resolved.acceptedListingIds[index]) ||
          !previous.invitationCampaignVersionId ||
          (resolved.acceptedListingIds.length > 0 && previous.acceptedFinancialTermsFingerprint !== currentTermsFingerprint);

        if (needsReconcile) {
          existing[hostId] = {
            ...previous,
            status: targetStatus,
            invitedListingIds: currentListingIds,
            acceptedListingIds: resolved.acceptedListingIds,
            declinedListingIds: resolved.declinedListingIds,
            termsAcknowledged: resolved.acceptedListingIds.length > 0,
            acceptedCampaignVersionId:
              resolved.acceptedListingIds.length > 0
                ? (previous.acceptedCampaignVersionId || content.publication.version.id)
                : null,
            acceptedFinancialTermsFingerprint:
              resolved.acceptedListingIds.length > 0 ? currentTermsFingerprint : null,
            invitationCampaignVersionId: previous.invitationCampaignVersionId || content.publication.version.id,
            updatedAt: now,
          };
          participationSnapshotBackfilled = true;
        }
      }
    }

    if (!input.hostIds?.length) {
      for (const [hostId, prev] of Object.entries(existing)) {
        if (invitedByHost.has(hostId)) continue;
        if (
          prev.acceptedListingIds.length > 0 ||
          (prev.invitedListingIds?.length ?? 0) > 0 ||
          prev.status === "ACCEPTED"
        ) {
          existing[hostId] = {
            ...prev,
            status: prev.status === "WITHDRAWN" ? "WITHDRAWN" : "PENDING",
            invitedListingIds: [],
            acceptedListingIds: [],
            declinedListingIds: [],
            termsAcknowledged: false,
            acceptedCampaignVersionId: null,
            acceptedFinancialTermsFingerprint: null,
            updatedAt: now,
          };
          participationSnapshotBackfilled = true;
        }
      }
    }

    if (invitationsCreated || remindersSent || participationSnapshotBackfilled) {
      metadata.hostParticipations = existing;
      await prisma.cmsContent.update({
        where: { id: content.id },
        data: { metadata: metadata as Prisma.InputJsonValue },
      });
      if (notifications.length > 0) {
        await Promise.all(
          notifications.map(({ hostId, remind, reason }) =>
            notificationService.sendCampaignInvitationNotification({
              hostId,
              campaignId: content.id,
              campaignVersionId: content.publication!.version.id,
              remind,
              reason,
              invitationId: `${content.id}:${hostId}`,
              campaignName: payload.publicHeading || payload.campaignName,
            }),
          ),
        );
      }
    }

    let message = "";
    if (input.resend) {
      if (remindersSent > 0) {
        message = `Sent reminders to ${remindersSent} host${remindersSent === 1 ? "" : "s"} (${pendingPropertiesCount} pending propert${pendingPropertiesCount === 1 ? "y" : "ies"}).`;
      } else if (skippedRecentReminderCount > 0) {
        message = "Reminders were already sent moments ago. Please wait a few seconds before resending.";
      } else if (missingInvitationsCount > 0) {
        message = `${missingInvitationsCount} host${missingInvitationsCount === 1 ? " has" : "s have"} pending properties without an active invitation. Send pending invitations first.`;
      } else {
        message = "No pending host authorizations require reminders.";
      }
    } else if (invitationsCreated > 0) {
      message = `Sent ${invitationsCreated} host invitation${invitationsCreated === 1 ? "" : "s"} (${pendingPropertiesCount} pending propert${pendingPropertiesCount === 1 ? "y" : "ies"}).`;
    } else if (pendingHostsCount > 0) {
      message = `All ${pendingHostsCount} pending host${pendingHostsCount === 1 ? "" : "s"} already have active invitations.`;
    } else {
      message = "All selected hosts are already authorized or responded to.";
    }

    return {
      invitationsCreated,
      remindersSent,
      hosts: invitedByHost.size,
      pendingHostsCount,
      pendingPropertiesCount,
      missingInvitationsCount,
      skippedRecentReminderCount,
      message,
    };
  }

  async getCampaignParticipationDetails(campaignId: string): Promise<CampaignParticipationDetails> {
    const content = await prisma.cmsContent.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        type: true,
        metadata: true,
        publication: { select: { version: { select: { id: true, payload: true } } } },
        versions: { orderBy: { versionNumber: "desc" }, take: 1, select: { payload: true } },
      },
    });
    if (!content || content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN) {
      throw AppError.notFound("Campaign not found");
    }
    const payloadRaw = content.publication?.version.payload || content.versions[0]?.payload;
    if (!payloadRaw) throw AppError.badRequest("Campaign configuration is missing.");
    const payload = validateCampaignPayload(payloadRaw);
    const metadata = (content.metadata && typeof content.metadata === "object" && !Array.isArray(content.metadata)
      ? content.metadata
      : {}) as Record<string, unknown>;
    const participations = (metadata.hostParticipations || {}) as Record<string, HostParticipationRecord>;
    const eligibility = await this.resolveAllCampaignProperties({
      campaignPayload: payload,
      hostParticipations: participations,
      campaignId: content.id,
      publishedVersionId: content.publication?.version.id,
      publicOnly: false,
    });
    const versionPayloadsById = await this.loadCampaignVersionPayloads(
      content.id,
      Object.values(participations).map((record) => record.acceptedCampaignVersionId || ""),
    );

    const groupedProps = new Map<string, { hostName: string; props: typeof eligibility.properties }>();
    for (const property of eligibility.properties) {
      const existingGroup = groupedProps.get(property.hostId);
      if (existingGroup) {
        existingGroup.props.push(property);
      } else {
        groupedProps.set(property.hostId, { hostName: property.hostName, props: [property] });
      }
    }

    const hosts: CampaignParticipationDetails["hosts"] = [];
    for (const [hostId, group] of groupedProps) {
      const record = participations[hostId];
      const listingIds = group.props.filter((p) => p.stageAEligible).map((p) => p.id);
      const resolved = await this.resolveHostAuthorizationStateForListings({
        campaignPayload: payload,
        listingIds,
        hostRecord: record,
        campaignId: content.id,
        publishedVersionId: content.publication?.version.id,
        versionPayloadsById,
      });

      hosts.push({
        hostId,
        hostName: group.hostName,
        status: resolved.status,
        authorizationStatus: resolved.authorizationStatus,
        authorizedCount: resolved.acceptedListingIds.length,
        pendingCount: resolved.pendingListingIds.length,
        pendingListingIds: resolved.pendingListingIds,
        invitedListingIds: listingIds,
        acceptedListingIds: resolved.acceptedListingIds,
        declinedListingIds: resolved.declinedListingIds,
        invitationCampaignVersionId: record?.invitationCampaignVersionId || null,
        respondedAt: record?.respondedAt || null,
        properties: group.props.map((property) => ({
          id: property.id,
          title: property.title,
          city: property.city,
          country: property.country,
          stageBStatus: property.stageBStatus,
        })),
      });
    }

    const requiresHostAuthorization = payload.campaignType !== "MARKETING" &&
      (payload.offer.fundingSource === "HOST" || payload.offer.fundingSource === "SHARED");
    const pendingHosts = hosts.filter((host) => host.authorizationStatus === "PENDING").length;
    const partiallyAcceptedHosts = hosts.filter((host) => host.authorizationStatus === "PARTIALLY_ACCEPTED").length;
    const renewalRequiredHosts = hosts.filter((host) => host.authorizationStatus === "RENEWAL_REQUIRED").length;
    const acceptedProperties = hosts.reduce((sum, host) => sum + host.authorizedCount, 0);
    const pendingProperties = hosts.reduce((sum, host) => sum + host.pendingCount, 0);

    return {
      campaignId: content.id,
      campaignName: payload.campaignName,
      campaignVersionId: content.publication?.version.id || null,
      requiresHostAuthorization,
      summary: {
        selectedProperties: eligibility.summary.eligiblePropertiesCount,
        financiallyEligibleProperties: eligibility.summary.financiallyReadyCount,
        pendingInvitations: pendingHosts + partiallyAcceptedHosts + renewalRequiredHosts,
        pendingHosts,
        partiallyAcceptedHosts,
        renewalRequiredHosts,
        acceptedProperties,
        pendingProperties,
        declinedProperties: eligibility.properties.filter((property) => property.stageBStatus === "HOST_DECLINED").length,
        withdrawnParticipations: hosts.filter((host) => host.authorizationStatus === "WITHDRAWN").length,
      },
      hosts,
    };
  }

  private buildCampaignFinancialSummary(payload: CampaignPayload) {
    const offer = payload.offer;
    const fundingSource = (offer.fundingSource || "HOMYZ") as FundingSource;
    const currency = offer.currency || "SAR";
    const sampleBookingAmount = Math.max(1000, offer.minBookingAmount || 1000);
    const discountValue = typeof offer.discountValue === "number" ? offer.discountValue : 0;

    let totalDiscountAmount = 0;
    if (offer.discountType === "PERCENTAGE") {
      totalDiscountAmount = Math.round((sampleBookingAmount * discountValue) / 100);
      if (offer.maxDiscountPerBooking && offer.maxDiscountPerBooking > 0) {
        totalDiscountAmount = Math.min(totalDiscountAmount, Math.round(offer.maxDiscountPerBooking));
      }
    } else if (offer.discountType === "FIXED_AMOUNT") {
      totalDiscountAmount = Math.min(sampleBookingAmount, Math.round(discountValue));
    }

    const hostSharePercent =
      fundingSource === "HOMYZ" ? 0 : fundingSource === "HOST" ? 100 : (offer.hostSharePercent ?? 0);
    const platformSharePercent =
      fundingSource === "HOMYZ" ? 100 : fundingSource === "HOST" ? 0 : (offer.platformSharePercent ?? 100 - hostSharePercent);

    const hostContributionAmount =
      fundingSource === "HOMYZ"
        ? 0
        : fundingSource === "HOST"
        ? totalDiscountAmount
        : Math.round((totalDiscountAmount * hostSharePercent) / 100);
    const homyzContributionAmount = Math.max(0, totalDiscountAmount - hostContributionAmount);
    const estimatedNetAccommodationBase = Math.max(0, sampleBookingAmount - hostContributionAmount);

    return {
      fundingSource,
      hostSharePercent,
      platformSharePercent,
      financialConditions: {
        discountType: offer.discountType || null,
        discountValue: offer.discountValue ?? null,
        currency,
        maxDiscountPerBooking: offer.maxDiscountPerBooking ?? null,
        minBookingAmount: offer.minBookingAmount ?? null,
        minStayNights: offer.minStayNights ?? null,
        allowHostDiscountCombinations: Boolean(offer.allowHostDiscountCombinations),
        couponCode: offer.couponCode || null,
      },
      earningsPreview: {
        sampleBookingAmount,
        totalDiscountAmount,
        homyzContributionAmount,
        hostContributionAmount,
        estimatedNetAccommodationBase,
        currency,
      },
    };
  }

  private buildHostInvitationItem(params: {
    content: {
      id: string;
      status: CmsContentStatus;
      metadata: Prisma.JsonValue | null;
    };
    payload: CampaignPayload;
    effectiveStatus: CampaignEffectiveStatus;
    hostId: string;
    matchingListings: Array<{
      id: string;
      title: string;
      city: string | null;
      country: string | null;
      price: number;
      photos: string[];
    }>;
    currentParticipation?: HostParticipationRecord;
    resolvedAuthorization: {
      requiresHostAuthorization: boolean;
      authorizationStatus: HostAuthorizationState;
      status: HostParticipationStatus | "NOT_REQUIRED";
      acceptedListingIds: string[];
      pendingListingIds: string[];
      declinedListingIds: string[];
    };
  }): HostInvitationSummaryItem {
    const {
      content,
      payload,
      effectiveStatus,
      hostId,
      matchingListings,
      currentParticipation,
      resolvedAuthorization,
    } = params;
    const summary = this.buildCampaignFinancialSummary(payload);
    const requiresHostAuthorization = resolvedAuthorization.requiresHostAuthorization;
    const status = resolvedAuthorization.status;

    const acceptedSet = new Set(resolvedAuthorization.acceptedListingIds);
    const declinedSet = new Set(resolvedAuthorization.declinedListingIds);

    const discountSummary =
      payload.offer.discountType === "PERCENTAGE"
        ? `${payload.offer.discountValue}% off`
        : `${summary.financialConditions.currency} ${payload.offer.discountValue} off`;

    return {
      campaignId: content.id,
      campaignName: payload.campaignName,
      publicHeading: payload.publicHeading,
      subtitle: payload.subtitle || "",
      description: payload.description || "",
      coverImageUrl: payload.coverImageUrl || "",
      coverImageAlt: payload.coverImageAlt || payload.publicHeading || payload.campaignName,
      promotionalLabel: payload.promotionalLabel,
      campaignType: payload.campaignType,
      effectiveStatus,
      discountSummary,
      fundingSource: summary.fundingSource,
      requiresHostAuthorization,
      hostSharePercent: summary.hostSharePercent,
      platformSharePercent: summary.platformSharePercent,
      startAt: payload.schedule.startAt,
      endAt: payload.schedule.endAt,
      status,
      authorizationStatus: resolvedAuthorization.authorizationStatus,
      authorizedCount: resolvedAuthorization.acceptedListingIds.length,
      pendingCount: resolvedAuthorization.pendingListingIds.length,
      declinedCount: resolvedAuthorization.declinedListingIds.length,
      pendingListingIds: resolvedAuthorization.pendingListingIds,
      invitationId: currentParticipation ? `${content.id}:${hostId}` : null,
      acceptedListingIds: resolvedAuthorization.acceptedListingIds,
      declinedListingIds: resolvedAuthorization.declinedListingIds,
      respondedAt: currentParticipation?.respondedAt || null,
      invitationCampaignVersionId: currentParticipation?.invitationCampaignVersionId || null,
      financialConditions: summary.financialConditions,
      earningsPreview: summary.earningsPreview,
      eligibleProperties: matchingListings.map((l) => {
        let propertyAuthStatus: HostInvitationSummaryItem["eligibleProperties"][number]["authorizationStatus"] = "PLATFORM_FUNDED";
        if (requiresHostAuthorization) {
          if (resolvedAuthorization.authorizationStatus === "WITHDRAWN") {
            propertyAuthStatus = "WITHDRAWN";
          } else if (acceptedSet.has(l.id)) {
            propertyAuthStatus = "ACCEPTED";
          } else if (declinedSet.has(l.id)) {
            propertyAuthStatus = "DECLINED";
          } else {
            propertyAuthStatus = "PENDING";
          }
        }
        return {
          id: l.id,
          title: l.title,
          city: l.city,
          country: l.country,
          price: Math.round(l.price / 100),
          photo: Array.isArray(l.photos) && l.photos[0] ? l.photos[0] : null,
          authorizationStatus: propertyAuthStatus,
        };
      }),
    };
  }

  /**
   * Retrieves campaign invitations and participation history for a specific host.
   */
  async getHostCampaignInvitations(hostId: string): Promise<HostInvitationSummaryItem[]> {
    // Host invitations are created only for published campaigns. Drafts must
    // never leak into the Host dashboard as implied invitations.
    const contents = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
        status: { in: [CmsContentStatus.PUBLISHED, CmsContentStatus.UNPUBLISHED, CmsContentStatus.ARCHIVED] },
      },
      include: {
        publication: {
          include: {
            version: true,
          },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    // Fetch all host's non-deleted listings (active ones first; paused/inactive kept for historical invitations)
    const allHostListings = await prisma.listing.findMany({
      where: {
        hostId,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        city: true,
        country: true,
        price: true,
        photos: true,
        propertyType: true,
        isFeatured: true,
        amenities: true,
        published: true,
        status: true,
        isPaused: true,
      },
    });

    if (allHostListings.length === 0) return [];

    const activeHostListings = allHostListings.filter(
      (l) => l.published && l.status === ListingStatus.ACTIVE && !l.isPaused,
    );
    const activeHostListingMap = new Map(activeHostListings.map((l) => [l.id, l]));
    const allHostListingMap = new Map(allHostListings.map((l) => [l.id, l]));
    const results: HostInvitationSummaryItem[] = [];

    for (const content of contents) {
      const activePayloadRaw =
        content.publication?.version.payload ||
        content.versions[0]?.payload ||
        null;
      if (!activePayloadRaw) continue;

      let payload: CampaignPayload;
      try {
        payload = validateCampaignPayload(activePayloadRaw);
      } catch {
        continue;
      }
      if (payload.campaignType === "MARKETING") continue;

      const metadata = (content.metadata && typeof content.metadata === "object"
        ? content.metadata
        : {}) as Record<string, unknown>;
      const effectiveStatus = getCampaignEffectiveStatus({
        publicationState: content.status,
        paused: metadata.paused === true,
        schedule: payload.schedule,
      });

      const hostParticipations = ((metadata.hostParticipations as Record<string, HostParticipationRecord>) || {});
      const currentParticipation = hostParticipations[hostId];
      const fundingSource = payload.offer.fundingSource || "HOMYZ";

      const isLiveOrScheduled = effectiveStatus === "ACTIVE" || effectiveStatus === "SCHEDULED";

      // Historical (paused / expired / ended) campaigns are only surfaced if the Host actually
      // had a persisted participation or invitation record on this campaign.
      if (!isLiveOrScheduled && !currentParticipation) continue;

      // A host/shared active campaign is visible only after its real, persisted
      // invitation has been generated. Never fabricate a pending invitation
      // from a matching property.
      if (fundingSource !== "HOMYZ" && !currentParticipation) continue;

      // Determine matching properties for this Host
      const matchingListings: typeof activeHostListings = [];
      const selection = payload.propertySelection;

      if (selection.selectionMethod === "MANUAL") {
        for (const id of selection.manualPropertyIds || []) {
          const l = activeHostListingMap.get(id);
          if (l) matchingListings.push(l);
        }
      } else if (selection.selectionMethod === "AUTOMATIC") {
        for (const l of activeHostListings) {
          if (this.doesListingMatchFilter(l, selection.filters)) {
            matchingListings.push(l);
          }
        }
      } else {
        // HYBRID
        const manualIds = new Set(selection.manualPropertyIds || []);
        for (const id of selection.manualPropertyIds || []) {
          const l = activeHostListingMap.get(id);
          if (l) matchingListings.push(l);
        }
        for (const l of activeHostListings) {
          if (!manualIds.has(l.id) && this.doesListingMatchFilter(l, selection.filters)) {
            matchingListings.push(l);
          }
        }
      }

      // If historical campaign had previously invited listings that are no longer active, retain owned references
      if (matchingListings.length === 0 && currentParticipation) {
        const historicalIds = [
          ...(currentParticipation.acceptedListingIds || []),
          ...(currentParticipation.invitedListingIds || []),
          ...(currentParticipation.declinedListingIds || []),
        ];
        const seen = new Set<string>();
        for (const id of historicalIds) {
          if (seen.has(id)) continue;
          seen.add(id);
          const l = allHostListingMap.get(id);
          if (l) matchingListings.push(l);
        }
      }

      if (matchingListings.length === 0 && isLiveOrScheduled) continue;

      const resolvedAuthorization = await this.resolveHostAuthorizationStateForListings({
        campaignPayload: payload,
        listingIds: matchingListings.map((listing) => listing.id),
        hostRecord: currentParticipation,
        campaignId: content.id,
        publishedVersionId: content.publication?.version.id || null,
      });

      results.push(
        this.buildHostInvitationItem({
          content,
          payload,
          effectiveStatus,
          hostId,
          matchingListings,
          currentParticipation,
          resolvedAuthorization,
        }),
      );
    }

    return results;
  }

  /**
   * Server-validated lookup for a single campaign deep-link (?campaignId=...) for the authenticated Host.
   * Ensures unauthorized campaigns, drafts, or other hosts' records are never leaked.
   */
  async resolveHostCampaignInvitation(
    hostId: string,
    campaignId: string,
  ): Promise<{
    accessible: boolean;
    reasonCode:
      | "AVAILABLE"
      | "EXPIRED"
      | "PAUSED"
      | "ENDED_OR_ARCHIVED"
      | "WITHDRAWN"
      | "DECLINED"
      | "UNAVAILABLE_OR_UNAUTHORIZED";
    message: string;
    campaign: HostInvitationSummaryItem | null;
  }> {
    const content = await prisma.cmsContent.findUnique({
      where: { id: campaignId },
      include: {
        publication: { include: { version: true } },
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });

    if (
      !content ||
      content.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN ||
      content.status === CmsContentStatus.DRAFT
    ) {
      return {
        accessible: false,
        reasonCode: "UNAVAILABLE_OR_UNAUTHORIZED",
        message: "This campaign could not be found or is no longer available.",
        campaign: null,
      };
    }

    const hostItems = await this.getHostCampaignInvitations(hostId);
    const matched = hostItems.find((item) => item.campaignId === campaignId);

    if (matched) {
      if (matched.effectiveStatus === "EXPIRED") {
        return {
          accessible: true,
          reasonCode: "EXPIRED",
          message: `The campaign "${matched.publicHeading}" has expired.`,
          campaign: matched,
        };
      }
      if (matched.effectiveStatus === "PAUSED") {
        return {
          accessible: true,
          reasonCode: "PAUSED",
          message: `The campaign "${matched.publicHeading}" is currently paused by Homyz.`,
          campaign: matched,
        };
      }
      if (matched.effectiveStatus === "UNPUBLISHED") {
        return {
          accessible: true,
          reasonCode: "ENDED_OR_ARCHIVED",
          message: `The campaign "${matched.publicHeading}" has ended and is no longer active.`,
          campaign: matched,
        };
      }
      if (matched.status === "WITHDRAWN") {
        return {
          accessible: true,
          reasonCode: "WITHDRAWN",
          message: `You withdrew from "${matched.publicHeading}". It is listed in your Participation History.`,
          campaign: matched,
        };
      }
      if (matched.status === "DECLINED") {
        return {
          accessible: true,
          reasonCode: "DECLINED",
          message: `You declined "${matched.publicHeading}". You can still review its details in Participation History.`,
          campaign: matched,
        };
      }
      return {
        accessible: true,
        reasonCode: "AVAILABLE",
        message: "",
        campaign: matched,
      };
    }

    // Never expose campaign configuration or other hosts' participation when this host wasn't invited or eligible
    return {
      accessible: false,
      reasonCode: "UNAVAILABLE_OR_UNAUTHORIZED",
      message: "This campaign is no longer available or does not apply to your active properties.",
      campaign: null,
    };
  }

  /**
   * Records host authorization response for a campaign.
   */
  async recordHostParticipation(input: {
    campaignId: string;
    hostId: string;
    action: "ACCEPT" | "DECLINE" | "WITHDRAW";
    listingIds?: string[];
    termsAcknowledged?: boolean;
    notes?: string;
  }): Promise<HostParticipationRecord> {
    const { campaignId, hostId, action, listingIds, termsAcknowledged, notes } = input;

    const content = await prisma.cmsContent.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        metadata: true,
        publication: { select: { version: { select: { id: true, payload: true } } } },
      },
    });

    if (!content) {
      throw AppError.notFound("Campaign not found");
    }

    const meta = (content.metadata && typeof content.metadata === "object"
      ? { ...content.metadata }
      : {}) as Record<string, unknown>;

    const hostParticipations = {
      ...((meta.hostParticipations as Record<string, HostParticipationRecord>) || {}),
    } as Record<string, HostParticipationRecord>;

    const previous = hostParticipations[hostId];
    const now = new Date().toISOString();
    let newStatus: HostParticipationStatus = "PENDING";
    let accepted: string[] = [];
    let declined: string[] = [];

    const publication = content.publication;
    if (!publication || publication.version.payload == null) {
      throw AppError.badRequest("Only a published financial campaign can be managed by a host.");
    }
    const payload = validateCampaignPayload(publication.version.payload);
    if (payload.campaignType === "MARKETING") {
      throw AppError.badRequest("Marketing campaigns do not require host participation.");
    }
    const eligible = await this.resolveAllCampaignProperties({
      campaignPayload: payload,
      hostParticipations,
      campaignId: content.id,
      publishedVersionId: publication.version.id,
      publicOnly: false,
    });
    const hostEligibleListingIds = new Set(
      eligible.properties
        .filter((property) => property.hostId === hostId && property.stageAEligible)
        .map((property) => property.id),
    );
    if (hostEligibleListingIds.size === 0 && action !== "WITHDRAW") {
      throw AppError.forbidden("You do not have an eligible property for this campaign.");
    }
    if (hostEligibleListingIds.size === 0 && action === "WITHDRAW" && !previous) {
      throw AppError.forbidden("You do not have an active participation record for this campaign.");
    }
    const requestedListingIds = [...new Set((listingIds || []).filter(Boolean))];
    if (requestedListingIds.some((id) => !hostEligibleListingIds.has(id))) {
      throw AppError.forbidden("A campaign response can only include your eligible properties.");
    }

    const termsCheck = await this.doesConsentMatchCampaignTerms({
      hostRecord: previous,
      campaignPayload: payload,
      campaignId: content.id,
      publishedVersionId: publication.version.id,
    });
    const currentMaterialFingerprint = getCampaignMaterialTermsFingerprint(payload);
    const existingValidAccepted =
      previous &&
      previous.status !== "WITHDRAWN" &&
      previous.status !== "DECLINED" &&
      previous.termsAcknowledged === true &&
      termsCheck.hasPriorAcceptance &&
      termsCheck.matches
        ? (previous.acceptedListingIds || []).filter((id) => hostEligibleListingIds.has(id))
        : [];
    const existingDeclined =
      previous && termsCheck.matches
        ? (previous.declinedListingIds || []).filter((id) => hostEligibleListingIds.has(id))
        : [];

    let acceptedCampaignVersionId: string | null = null;
    let storedTermsAcknowledged = Boolean(termsAcknowledged);
    let storedFingerprint: string | null = null;

    if (action === "ACCEPT") {
      if ((payload.offer.fundingSource === "HOST" || payload.offer.fundingSource === "SHARED") && !termsAcknowledged) {
        throw AppError.validation("Financial campaign terms must be acknowledged before accepting.");
      }
      if (requestedListingIds.length === 0 && existingValidAccepted.length === 0) {
        throw AppError.validation("Select at least one eligible property before accepting.");
      }
      accepted = [...new Set([...existingValidAccepted, ...requestedListingIds])];
      declined = existingDeclined.filter((id) => !accepted.includes(id));
      acceptedCampaignVersionId = publication.version.id;
      storedTermsAcknowledged = true;
      storedFingerprint = currentMaterialFingerprint;
      newStatus = "ACCEPTED";
    } else if (action === "DECLINE") {
      const decliningOnlyPending =
        requestedListingIds.length > 0 &&
        existingValidAccepted.length > 0 &&
        requestedListingIds.every((id) => !existingValidAccepted.includes(id));

      if (decliningOnlyPending) {
        // Host declined newly added pending properties while preserving previously
        // authorized properties under identical material terms.
        accepted = [...existingValidAccepted];
        declined = [...new Set([...existingDeclined, ...requestedListingIds])];
        acceptedCampaignVersionId = previous?.acceptedCampaignVersionId || publication.version.id;
        storedTermsAcknowledged = true;
        storedFingerprint = currentMaterialFingerprint;
        newStatus = "ACCEPTED";
      } else {
        newStatus = "DECLINED";
        accepted = [];
        declined = requestedListingIds.length > 0 ? requestedListingIds : [...hostEligibleListingIds];
        acceptedCampaignVersionId = null;
        storedTermsAcknowledged = Boolean(termsAcknowledged);
        storedFingerprint = null;
      }
    } else if (action === "WITHDRAW") {
      newStatus = "WITHDRAWN";
      accepted = [];
      declined = [];
      acceptedCampaignVersionId = null;
      storedTermsAcknowledged = false;
      storedFingerprint = null;
    }

    const record: HostParticipationRecord = {
      hostId,
      status: newStatus,
      invitedListingIds:
        previous?.invitedListingIds?.length
          ? [...new Set([...previous.invitedListingIds, ...hostEligibleListingIds])]
          : [...hostEligibleListingIds],
      acceptedListingIds: accepted,
      declinedListingIds: declined,
      previousAcceptedListingIds: previous?.previousAcceptedListingIds || [],
      termsAcknowledged: storedTermsAcknowledged,
      invitationCampaignVersionId: publication.version.id,
      acceptedCampaignVersionId,
      acceptedFinancialTermsFingerprint: storedFingerprint,
      invitedAt: previous?.invitedAt || now,
      lastNotifiedAt: previous?.lastNotifiedAt || now,
      lastReminderAt: previous?.lastReminderAt || null,
      termsUpdatedAt: action === "ACCEPT" ? null : (previous?.termsUpdatedAt || null),
      respondedAt: now,
      updatedAt: now,
      notes: notes || null,
    };

    hostParticipations[hostId] = record;
    meta.hostParticipations = hostParticipations;

    await prisma.cmsContent.update({
      where: { id: campaignId },
      data: {
        metadata: meta as Prisma.InputJsonValue,
      },
    });

    if (action === "ACCEPT") {
      await notificationService
        .sendCampaignLifecycleNotification({
          hostId,
          campaignId,
          campaignName: payload.publicHeading || payload.campaignName,
          event: "PARTICIPATION_ACCEPTED",
          invitationId: `${campaignId}:${hostId}`,
          eventScopeKey: publication.version.id,
        })
        .catch(() => undefined);
    }

    return record;
  }

  /**
   * Checks if an in-memory listing matches automatic filter criteria.
   */
  private doesListingMatchFilter(
    listing: {
      city: string | null;
      country: string | null;
      price: number;
      propertyType: string | null;
      isFeatured: boolean;
      amenities: string[];
    },
    filters?: PropertyFilter | null
  ): boolean {
    if (!filters) return true;

    if (filters.country?.trim()) {
      if (
        !listing.country ||
        !listing.country.toLowerCase().includes(filters.country.trim().toLowerCase())
      ) {
        return false;
      }
    }

    if (filters.city?.trim()) {
      if (
        !listing.city ||
        !listing.city.toLowerCase().includes(filters.city.trim().toLowerCase())
      ) {
        return false;
      }
    }

    if (filters.category?.trim()) {
      if (
        !listing.propertyType ||
        !listing.propertyType.toLowerCase().includes(filters.category.trim().toLowerCase())
      ) {
        return false;
      }
    }

    if (filters.featuredOnly && !listing.isFeatured) {
      return false;
    }

    if (Array.isArray(filters.amenities) && filters.amenities.length > 0) {
      const listingAmenities = new Set(listing.amenities || []);
      const hasAll = filters.amenities.every((a) => listingAmenities.has(a));
      if (!hasAll) return false;
    }

    const sarPrice = listing.price / 100;
    if (filters.minPrice !== null && filters.minPrice !== undefined && sarPrice < filters.minPrice) {
      return false;
    }
    if (filters.maxPrice !== null && filters.maxPrice !== undefined && sarPrice > filters.maxPrice) {
      return false;
    }

    return true;
  }
}

export const campaignEligibilityService = new CampaignEligibilityService();
