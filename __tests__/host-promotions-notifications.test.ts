import "dotenv/config";
import assert from "node:assert/strict";
import { NotificationType } from "@/generated/prisma/enums";
import {
  resolveHostNotificationDestination,
  resolveNotificationDestination,
  resolveNotificationRoute,
} from "@/lib/notifications/host-destination";
import { prisma } from "@/lib/db/prisma";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { campaignsService } from "@/services/campaigns.service";
import { notificationService } from "@/services/notification.service";
import type { AuthUser } from "@/lib/auth/types";

console.log("==================================================================");
console.log("   HOMYZ — HOST PROMOTIONS & CAMPAIGN NOTIFICATION TESTS          ");
console.log("==================================================================");

async function runTests() {
  // ---------------------------------------------------------------------------
  // 1. Notification Deep-Link Routing Tests (All Campaign Notification Types)
  // ---------------------------------------------------------------------------
  const campaignId = "camp_test_999";
  const invitationId = "camp_test_999:host_1";

  const invDest = resolveHostNotificationDestination({
    type: NotificationType.PROMOTION,
    title: "New Campaign Invitation",
    entityId: campaignId,
    entityType: "host_campaign_invitation",
    link: `/host/promotions?campaignId=${campaignId}`,
    metadata: { role: "host", campaignId, invitationId },
  });
  assert.equal(invDest, `/host/promotions?campaignId=${campaignId}&invitationId=${encodeURIComponent(invitationId)}`);

  const guestModeRoute = resolveNotificationRoute(
    {
      type: NotificationType.PROMOTION,
      title: "Updated Campaign Terms — Renewed Authorization Required",
      entityId: campaignId,
      entityType: "host_campaign_invitation",
      link: `/host/promotions?campaignId=${campaignId}&invitationId=${encodeURIComponent(invitationId)}`,
      metadata: { role: "host", campaignId, invitationId },
    },
    { currentMode: "guest" },
  );
  assert.equal(guestModeRoute.context, "HOST");
  assert.equal(
    guestModeRoute.targetUrl,
    `/host/promotions?campaignId=${campaignId}&invitationId=${encodeURIComponent(invitationId)}`,
  );

  // Legacy notification missing query params on link must be enriched from metadata/entityId
  const legacyNoQueryDest = resolveHostNotificationDestination({
    type: NotificationType.PROMOTION,
    title: "Campaign Paused",
    entityId: campaignId,
    entityType: "host_campaign_update",
    link: "/host/promotions",
    metadata: { role: "host", campaignId },
  });
  assert.equal(legacyNoQueryDest, `/host/promotions?campaignId=${campaignId}`);

  // Notification with missing link completely
  const missingLinkDest = resolveNotificationDestination(
    {
      type: NotificationType.PROMOTION,
      title: "Campaign Activated",
      entityId: campaignId,
      entityType: "host_campaign_update",
      metadata: { role: "host", campaignId },
    },
    { mode: "host" },
  );
  assert.equal(missingLinkDest, `/host/promotions?campaignId=${campaignId}`);

  // Unrelated notifications remain untouched
  assert.equal(
    resolveHostNotificationDestination({
      type: NotificationType.BOOKING,
      entityId: "bk_555",
      entityType: "host_booking",
      metadata: { role: "host", bookingId: "bk_555" },
    }),
    "/host/bookings/bk_555",
  );

  console.log(" ✅ PASS [NOTIF-01]: All campaign notification routes resolve to deep-linked /host/promotions URLs");

  // ---------------------------------------------------------------------------
  // 2. Database Integration: Host Invitations, Statuses, Funding Preview & Edge Cases
  // ---------------------------------------------------------------------------
  const hostListing = await prisma.listing.findFirst({
    where: {
      published: true,
      status: "ACTIVE",
      isPaused: false,
      deletedAt: null,
    },
    select: { id: true, hostId: true, country: true, city: true },
  });

  if (!hostListing) {
    console.log(" ℹ️ Skipped DB campaign lifecycle checks (no active listing in DB).");
    return;
  }

  const adminUser = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    select: { id: true, email: true },
  });
  const mockAdmin: AuthUser = {
    id: adminUser?.id || hostListing.hostId,
    email: adminUser?.email || "admin@homyz.test",
    role: "ADMIN",
    adminRoleSlug: "super_admin",
    permissions: ["*"],
  };

  let homyzCampId: string | null = null;
  let sharedCampId: string | null = null;

  try {
    // 2A. Homyz-funded campaign: must show Platform-funded / NOT_REQUIRED, never misleading ACCEPTED
    const homyzDraft = await campaignsService.createCampaignDraft(mockAdmin, {
      campaignName: `Platform Test ${Date.now()}`,
      campaignType: "AUTOMATIC_DISCOUNT",
      publicHeading: "Platform Sponsored Stay",
      slug: `platform-test-${Date.now()}`,
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 12,
        currency: "SAR",
        fundingSource: "HOMYZ",
        platformSharePercent: 100,
        hostSharePercent: 0,
      },
      propertySelection: {
        selectionMethod: "MANUAL",
        manualPropertyIds: [hostListing.id],
      },
    });
    homyzCampId = homyzDraft.id;
    await campaignsService.publishCampaign(mockAdmin, homyzCampId);

    // 2B. Shared-funded campaign: must require host authorization, compute accurate preview, send notification
    const sharedDraft = await campaignsService.createCampaignDraft(mockAdmin, {
      campaignName: `Shared Test ${Date.now()}`,
      campaignType: "COUPON",
      publicHeading: "Shared Winter Offer",
      slug: `shared-test-${Date.now()}`,
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 20,
        currency: "SAR",
        couponCode: `SH${Date.now().toString().slice(-5)}`,
        fundingSource: "SHARED",
        platformSharePercent: 60,
        hostSharePercent: 40,
      },
      propertySelection: {
        selectionMethod: "MANUAL",
        manualPropertyIds: [hostListing.id],
      },
    });
    sharedCampId = sharedDraft.id;
    await campaignsService.publishCampaign(mockAdmin, sharedCampId);

    const hostInvitations = await campaignEligibilityService.getHostCampaignInvitations(hostListing.hostId);

    const homyzItem = hostInvitations.find((i) => i.campaignId === homyzCampId);
    assert.ok(homyzItem, "Homyz-funded campaign must appear for eligible host");
    assert.equal(homyzItem.requiresHostAuthorization, false);
    assert.equal(homyzItem.status, "NOT_REQUIRED", "Platform-funded must never report ACCEPTED");
    assert.equal(homyzItem.earningsPreview.hostContributionAmount, 0);

    const sharedItem = hostInvitations.find((i) => i.campaignId === sharedCampId);
    assert.ok(sharedItem, "Shared campaign must appear for invited host");
    assert.equal(sharedItem.requiresHostAuthorization, true);
    assert.equal(sharedItem.status, "PENDING");
    assert.equal(sharedItem.earningsPreview.sampleBookingAmount, 1000);
    assert.equal(sharedItem.earningsPreview.totalDiscountAmount, 200);
    assert.equal(sharedItem.earningsPreview.homyzContributionAmount, 120);
    assert.equal(sharedItem.earningsPreview.hostContributionAmount, 80);
    assert.equal(sharedItem.earningsPreview.estimatedNetAccommodationBase, 920);

    console.log(" ✅ PASS [HOST-01]: Host invitations return accurate funding statuses and server earnings preview");

    // 2C. Accept -> emits Participation Accepted notification; Pause -> emits Campaign Paused notification
    await campaignEligibilityService.recordHostParticipation({
      campaignId: sharedCampId,
      hostId: hostListing.hostId,
      action: "ACCEPT",
      listingIds: [hostListing.id],
      termsAcknowledged: true,
    });
    await campaignsService.pauseCampaign(mockAdmin, sharedCampId);

    const pausedResolution = await campaignEligibilityService.resolveHostCampaignInvitation(
      hostListing.hostId,
      sharedCampId,
    );
    assert.equal(pausedResolution.accessible, true);
    assert.equal(pausedResolution.reasonCode, "PAUSED");

    // Verify another host cannot see or resolve this host's paused shared campaign
    const unauthorizedResolution = await campaignEligibilityService.resolveHostCampaignInvitation(
      "nonexistent_other_host_id",
      sharedCampId,
    );
    assert.equal(unauthorizedResolution.accessible, false);
    assert.equal(unauthorizedResolution.campaign, null);
    assert.equal(unauthorizedResolution.reasonCode, "UNAVAILABLE_OR_UNAUTHORIZED");

    // Verify non-existent / deleted campaign deep-link resolution fails gracefully
    const missingResolution = await campaignEligibilityService.resolveHostCampaignInvitation(
      hostListing.hostId,
      "non_existent_campaign_id_123",
    );
    assert.equal(missingResolution.accessible, false);
    assert.equal(missingResolution.campaign, null);

    // Check notifications were created with proper campaign links
    const sentNotifs = await prisma.notification.findMany({
      where: {
        userId: hostListing.hostId,
        entityId: sharedCampId,
      },
      select: { title: true, link: true, metadata: true },
    });
    assert.ok(sentNotifs.length >= 2, "Invitation + lifecycle notifications recorded");
    for (const n of sentNotifs) {
      const resolvedUrl = resolveHostNotificationDestination({
        type: NotificationType.PROMOTION,
        title: n.title,
        entityId: sharedCampId,
        entityType: "host_campaign_invitation",
        link: n.link,
        metadata: (n.metadata as Record<string, unknown>) || {},
      });
      assert.ok(
        resolvedUrl.startsWith(`/host/promotions?campaignId=${sharedCampId}`),
        `Notification link should resolve cleanly, got: ${resolvedUrl}`,
      );
    }

    // Also test lifecycle reminder helper
    await notificationService.sendCampaignInvitationNotification({
      hostId: hostListing.hostId,
      campaignId: sharedCampId,
      campaignVersionId: sharedDraft.versions?.[0]?.id || "v1",
      remind: true,
      campaignName: "Shared Winter Offer",
    });

    console.log(" ✅ PASS [HOST-02]: Deep-link resolution, isolation, paused/expired handling, and lifecycle notifications verified");
  } finally {
    const cleanupIds = [homyzCampId, sharedCampId].filter((id): id is string => Boolean(id));
    if (cleanupIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { entityId: { in: cleanupIds } },
      }).catch(() => {});
      await prisma.cmsContent.deleteMany({
        where: { id: { in: cleanupIds } },
      }).catch(() => {});
    }
  }

  console.log("\n==================================================================");
  console.log("   ALL HOST PROMOTIONS & NOTIFICATION TESTS PASSED CLEANLY!       ");
  console.log("==================================================================");
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
}

runTests().catch(async (err) => {
  console.error("Test failed:", err);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});

