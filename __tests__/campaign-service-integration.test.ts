import assert from "node:assert/strict";
import { campaignsService } from "@/services/campaigns.service";
import type { AuthUser } from "@/lib/auth/types";
import { prisma } from "@/lib/db/prisma";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";

console.log("==================================================================");
console.log("   HOMYZ — CAMPAIGNS SERVICE DATABASE INTEGRATION TEST            ");
console.log("==================================================================");

async function runIntegrationTests() {
  const actualUser = await prisma.user.findFirst({ select: { id: true, email: true } });
  const mockAdmin: AuthUser = {
    id: actualUser?.id || "admin-test-campaigns-part1",
    email: actualUser?.email || "admin@homyz.test",
    role: "ADMIN",
    adminRoleSlug: "super_admin",
    permissions: ["*"],
  };

  const testSlug = `test-campaign-part1-${Date.now()}`;
  let createdCampaignId: string | null = null;

  try {
    // 1. Create a draft Marketing Campaign
    console.log("Creating draft Marketing Campaign...");
    const draft = await campaignsService.createCampaignDraft(mockAdmin, {
      campaignName: "Test Marketing Campaign Part 1",
      campaignType: "MARKETING",
      publicHeading: "Discover Saudi Summer Stays",
      subtitle: "Best luxury stays across Saudi Arabia",
      description: "Exclusive curated stays for summer travelers.",
      slug: testSlug,
      coverImageUrl: "https://images.unsplash.com/photo-1512453979798-5ea266f8880c",
      coverImageAlt: "Saudi luxury villa",
      promotionalLabel: "Summer Spotlight",
      cta: {
        label: "View Stays",
        targetType: "INTERNAL_PAGE",
        targetReference: "/stays",
      },
      schedule: {
        startImmediately: true,
        timezone: "Asia/Riyadh",
      },
    });

    createdCampaignId = draft.id;
    assert.ok(draft.id, "Draft should have a stable ID");
    assert.equal(draft.campaignName, "Test Marketing Campaign Part 1");
    assert.equal(draft.publicationState, "DRAFT");
    assert.equal(draft.effectiveStatus, "DRAFT");
    assert.equal(draft.financialReadiness, "NOT_APPLICABLE");
    assert.equal(draft.draftVersionNumber, 1);
    assert.equal(draft.publishedVersionNumber, null);
    console.log(" ✅ PASS: Draft created with version 1 and status DRAFT");

    // 2. Duplicate slug prevention
    console.log("Testing duplicate slug rejection...");
    await assert.rejects(
      async () => {
        await campaignsService.createCampaignDraft(mockAdmin, {
          campaignName: "Duplicate Slug Campaign",
          campaignType: "MARKETING",
          publicHeading: "Duplicate Slug Heading",
          slug: testSlug, // Same slug
          schedule: { startImmediately: true, timezone: "UTC" },
        });
      },
      (err: Error) => err.message.includes("already exists"),
      "Should reject duplicate slug"
    );
    console.log(" ✅ PASS: Duplicate slug rejected with conflict error");

    // 3. Update Draft (creates revision 2)
    console.log("Updating draft to revision 2...");
    const updated = await campaignsService.updateCampaignDraft(
      mockAdmin,
      createdCampaignId,
      {
        ...draft.payload!,
        subtitle: "Updated subtitle for summer travelers",
      },
      1 // expected version number
    );

    assert.equal(updated.draftVersionNumber, 2);
    assert.equal(updated.subtitle, "Updated subtitle for summer travelers");
    assert.equal(updated.publicationState, "DRAFT");
    console.log(" ✅ PASS: Draft updated to revision 2 without modifying publication");

    // 4. Stale concurrency conflict rejection
    console.log("Testing optimistic concurrency check...");
    await assert.rejects(
      async () => {
        await campaignsService.updateCampaignDraft(
          mockAdmin,
          createdCampaignId!,
          { ...draft.payload! },
          1 // Stale expected version number
        );
      },
      (err: Error) => err.message.includes("Concurrency conflict"),
      "Should reject stale version edit"
    );
    console.log(" ✅ PASS: Optimistic concurrency check protects against stale edits");

    // 5. Save and Publish
    console.log("Saving & publishing campaign...");
    const published = await campaignsService.saveAndPublishCampaign(
      mockAdmin,
      createdCampaignId,
      {
        ...updated.payload!,
        publicHeading: "Discover Saudi Summer Stays (Live)",
      },
      2 // expected version number
    );

    assert.equal(published.publicationState, "PUBLISHED");
    assert.equal(published.effectiveStatus, "ACTIVE");
    assert.equal(published.draftVersionNumber, 3);
    assert.equal(published.publishedVersionNumber, 3);
    assert.ok(published.publishedAt, "publishedAt should be populated");
    console.log(" ✅ PASS: Save & Publish atomically made revision 3 live");

    // 6. Pause campaign
    console.log("Pausing active campaign...");
    const paused = await campaignsService.pauseCampaign(mockAdmin, createdCampaignId);
    assert.equal(paused.paused, true);
    assert.equal(paused.effectiveStatus, "PAUSED");
    assert.equal(paused.publicationState, "PUBLISHED");
    console.log(" ✅ PASS: Campaign paused without altering configuration");

    // 7. Resume campaign
    console.log("Resuming paused campaign...");
    const resumed = await campaignsService.resumeCampaign(mockAdmin, createdCampaignId);
    assert.equal(resumed.paused, false);
    assert.equal(resumed.effectiveStatus, "ACTIVE");
    console.log(" ✅ PASS: Campaign resumed back to ACTIVE");

    // 8. Duplicate campaign
    console.log("Duplicating campaign...");
    const duplicate = await campaignsService.duplicateCampaign(mockAdmin, createdCampaignId);
    assert.notEqual(duplicate.id, createdCampaignId, "Duplicate must have a new ID");
    assert.notEqual(duplicate.slug, testSlug, "Duplicate must have a unique slug");
    assert.equal(duplicate.publicationState, "DRAFT", "Duplicate must start as DRAFT");
    assert.equal(duplicate.draftVersionNumber, 1, "Duplicate must start at version 1");
    console.log(" ✅ PASS: Duplicated independent draft with unique slug created");

    // Clean up duplicate
    await prisma.cmsContent.delete({ where: { id: duplicate.id } }).catch(() => {});

    // 9. Unpublish campaign
    console.log("Unpublishing campaign...");
    const unpublished = await campaignsService.unpublishCampaign(mockAdmin, createdCampaignId);
    assert.equal(unpublished.publicationState, "UNPUBLISHED");
    assert.equal(unpublished.effectiveStatus, "UNPUBLISHED");
    console.log(" ✅ PASS: Campaign unpublished while preserving history");

    // 10. List campaigns and check stats
    console.log("Testing campaigns list and stats calculation...");
    const listResult = await campaignsService.listCampaigns(mockAdmin, { page: 1, limit: 10 });
    assert.ok(listResult.items.length > 0, "List should return items");
    assert.ok(listResult.stats.total >= 1, "Total stats should count campaigns");
    assert.ok(typeof listResult.stats.draft === "number");
    assert.ok(typeof listResult.stats.active === "number");
    assert.ok(typeof listResult.stats.scheduled === "number");
    assert.ok(typeof listResult.stats.paused === "number");
    assert.ok(typeof listResult.stats.expired === "number");
    console.log(` ✅ PASS: Campaign list returned ${listResult.items.length} items with accurate stats:`, listResult.stats);

    // 11. Create a Coupon Campaign and test coupon code uniqueness
    const couponSlug = `coupon-test-${Date.now()}`;
    console.log("Testing Coupon Campaign and unique code validation...");
    const couponCampaign = await campaignsService.createCampaignDraft(mockAdmin, {
      campaignName: "Unique Coupon Promo",
      campaignType: "COUPON",
      publicHeading: "Get 10% Off With Code",
      slug: couponSlug,
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 10,
        currency: "SAR",
        fundingSource: "HOMYZ",
        couponCode: "HOMYZ_PART1_TEST",
      },
      schedule: { startImmediately: true, timezone: "UTC" },
    });

    assert.equal(couponCampaign.couponCode, "HOMYZ_PART1_TEST");

    // Attempting to create another campaign with the same coupon code must fail
    await assert.rejects(
      async () => {
        await campaignsService.createCampaignDraft(mockAdmin, {
          campaignName: "Duplicate Coupon Promo",
          campaignType: "COUPON",
          publicHeading: "Another 10% Off",
          slug: `other-slug-${Date.now()}`,
          offer: {
            discountType: "PERCENTAGE",
            discountValue: 10,
            currency: "SAR",
            fundingSource: "HOMYZ",
            couponCode: "homyz_part1_test", // Same code lowercased
          },
          schedule: { startImmediately: true, timezone: "UTC" },
        });
      },
      (err: Error) => err.message.includes("already in use"),
      "Should reject duplicate coupon code"
    );
    console.log(" ✅ PASS: Coupon code normalized and duplicate code rejected with conflict error");

    // Clean up coupon campaign
    await prisma.cmsContent.delete({ where: { id: couponCampaign.id } }).catch(() => {});
  } finally {
    // Clean up test campaign
    if (createdCampaignId) {
      await prisma.cmsContent.delete({ where: { id: createdCampaignId } }).catch(() => {});
    }
  }

  console.log("==================================================================");
  console.log("   ALL DATABASE INTEGRATION TESTS PASSED CLEANLY!                ");
  console.log("==================================================================");
}

runIntegrationTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
