import { CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import { financialCampaignDiscountsEnabled } from "@/services/campaign-discount.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { formatDiscountSummary, getCampaignEffectiveStatus, hasCampaignAppearanceConfig, resolveCampaignAppearance, type CampaignAppearance, type CampaignPayload, type HostParticipationRecord, validateCampaignPayload } from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";

export type PublicCampaignContext = {
  id: string;
  versionId: string;
  heading: string;
  subtitle: string;
  description: string;
  coverImageUrl: string;
  coverImageAlt: string;
  appearance: CampaignAppearance;
  appearanceConfigured: boolean;
  promotionalLabel?: string;
  offerDescription?: string;
  campaignType: CampaignPayload["campaignType"];
  cta: CampaignPayload["cta"];
  schedule: CampaignPayload["schedule"];
  minStayNights?: number | null;
  minBookingAmount?: number | null;
  maxDiscountAmount?: number | null;
  currency?: string | null;
  /** A coupon campaign code is public only after this service has confirmed
   * the campaign is published, active, audience-eligible, and listing-eligible. */
  couponCode?: string | null;
};

export type PublicCampaignResults = {
  campaign: PublicCampaignContext;
  listingIds: string[];
  total: number;
  page: number;
  totalPages: number;
};

function metadataRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function publicOfferDescription(payload: CampaignPayload): string | undefined {
  if (payload.campaignType === "MARKETING") return undefined;
  if (payload.campaignType === "COUPON") {
    const discount = formatDiscountSummary(payload.offer, payload.campaignType);
    return discount === "No financial discount" ? "Eligible guests can apply this offer at checkout." : `${discount} with coupon`;
  }
  const discount = formatDiscountSummary(payload.offer, payload.campaignType);
  return discount === "No financial discount" ? payload.promotionalLabel || undefined : `${discount} eligible stays`;
}

function toContext(id: string, versionId: string, payload: CampaignPayload, appearanceConfigured: boolean): PublicCampaignContext {
  return {
    id,
    versionId,
    heading: payload.publicHeading,
    subtitle: payload.subtitle,
    description: payload.description,
    coverImageUrl: payload.coverImageUrl,
    coverImageAlt: payload.coverImageAlt || payload.publicHeading,
    appearance: resolveCampaignAppearance(payload.appearance),
    appearanceConfigured,
    promotionalLabel: payload.promotionalLabel || undefined,
    offerDescription: publicOfferDescription(payload),
    campaignType: payload.campaignType,
    cta: payload.cta,
    schedule: payload.schedule,
    minStayNights: payload.offer.minStayNights,
    minBookingAmount: payload.offer.minBookingAmount,
    maxDiscountAmount: payload.offer.maxDiscountPerBooking,
    currency: payload.offer.currency,
    couponCode: payload.campaignType === "COUPON" ? payload.offer.couponCode : null,
  };
}

class CampaignPublicService {
  /**
   * Returns only public campaign presentation metadata.  Eligibility and
   * financial application remain scoped to the listing endpoints, which have
   * the visitor and listing context required to make those decisions.
   */
  async listPublicCampaigns(limit = 50): Promise<PublicCampaignContext[]> {
    const campaigns = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
        status: CmsContentStatus.PUBLISHED,
        publication: { isNot: null },
      },
      select: {
        id: true,
        metadata: true,
        publication: { select: { version: { select: { id: true, payload: true } } } },
      },
      orderBy: { updatedAt: "desc" },
      take: Math.min(Math.max(1, limit), 50),
    });

    return campaigns.flatMap((campaign) => {
      const publication = campaign.publication;
      if (!publication) return [];
      try {
        const payload = validateCampaignPayload(publication.version.payload);
        const metadata = metadataRecord(campaign.metadata);
        if (getCampaignEffectiveStatus({
          publicationState: CmsContentStatus.PUBLISHED,
          paused: metadata.paused === true,
          schedule: payload.schedule,
        }) !== "ACTIVE") {
          return [];
        }
        if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) {
          return [];
        }
        return [toContext(campaign.id, publication.version.id, payload, hasCampaignAppearanceConfig(publication.version.payload))];
      } catch {
        // A legacy invalid revision must never become a public campaign.
        return [];
      }
    });
  }

  async getPublishedCampaignResults(input: {
    campaignId: string;
    visitorCountry?: string | null;
    guestId?: string | null;
    destination?: string | null;
    country?: string | null;
    page?: number;
    limit?: number;
  }): Promise<PublicCampaignResults | null> {
    const campaign = await prisma.cmsContent.findUnique({
      where: { id: input.campaignId },
      include: { publication: { include: { version: true } } },
    });
    if (!campaign || campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN || campaign.status !== CmsContentStatus.PUBLISHED || !campaign.publication) return null;

    let payload: CampaignPayload;
    try {
      payload = validateCampaignPayload(campaign.publication.version.payload);
    } catch {
      return null;
    }
    const metadata = metadataRecord(campaign.metadata);
    if (getCampaignEffectiveStatus({ publicationState: campaign.status, paused: metadata.paused === true, schedule: payload.schedule }) !== "ACTIVE") return null;
    if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) return null;
    const audience = await campaignEligibilityService.evaluateGuestAudience(payload.audience, {
      guestId: input.guestId ?? undefined,
      visitorCountry: input.visitorCountry ?? undefined,
    });
    if (!audience.eligible) return null;

    const hostParticipations = metadata.hostParticipations && typeof metadata.hostParticipations === "object"
      ? metadata.hostParticipations as Record<string, HostParticipationRecord>
      : {};
    // The shared eligibility resolver is paginated. Aggregate its bounded
    // pages before applying public-result pagination so a campaign never
    // silently drops otherwise eligible listings after the first 100.
    const firstEligible = await campaignEligibilityService.resolveCampaignProperties({
      campaignPayload: payload,
      hostParticipations,
      campaignId: campaign.id,
      publishedVersionId: campaign.publication.version.id,
      publicOnly: true,
      page: 1,
      limit: 100,
    });
    const eligibleProperties = [...firstEligible.properties];
    for (let eligibilityPage = 2; eligibleProperties.length < firstEligible.total; eligibilityPage += 1) {
      const next = await campaignEligibilityService.resolveCampaignProperties({
        campaignPayload: payload,
        hostParticipations,
        campaignId: campaign.id,
        publishedVersionId: campaign.publication.version.id,
        publicOnly: true,
        page: eligibilityPage,
        limit: 100,
      });
      if (!next.properties.length) break;
      eligibleProperties.push(...next.properties);
    }
    const page = Math.max(1, input.page || 1);
    const limit = Math.max(1, Math.min(50, input.limit || 20));
    const destination = input.destination?.trim().toLocaleLowerCase();
    const country = input.country?.trim().toLocaleLowerCase();
    const matchingProperties = destination
      ? eligibleProperties.filter((property) =>
          property.city?.trim().toLocaleLowerCase() === destination &&
          (!country || property.country?.trim().toLocaleLowerCase() === country),
        )
      : eligibleProperties;
    const ids = matchingProperties.map((property) => property.id);
    const start = (page - 1) * limit;
    return {
      campaign: toContext(campaign.id, campaign.publication.version.id, payload, hasCampaignAppearanceConfig(campaign.publication.version.payload)),
      listingIds: ids.slice(start, start + limit),
      total: matchingProperties.length,
      page,
      totalPages: Math.max(1, Math.ceil(matchingProperties.length / limit)),
    };
  }

  async getPublishedCampaignForListing(input: {
    campaignId: string;
    listingId: string;
    visitorCountry?: string | null;
    guestId?: string | null;
  }): Promise<PublicCampaignContext | null> {
    const first = await this.getPublishedCampaignResults({ ...input, page: 1, limit: 100 });
    if (!first) return null;
    if (first.listingIds.includes(input.listingId)) return first.campaign;
    for (let page = 2; page <= first.totalPages; page += 1) {
      const next = await this.getPublishedCampaignResults({ ...input, page, limit: 100 });
      if (next?.listingIds.includes(input.listingId)) return next.campaign;
    }
    return null;
  }
}

export const campaignPublicService = new CampaignPublicService();
