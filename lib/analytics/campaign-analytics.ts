"use client";

import type { CampaignAnalyticsEventType } from "@/services/campaign-analytics.service";

const SESSION_STORAGE_KEY = "homyz.campaign-analytics-session";

function sessionId() {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const value = crypto.randomUUID().replaceAll("-", "");
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, value);
    return value;
  } catch { return null; }
}

/** Best-effort campaign telemetry. It never controls navigation or checkout. */
export function trackCampaignEvent(input: {
  campaignId: string;
  eventType: Extract<CampaignAnalyticsEventType, "IMPRESSION" | "CTA_CLICK" | "PROPERTY_CLICK" | "BOOKING_INITIATED">;
  listingId?: string;
}) {
  if (typeof window === "undefined") return;
  const session = sessionId();
  if (!session) return;
  void fetch(`/api/v1/campaigns/${encodeURIComponent(input.campaignId)}/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType: input.eventType, listingId: input.listingId, sessionId: session }),
    keepalive: true,
  }).catch(() => undefined);
}
