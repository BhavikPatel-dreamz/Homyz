import "server-only";

import { createHash } from "node:crypto";
import { CampaignRedemptionStatus, CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/api/errors";
import { getCampaignEffectiveStatus, type CampaignType, validateCampaignPayload } from "@/lib/cms/campaign-registry";
import { prisma } from "@/lib/db/prisma";

export const CAMPAIGN_ANALYTICS_EVENT_TYPES = [
  "IMPRESSION",
  "CTA_CLICK",
  "PROPERTY_CLICK",
  "BOOKING_INITIATED",
  "BOOKING_CONFIRMED",
  "REDEMPTION_CONFIRMED",
] as const;

export type CampaignAnalyticsEventType = (typeof CAMPAIGN_ANALYTICS_EVENT_TYPES)[number];

export type CampaignAnalyticsFilters = {
  campaignId?: string | null;
  campaignType?: CampaignType | "ALL" | null;
  from?: string | null;
  to?: string | null;
};

const EVENT_SET = new Set<string>(CAMPAIGN_ANALYTICS_EVENT_TYPES);
const hash = (value: string) => createHash("sha256")
  .update(`${process.env.LISTING_ANALYTICS_HASH_SALT || "homyz-campaign-analytics"}:${value}`)
  .digest("hex");

function parseDate(value: string | null | undefined, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw AppError.validation("Invalid analytics date filter.");
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (endOfDay) date.setUTCHours(23, 59, 59, 999);
    else date.setUTCHours(0, 0, 0, 0);
  }
  return date;
}

function isBot(userAgent: string | null | undefined) {
  return /bot|crawler|spider|slurp|headless|lighthouse|preview/i.test(userAgent || "");
}

function validSessionId(value: string | null | undefined) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{16,160}$/.test(value) ? value : null;
}

function dayKey(date: Date) { return date.toISOString().slice(0, 10); }

function campaignTypeFor(payload: unknown): CampaignType | null {
  try { return validateCampaignPayload(payload).campaignType; } catch { return null; }
}

type CampaignRecord = {
  id: string;
  title: string;
  status: CmsContentStatus;
  metadata: unknown;
  publication: { version: { payload: unknown } } | null;
};

function activePublicCampaign(record: CampaignRecord) {
  if (record.status !== CmsContentStatus.PUBLISHED || !record.publication) return false;
  try {
    const payload = validateCampaignPayload(record.publication.version.payload);
    const metadata = record.metadata && typeof record.metadata === "object" && !Array.isArray(record.metadata)
      ? record.metadata as Record<string, unknown> : {};
    return getCampaignEffectiveStatus({
      publicationState: record.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    }) === "ACTIVE";
  } catch { return false; }
}

export async function recordCampaignAnalyticsEvent(input: {
  campaignId: string;
  eventType: CampaignAnalyticsEventType;
  listingId?: string | null;
  bookingId?: string | null;
  sessionId?: string | null;
  userAgent?: string | null;
  dedupeScope?: string | null;
}) {
  if (!EVENT_SET.has(input.eventType)) return { recorded: false };
  if (isBot(input.userAgent)) return { recorded: false };
  const campaign = await prisma.cmsContent.findUnique({
    where: { id: input.campaignId },
    select: { id: true, title: true, status: true, metadata: true, publication: { select: { version: { select: { payload: true } } } } },
  }) as CampaignRecord | null;
  if (!campaign || !activePublicCampaign(campaign)) return { recorded: false };

  const sessionId = validSessionId(input.sessionId);
  // Browser events require a generated anonymous session. Authoritative backend
  // confirmation events use the booking identifier as their idempotency source.
  if (!sessionId && !input.bookingId) return { recorded: false };
  const occurredAt = new Date();
  const scope = input.dedupeScope || dayKey(occurredAt);
  const dedupeKey = hash([input.eventType, input.campaignId, input.listingId || "", input.bookingId || "", sessionId || "", scope].join(":"));
  // Browser telemetry is deliberately best-effort and can be retried by the
  // network or mounted twice during a client navigation. Let PostgreSQL ignore
  // an existing dedupe key instead of issuing a failing insert (P2002), which
  // otherwise pollutes server logs even though the event is correctly unique.
  const result = await prisma.campaignAnalyticsEvent.createMany({
    data: {
      campaignId: input.campaignId,
      eventType: input.eventType,
      listingId: input.listingId || null,
      bookingId: input.bookingId || null,
      sessionHash: sessionId ? hash(sessionId) : null,
      dedupeKey,
      occurredAt,
    },
    skipDuplicates: true,
  });
  return result.count === 1
    ? { recorded: true }
    : { recorded: false, deduplicated: true };
}

