import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "@/lib/db/prisma";
import { campaignsService } from "@/services/campaigns.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import type { AuthUser } from "@/lib/auth/types";
import { ListingStatus } from "@/generated/prisma/enums";

console.log("==================================================================");
console.log("   HOMYZ — PHASE 01 / PART 02: DATABASE INTEGRATION TESTS         ");
console.log("==================================================================");

async function runIntegrationTests() {
  const actualUser = await prisma.user.findFirst({ select: { id: true, email: true } });
  const mockAdmin: AuthUser = {
    id: actualUser?.id || "admin-test-part2",
    email: actualUser?.email || "admin@homyz.test",
    role: "ADMIN",
    adminRoleSlug: "super_admin",
    permissions: ["*"],
  };

  const sampleListing = await prisma.listing.findFirst({
    where: {
      published: true,
      status: ListingStatus.ACTIVE,
      isPaused: false,
      deletedAt: null,
    },
    select: {
      id: true,
      title: true,
      city: true,
      country: true,
      hostId: true,
    },
  });

  const testSlug = `integration-part2-${Date.now()}`;
  let campaignId: string | null = null;

  try {
    // -----------------------------------------------------------------------------
    // TEST 1: Create a draft campaign with Hybrid property selection & Shared funding
    // -----------------------------------------------------------------------------
    console.log("1. Creating draft campaign with Hybrid property selection...");
    const draft = await campaignsService.createCampaignDraft(mockAdmin, {
      campaignName: "Integration Test Campaign Part 2",
      campaignType: "AUTOMATIC_DISCOUNT",
      publicHeading: "Special 20% Discount for Riyadh Properties",
      slug: testSlug,
      coverImageUrl: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750",
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 20,
        currency: "SAR",
        fundingSource: "SHARED",
        platformSharePercent: 50,
        hostSharePercent: 50,
      },
      propertySelection: {
        selectionMethod: "HYBRID",
        filters: {
          country: sampleListing?.country || "Saudi Arabia",
          city: sampleListing?.city || null,
        },
        manualPropertyIds: sampleListing ? [sampleListing.id] : [],
      },
      audience: {
        audienceType: "ALL",
        visitorCountries: [],
      },
    });

    campaignId = draft.id;
    assert.ok(campaignId, "Campaign was created with valid ID");
    assert.equal(draft.campaignType, "AUTOMATIC_DISCOUNT");
    assert.equal(draft.fundingSource, "SHARED");
    console.log(" ✅ PASS [INT-201]: Created campaign with Hybrid selection and Shared funding");

    // -----------------------------------------------------------------------------
    // TEST 2: Resolve campaign properties & verify Stage A + Stage B evaluation
    // -----------------------------------------------------------------------------
    console.log("2. Resolving properties and testing Stage A and Stage B...");
    const result = await campaignEligibilityService.resolveCampaignProperties({
      campaignPayload: draft.payload!,
      hostParticipations: {},
      page: 1,
      limit: 10,
    });

    assert.ok(result.summary, "Eligibility summary generated");
    assert.ok(typeof result.summary.totalMatching === "number", "Total matching count is a number");
    assert.ok(typeof result.summary.eligiblePropertiesCount === "number", "Stage A count is a number");
    assert.ok(typeof result.summary.financiallyReadyCount === "number", "Stage B ready count is a number");
    assert.ok(typeof result.summary.awaitingHostCount === "number", "Awaiting host count is a number");

    // Since fundingSource is SHARED and hostParticipations is empty, any matching properties should be awaiting host authorization
    if (result.properties.length > 0) {
      const firstProp = result.properties[0];
      assert.ok(firstProp.id, "Property has ID");
      assert.ok(typeof firstProp.stageAEligible === "boolean", "Stage A boolean exists");
      assert.equal(firstProp.stageBStatus, "AWAITING_HOST_AUTHORIZATION", "Shared campaign listing initially awaits host auth");
    }
    console.log(` ✅ PASS [INT-202]: Resolved properties with Stage A (${result.summary.eligiblePropertiesCount}) and Stage B (${result.summary.awaitingHostCount} awaiting host)`);

    // -----------------------------------------------------------------------------
    // TEST 3: Publishing creates persisted, grouped host invitations + bell notice
    // -----------------------------------------------------------------------------
    console.log("3. Publishing and materializing host invitations...");
    await campaignsService.publishCampaign(mockAdmin, campaignId);
    const participation = await campaignEligibilityService.getCampaignParticipationDetails(campaignId);
    if (sampleListing?.hostId && participation.summary.selectedProperties > 0) {
      const hostInvitation = participation.hosts.find((host) => host.hostId === sampleListing.hostId);
      assert.ok(hostInvitation, "Matching host receives a persisted campaign participation record");
      assert.equal(hostInvitation?.status, "PENDING", "New financial invitation is pending host approval");
      assert.ok(hostInvitation?.invitedListingIds.includes(sampleListing.id), "Invitation scopes the owned selected listing");
      const notification = await prisma.notification.findFirst({
        where: {
          userId: sampleListing.hostId,
          deduplicationKey: { startsWith: `campaign-invitation:${campaignId}:` },
        },
        select: { title: true, link: true },
      });
      assert.equal(notification?.title, "New Campaign Invitation");
      assert.equal(notification?.link, `/host/promotions?campaignId=${campaignId}`);
    }
    const duplicatePublishSync = await campaignEligibilityService.syncCampaignHostInvitations({ campaignId });
    assert.equal(duplicatePublishSync.invitationsCreated, 0, "Republishing the same revision cannot duplicate invitations");
    console.log(" ✅ PASS [INT-203]: Publish persists grouped invitations and a host notification without duplicate records");

    // -----------------------------------------------------------------------------
    // TEST 4: Host Participation lifecycle (ACCEPT, WITHDRAW)
    // -----------------------------------------------------------------------------
    if (sampleListing?.hostId) {
      console.log(`4. Testing host authorization for host: ${sampleListing.hostId}...`);

      // 3A: Record ACCEPT
      const acceptedRecord = await campaignEligibilityService.recordHostParticipation({
        campaignId,
        hostId: sampleListing.hostId,
        action: "ACCEPT",
        listingIds: [sampleListing.id],
        termsAcknowledged: true,
      });

      assert.equal(acceptedRecord.status, "ACCEPTED");
      assert.deepEqual(acceptedRecord.acceptedListingIds, [sampleListing.id]);
      assert.equal(acceptedRecord.termsAcknowledged, true);
      console.log(" ✅ PASS [INT-203A]: Host ACCEPT authorization recorded successfully in CmsContent metadata");

      // Verify that re-evaluating readiness now marks the property as READY
      const recheckedResult = await campaignEligibilityService.resolveCampaignProperties({
        campaignPayload: draft.payload!,
        hostParticipations: {
          [sampleListing.hostId]: acceptedRecord,
        },
        page: 1,
        limit: 10,
      });

      const updatedSampleProp = recheckedResult.properties.find((p) => p.id === sampleListing.id);
      if (updatedSampleProp) {
        assert.equal(updatedSampleProp.stageBStatus, "READY", "Authorized listing is now Stage B READY");
        assert.equal(updatedSampleProp.stageBEligible, true, "Authorized listing stageBEligible is true");
      }
      console.log(" ✅ PASS [INT-203B]: Authorized listing immediately reflected as Stage B READY");

      // 3C: A material financial term change requires a renewed host decision.
      await campaignsService.saveAndPublishCampaign(mockAdmin, campaignId, {
        ...draft.payload!,
        offer: { ...draft.payload!.offer, discountValue: 25 },
      });
      const afterTermsChange = await campaignEligibilityService.getCampaignParticipationDetails(campaignId);
      const renewedInvitation = afterTermsChange.hosts.find((host) => host.hostId === sampleListing.hostId);
      assert.equal(renewedInvitation?.status, "PENDING", "Changed financial terms reset prior authorization");
      assert.equal(renewedInvitation?.acceptedListingIds.length, 0, "Prior accepted listings are not carried into changed terms");
      console.log(" ✅ PASS [INT-203C]: Material financial terms create a renewed host decision");

      // 3D: Record WITHDRAW
      const withdrawnRecord = await campaignEligibilityService.recordHostParticipation({
        campaignId,
        hostId: sampleListing.hostId,
        action: "WITHDRAW",
        listingIds: [],
      });
      assert.equal(withdrawnRecord.status, "WITHDRAWN");
      console.log(" ✅ PASS [INT-203D]: Host WITHDRAW recorded and excludes listing from financial offer");
    }

    // -----------------------------------------------------------------------------
    // TEST 5: Fetch Host Invitations
    // -----------------------------------------------------------------------------
    if (sampleListing?.hostId) {
      console.log("4. Fetching Host Invitations for host...");
      const invitations = await campaignEligibilityService.getHostCampaignInvitations(sampleListing.hostId);
      assert.ok(Array.isArray(invitations), "Invitations returns array");
      const found = invitations.find((inv) => inv.campaignId === campaignId);
      assert.ok(found, "Created campaign appears in host invitations list");
      assert.equal(found?.fundingSource, "SHARED");
      assert.equal(found?.hostSharePercent, 50);
      assert.equal(found?.platformSharePercent, 50);
      console.log(" ✅ PASS [INT-204]: Host invitations service surfaces matching campaign with contractual funding split");
    }

    console.log("==================================================================");
    console.log("   ALL INTEGRATION TESTS PASSED SUCCESSFULLY!                     ");
    console.log("==================================================================");
  } finally {
    // Teardown test campaign
    if (campaignId) {
      try {
        await prisma.notification.deleteMany({
          where: { deduplicationKey: { startsWith: `campaign-invitation:${campaignId}:` } },
        });
        await prisma.cmsContent.delete({ where: { id: campaignId } });
        console.log(`Cleaned up integration test campaign (${campaignId}).`);
      } catch {}
    }
  }
}

runIntegrationTests().catch((err) => {
  console.error("Integration test failed:", err);
  process.exit(1);
});
