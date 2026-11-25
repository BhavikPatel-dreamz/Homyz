CREATE TABLE "CampaignAnalyticsEvent" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "listingId" TEXT,
  "bookingId" TEXT,
  "sessionHash" TEXT,
  "dedupeKey" TEXT NOT NULL,
  "metadata" JSONB,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CampaignAnalyticsEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CampaignAnalyticsEvent_dedupeKey_key" ON "CampaignAnalyticsEvent"("dedupeKey");
CREATE INDEX "CampaignAnalyticsEvent_campaignId_eventType_occurredAt_idx" ON "CampaignAnalyticsEvent"("campaignId", "eventType", "occurredAt");
CREATE INDEX "CampaignAnalyticsEvent_campaignId_bookingId_idx" ON "CampaignAnalyticsEvent"("campaignId", "bookingId");
CREATE INDEX "CampaignAnalyticsEvent_occurredAt_idx" ON "CampaignAnalyticsEvent"("occurredAt");