export async function recordCampaignRedemptionAnalyticsEvent(input: {
  tx: Prisma.TransactionClient;
  campaignId: string;
  bookingId: string;
  listingId?: string | null;
}) {
  const dedupeKey = hash(`REDEMPTION_CONFIRMED:${input.campaignId}:${input.bookingId}`);
  await input.tx.campaignAnalyticsEvent.upsert({
    where: { dedupeKey },
    update: {},
    create: {
      campaignId: input.campaignId,
      eventType: "REDEMPTION_CONFIRMED",
      bookingId: input.bookingId,
      listingId: input.listingId || null,
      dedupeKey,
    },
  });
}

class CampaignAnalyticsService {
  async getDashboard(filters: CampaignAnalyticsFilters = {}) {
    const from = parseDate(filters.from);
    const to = parseDate(filters.to, true);
    if (from && to && from > to) throw AppError.validation("The analytics start date must be before the end date.");
    const records = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
        status: { not: CmsContentStatus.ARCHIVED },
        ...(filters.campaignId ? { id: filters.campaignId } : {}),
      },
      select: { id: true, title: true, status: true, metadata: true, publication: { select: { version: { select: { payload: true } } } } },
      orderBy: { updatedAt: "desc" },
      take: 200,
    }) as CampaignRecord[];
    const campaigns = records.flatMap((record) => {
      const type = record.publication ? campaignTypeFor(record.publication.version.payload) : null;
      if (!type || (filters.campaignType && filters.campaignType !== "ALL" && type !== filters.campaignType)) return [];
      return [{ id: record.id, name: record.title, type, payload: record.publication?.version.payload ?? null }];
    });
    const ids = campaigns.map((campaign) => campaign.id);
    const occurredAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
    const eventGroups = ids.length ? await prisma.campaignAnalyticsEvent.groupBy({
      by: ["campaignId", "eventType"],
      where: { campaignId: { in: ids }, ...(from || to ? { occurredAt } : {}) },
      _count: { _all: true },
    }) : [];
    const confirmedBookingEvents = ids.length ? await prisma.campaignAnalyticsEvent.findMany({
      where: { campaignId: { in: ids }, eventType: "BOOKING_CONFIRMED", ...(from || to ? { occurredAt } : {}) },
      select: { campaignId: true, bookingId: true },
    }) : [];
    const redemptions = ids.length ? await prisma.campaignRedemption.findMany({
      where: {
        campaignId: { in: ids },
        ...(from || to ? { OR: [{ confirmedAt: occurredAt }, { status: CampaignRedemptionStatus.RESERVED, createdAt: occurredAt }] } : {}),
      },
      select: { campaignId: true, bookingId: true, couponCode: true, status: true, confirmedAmount: true, reservedAmount: true, hostContributionAmount: true, homyzContributionAmount: true, restoredHomyzContributionAmount: true, confirmedAt: true },
    }) : [];
    const bookingIds = [...new Set([
      ...redemptions.filter((r) => r.status === CampaignRedemptionStatus.CONFIRMED && r.bookingId).map((r) => r.bookingId!),
      ...confirmedBookingEvents.map((event) => event.bookingId).filter((bookingId): bookingId is string => Boolean(bookingId)),
    ])];
    const bookingTotals = bookingIds.length ? await prisma.booking.findMany({
      where: { id: { in: bookingIds } }, select: { id: true, totalPrice: true } }) : [];
    const totalByBooking = new Map(bookingTotals.map((booking) => [booking.id, booking.totalPrice || 0]));
    const events = new Map<string, number>();
    for (const group of eventGroups) events.set(`${group.campaignId}:${group.eventType}`, group._count._all);

    const rows = campaigns.map((campaign) => {
      const campaignRedemptions = redemptions.filter((redemption) => redemption.campaignId === campaign.id);
      const confirmed = campaignRedemptions.filter((redemption) => redemption.status === CampaignRedemptionStatus.CONFIRMED);
      const reserved = campaignRedemptions.filter((redemption) => redemption.status === CampaignRedemptionStatus.RESERVED);
      const tracked = eventGroups.some((group) => group.campaignId === campaign.id);
      const impressions = events.get(`${campaign.id}:IMPRESSION`) || 0;
      const clicks = (events.get(`${campaign.id}:CTA_CLICK`) || 0) + (events.get(`${campaign.id}:PROPERTY_CLICK`) || 0);
      const initiated = events.get(`${campaign.id}:BOOKING_INITIATED`) || 0;
      const confirmedBookingIds = new Set([
        ...(confirmed.map((redemption) => redemption.bookingId).filter(Boolean) as string[]),
        ...confirmedBookingEvents.filter((event) => event.campaignId === campaign.id).map((event) => event.bookingId).filter((bookingId): bookingId is string => Boolean(bookingId)),
      ]);
      const attributedBookings = confirmedBookingIds.size;
      const bookingValue = [...confirmedBookingIds].reduce((sum, bookingId) => sum + (totalByBooking.get(bookingId) || 0), 0);
      let payload = null;
      try { payload = campaign.payload ? validateCampaignPayload(campaign.payload) : null; } catch { payload = null; }
      const budget = payload?.offer.budget == null ? null : Math.round(payload.offer.budget * 100);
      const homyzConsumed = confirmed.reduce((sum, redemption) => sum + redemption.homyzContributionAmount - redemption.restoredHomyzContributionAmount, 0);
      const totalDiscounts = confirmed.reduce((sum, redemption) => sum + (redemption.confirmedAmount ?? redemption.reservedAmount), 0);
      return {
        campaignId: campaign.id,
        campaignName: campaign.name,
        campaignType: campaign.type,
        tracked,
        impressions: tracked ? impressions : null,
        clicks: tracked ? clicks : null,
        clickThroughRate: impressions > 0 ? clicks / impressions : null,
        bookingInitiations: tracked ? initiated : null,
        campaignAttributedBookings: (tracked || attributedBookings > 0) ? attributedBookings : null,
        bookingConversionRate: initiated > 0 ? attributedBookings / initiated : null,
        confirmedRedemptions: confirmed.length,
        couponRedemptions: confirmed.filter((redemption) => Boolean(redemption.couponCode)).length,
        campaignAttributedBookingValue: bookingValue,
        totalCampaignDiscounts: totalDiscounts,
        homyzFundedContributions: confirmed.reduce((sum, redemption) => sum + redemption.homyzContributionAmount, 0),
        hostFundedContributions: confirmed.reduce((sum, redemption) => sum + redemption.hostContributionAmount, 0),
        totalCampaignBudget: budget,
        reservedBudget: reserved.reduce((sum, redemption) => sum + redemption.homyzContributionAmount, 0),
        consumedBudget: homyzConsumed,
        remainingBudget: budget === null ? null : Math.max(0, budget - homyzConsumed - reserved.reduce((sum, redemption) => sum + redemption.homyzContributionAmount, 0)),
        refundAdjustments: confirmed.reduce((sum, redemption) => sum + redemption.restoredHomyzContributionAmount, 0),
      };
    });
    return { filters: { campaignId: filters.campaignId || null, campaignType: filters.campaignType || "ALL", from: from?.toISOString() || null, to: to?.toISOString() || null }, rows };
  }
}

export const campaignAnalyticsService = new CampaignAnalyticsService();
