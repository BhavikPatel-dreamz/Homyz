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
   * Evaluates Stage B readiness:
   * Marketing campaigns are NOT_APPLICABLE.
   * Homyz-funded campaigns are automatically READY.
   * Host or Shared funded campaigns require explicit Host authorization.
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

    // For HOST or SHARED funding, check Host authorization record
    const hostRecord = hostParticipations?.[hostId];
    if (!hostRecord) {
      return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
    }

    if (hostRecord.status === "DECLINED" || hostRecord.status === "WITHDRAWN") {
      return { status: "HOST_DECLINED", isReady: false };
    }

    if (hostRecord.status === "ACCEPTED") {
      if (hostRecord.termsAcknowledged !== true) {
        return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      }
      const isListingAccepted = hostRecord.acceptedListingIds?.includes(listingId) === true;
      if (!isListingAccepted) {
        return hostRecord.declinedListingIds?.includes(listingId)
          ? { status: "HOST_DECLINED", isReady: false }
          : { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      }

      const currentTermsFingerprint = getCampaignFinancialTermsFingerprint(input.campaignPayload);
      const storedTermsFingerprint = hostRecord.acceptedFinancialTermsFingerprint;
      if (storedTermsFingerprint) {
        return storedTermsFingerprint === currentTermsFingerprint
          ? { status: "READY", isReady: true }
          : { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      }

      // Legacy acceptances did not persist a financial-terms fingerprint.
      // Recover it from the immutable accepted revision so editorial-only
      // republishes remain valid without trusting a stale version ID.
      if (!input.publishedVersionId || hostRecord.acceptedCampaignVersionId === input.publishedVersionId) {
        return { status: "READY", isReady: true };
      }
      if (!input.campaignId || !hostRecord.acceptedCampaignVersionId) {
        return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      }
      const acceptedVersion = await prisma.cmsContentVersion.findFirst({
        where: { id: hostRecord.acceptedCampaignVersionId, contentId: input.campaignId },
        select: { payload: true },
      });
      if (!acceptedVersion) return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      try {
        return getCampaignFinancialTermsFingerprint(validateCampaignPayload(acceptedVersion.payload)) === currentTermsFingerprint
          ? { status: "READY", isReady: true }
          : { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      } catch {
        return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
      }
    }

    return { status: "AWAITING_HOST_AUTHORIZATION", isReady: false };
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
  }): Promise<{ invitationsCreated: number; remindersSent: number; hosts: number }> {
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
      return { invitationsCreated: 0, remindersSent: 0, hosts: 0 };
    }

    const metadata = (content.metadata && typeof content.metadata === "object" && !Array.isArray(content.metadata)
      ? { ...content.metadata }
      : {}) as Record<string, unknown>;
    const existing = {
      ...((metadata.hostParticipations as Record<string, HostParticipationRecord>) || {}),
    } as Record<string, HostParticipationRecord>;
    const eligibility = await this.resolveCampaignProperties({
      campaignPayload: payload,
      hostParticipations: existing,
      campaignId: content.id,
      publishedVersionId: content.publication.version.id,
      page: 1,
      limit: 100,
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

    const now = new Date().toISOString();
    const notifications: Array<{ hostId: string; remind: boolean; reason: "NEW_INVITATION" | "TERMS_UPDATED" | "REMINDER" }> = [];
    let invitationsCreated = 0;
    let remindersSent = 0;
    let participationSnapshotBackfilled = false;
    const currentTermsFingerprint = getCampaignFinancialTermsFingerprint(payload);
    const legacyTermsFingerprints = new Map<string, string | null>();
    const resolveLegacyTermsFingerprint = async (versionId: string | null | undefined) => {
      if (!versionId) return null;
      const cached = legacyTermsFingerprints.get(versionId);
      if (cached !== undefined) return cached;
      const version = await prisma.cmsContentVersion.findFirst({
        where: { id: versionId, contentId: content.id },
        select: { payload: true },
      });
      let fingerprint: string | null = null;
      try {
        fingerprint = version ? getCampaignFinancialTermsFingerprint(validateCampaignPayload(version.payload)) : null;
      } catch {
        fingerprint = null;
      }
      legacyTermsFingerprints.set(versionId, fingerprint);
      return fingerprint;
    };
    for (const [hostId, listingIds] of invitedByHost) {
      const previous = existing[hostId];
      const currentListingIds = [...new Set(listingIds)].sort();
      const previouslyInvited = previous
        ? [...(previous.invitedListingIds?.length ? previous.invitedListingIds : currentListingIds)].sort()
        : [];
      const acceptedTermsFingerprint = previous?.acceptedFinancialTermsFingerprint
        || await resolveLegacyTermsFingerprint(previous?.acceptedCampaignVersionId);
      const termsChanged = Boolean(
        previous?.status === "ACCEPTED"
        && acceptedTermsFingerprint !== currentTermsFingerprint,
      );
      const scopeChanged = previouslyInvited.length !== currentListingIds.length ||
        previouslyInvited.some((id, index) => id !== currentListingIds[index]);
      const needsInvitation = !previous || termsChanged;

      if (needsInvitation) {
        existing[hostId] = {
          hostId,
          status: "PENDING",
          invitedListingIds: currentListingIds,
          acceptedListingIds: [],
          declinedListingIds: [],
          termsAcknowledged: false,
          invitationCampaignVersionId: content.publication.version.id,
          acceptedCampaignVersionId: null,
          acceptedFinancialTermsFingerprint: null,
          invitedAt: now,
          lastNotifiedAt: now,
          respondedAt: null,
          updatedAt: now,
          notes: null,
        };
        invitationsCreated++;
        notifications.push({ hostId, remind: false, reason: termsChanged ? "TERMS_UPDATED" : "NEW_INVITATION" });
      } else if (previous.status === "ACCEPTED" && scopeChanged) {
        // Keep consent for listings the Host already accepted. Newly selected
        // listings remain pending until expressly accepted; an editorial
        // republish must never revoke valid consent for the existing scope.
        const acceptedListingIds = previous.acceptedListingIds.filter((id) => currentListingIds.includes(id));
        const declinedListingIds = previous.declinedListingIds.filter((id) => currentListingIds.includes(id));
        existing[hostId] = {
          ...previous,
          invitedListingIds: currentListingIds,
          acceptedListingIds,
          declinedListingIds,
          acceptedFinancialTermsFingerprint: currentTermsFingerprint,
          invitationCampaignVersionId: content.publication.version.id,
          updatedAt: now,
        };
        invitationsCreated++;
        notifications.push({ hostId, remind: false, reason: "NEW_INVITATION" });
      } else if (previous.status === "ACCEPTED" && acceptedTermsFingerprint === currentTermsFingerprint) {
        // Backfill the consent scope while preserving a legitimate legacy
        // acceptance across editorial-only revisions.
        existing[hostId] = {
          ...previous,
          invitedListingIds: currentListingIds,
          invitationCampaignVersionId: content.publication.version.id,
          acceptedFinancialTermsFingerprint: currentTermsFingerprint,
          updatedAt: now,
        };
        participationSnapshotBackfilled = true;
      } else if (input.resend && previous.status === "PENDING") {
        existing[hostId] = { ...previous, lastNotifiedAt: now, updatedAt: now };
        remindersSent++;
        notifications.push({ hostId, remind: true, reason: "REMINDER" });
      } else if (previous && !previous.invitationCampaignVersionId) {
        // Backfill the snapshot without changing a legacy host decision.
        existing[hostId] = {
          ...previous,
          invitedListingIds: currentListingIds,
          invitationCampaignVersionId: previous.acceptedCampaignVersionId || content.publication.version.id,
          updatedAt: now,
        };
        participationSnapshotBackfilled = true;
      }
    }

    if (invitationsCreated || remindersSent || participationSnapshotBackfilled) {
      metadata.hostParticipations = existing;
      await prisma.cmsContent.update({
        where: { id: content.id },
        data: { metadata: metadata as Prisma.InputJsonValue },
      });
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

    return { invitationsCreated, remindersSent, hosts: invitedByHost.size };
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
    const eligibility = await this.resolveCampaignProperties({
      campaignPayload: payload,
      hostParticipations: participations,
      campaignId: content.id,
      publishedVersionId: content.publication?.version.id,
      page: 1,
      limit: 100,
      publicOnly: false,
    });
    const hostMap = new Map<string, CampaignParticipationDetails["hosts"][number]>();
    for (const property of eligibility.properties) {
      const record = participations[property.hostId];
      const host = hostMap.get(property.hostId) || {
        hostId: property.hostId,
        hostName: property.hostName,
        status: record?.status || "PENDING",
        invitedListingIds: record?.invitedListingIds || [],
        acceptedListingIds: record?.acceptedListingIds || [],
        declinedListingIds: record?.declinedListingIds || [],
        invitationCampaignVersionId: record?.invitationCampaignVersionId || null,
        respondedAt: record?.respondedAt || null,
        properties: [],
      };
      host.properties.push({
        id: property.id,
        title: property.title,
        city: property.city,
        country: property.country,
        stageBStatus: property.stageBStatus,
      });
      hostMap.set(property.hostId, host);
    }
    const hosts = [...hostMap.values()];
    const requiresHostAuthorization = payload.campaignType !== "MARKETING" &&
      (payload.offer.fundingSource === "HOST" || payload.offer.fundingSource === "SHARED");
    return {
      campaignId: content.id,
      campaignName: payload.campaignName,
      campaignVersionId: content.publication?.version.id || null,
      requiresHostAuthorization,
      summary: {
        selectedProperties: eligibility.summary.eligiblePropertiesCount,
        financiallyEligibleProperties: eligibility.summary.financiallyReadyCount,
        pendingInvitations: hosts.filter((host) => host.status === "PENDING").length,
        acceptedProperties: eligibility.properties.filter((property) => property.stageBStatus === "READY").length,
        declinedProperties: eligibility.properties.filter((property) => property.stageBStatus === "HOST_DECLINED").length,
        withdrawnParticipations: hosts.filter((host) => host.status === "WITHDRAWN").length,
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
  }): HostInvitationSummaryItem {
    const { content, payload, effectiveStatus, hostId, matchingListings, currentParticipation } = params;
    const summary = this.buildCampaignFinancialSummary(payload);
    const requiresHostAuthorization = summary.fundingSource !== "HOMYZ";
    const status: HostInvitationSummaryItem["status"] = !requiresHostAuthorization
      ? "NOT_REQUIRED"
      : currentParticipation?.status || "PENDING";

    const acceptedSet = new Set(currentParticipation?.acceptedListingIds || []);
    const declinedSet = new Set(currentParticipation?.declinedListingIds || []);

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
      invitationId: currentParticipation ? `${content.id}:${hostId}` : null,
      acceptedListingIds: requiresHostAuthorization
        ? (currentParticipation?.acceptedListingIds || [])
        : matchingListings.map((l) => l.id),
      declinedListingIds: currentParticipation?.declinedListingIds || [],
      respondedAt: currentParticipation?.respondedAt || null,
      invitationCampaignVersionId: currentParticipation?.invitationCampaignVersionId || null,
      financialConditions: summary.financialConditions,
      earningsPreview: summary.earningsPreview,
      eligibleProperties: matchingListings.map((l) => {
        let authorizationStatus: HostInvitationSummaryItem["eligibleProperties"][number]["authorizationStatus"] = "PLATFORM_FUNDED";
        if (requiresHostAuthorization) {
          if (status === "WITHDRAWN") {
            authorizationStatus = "WITHDRAWN";
          } else if (status === "DECLINED" || declinedSet.has(l.id)) {
            authorizationStatus = "DECLINED";
          } else if (status === "ACCEPTED" && acceptedSet.has(l.id)) {
            authorizationStatus = "ACCEPTED";
          } else if (status === "ACCEPTED") {
            authorizationStatus = "PENDING";
          } else {
            authorizationStatus = "PENDING";
          }
        }
        return {
          id: l.id,
          title: l.title,
          city: l.city,
          country: l.country,
          price: Math.round(l.price / 100),
          photo: Array.isArray(l.photos) && l.photos[0] ? l.photos[0] : null,
          authorizationStatus,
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

      results.push(
        this.buildHostInvitationItem({
          content,
          payload,
          effectiveStatus,
          hostId,
          matchingListings,
          currentParticipation,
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
      throw new Error("Campaign not found");
    }

    const meta = (content.metadata && typeof content.metadata === "object"
      ? { ...content.metadata }
      : {}) as Record<string, unknown>;

    const hostParticipations = {
      ...((meta.hostParticipations as Record<string, HostParticipationRecord>) || {}),
    } as Record<string, HostParticipationRecord>;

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
    const eligible = await this.resolveCampaignProperties({
      campaignPayload: payload,
      hostParticipations,
      campaignId: content.id,
      publishedVersionId: publication.version.id,
      page: 1,
      limit: 100,
      publicOnly: false,
    });
    const hostEligibleListingIds = new Set(
      eligible.properties
        .filter((property) => property.hostId === hostId && property.stageAEligible)
        .map((property) => property.id),
    );
    if (hostEligibleListingIds.size === 0) {
      throw AppError.forbidden("You do not have an eligible property for this campaign.");
    }
    const requestedListingIds = [...new Set((listingIds || []).filter(Boolean))];
    if (requestedListingIds.some((id) => !hostEligibleListingIds.has(id))) {
      throw AppError.forbidden("A campaign response can only include your eligible properties.");
    }

    let acceptedCampaignVersionId: string | null = null;
    if (action === "ACCEPT") {
      if ((payload.offer.fundingSource === "HOST" || payload.offer.fundingSource === "SHARED") && !termsAcknowledged) {
        throw AppError.validation("Financial campaign terms must be acknowledged before accepting.");
      }
      acceptedCampaignVersionId = publication.version.id;
      newStatus = "ACCEPTED";
      if (requestedListingIds.length === 0) {
        throw AppError.validation("Select at least one eligible property before accepting.");
      }
      accepted = requestedListingIds;
      declined = [];
    } else if (action === "DECLINE") {
      newStatus = "DECLINED";
      accepted = [];
      declined = requestedListingIds.length > 0 ? requestedListingIds : [...hostEligibleListingIds];
    } else if (action === "WITHDRAW") {
      newStatus = "WITHDRAWN";
      accepted = [];
      declined = [];
    }

    const record: HostParticipationRecord = {
      hostId,
      status: newStatus,
      invitedListingIds: hostParticipations[hostId]?.invitedListingIds || [...hostEligibleListingIds],
      acceptedListingIds: accepted,
      declinedListingIds: declined,
      termsAcknowledged: Boolean(termsAcknowledged),
      invitationCampaignVersionId: publication.version.id,
      acceptedCampaignVersionId,
      acceptedFinancialTermsFingerprint: action === "ACCEPT"
        ? getCampaignFinancialTermsFingerprint(payload)
        : null,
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
