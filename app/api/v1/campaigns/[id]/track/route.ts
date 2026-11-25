import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { recordCampaignAnalyticsEvent, type CampaignAnalyticsEventType } from "@/services/campaign-analytics.service";

export const runtime = "nodejs";

export const POST = apiHandler(async (req, { params }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const eventType = typeof body.eventType === "string" ? body.eventType as CampaignAnalyticsEventType : null;
  if (!eventType || !["IMPRESSION", "CTA_CLICK", "PROPERTY_CLICK", "BOOKING_INITIATED"].includes(eventType)) {
    return ok({ recorded: false });
  }
  const result = await recordCampaignAnalyticsEvent({
    campaignId: id,
    eventType,
    listingId: typeof body.listingId === "string" ? body.listingId : null,
    sessionId: typeof body.sessionId === "string" ? body.sessionId : null,
    userAgent: req.headers.get("user-agent"),
  });
  return ok(result);
});
