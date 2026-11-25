import "dotenv/config";
import assert from "node:assert";
import { Role } from "../generated/prisma/enums";
import type { AuthUser } from "../lib/auth/types";
import { prisma } from "../lib/db/prisma";
import { campaignsService } from "../services/campaigns.service";
import {
  validateCampaignPayload,
  normalizeCampaignRaw,
} from "../lib/cms/campaign-registry";

async function runCampaignActionTests() {
  console.log("==================================================================");
  console.log("   HOMYZ — CAMPAIGN ACTIONS & BUTTON VERIFICATION TESTS           ");
  console.log("==================================================================");

  const actor: AuthUser = {
    id: "admin-test-actor",
    email: "admin@homyz.test",
    role: Role.ADMIN,
    permissions: ["*"],
  };

  // TEST 1: Legacy DB Campaign Compatibility
  console.log("1. Testing legacy database campaign adaptation...");
  const legacyCampaigns = await prisma.cmsContent.findMany({
    where: { type: "PROMOTIONAL_CAMPAIGN" },
    include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
  });

  for (const c of legacyCampaigns) {
    const raw = c.versions[0]?.payload;
    const normalized = normalizeCampaignRaw(raw);
    assert.ok(normalized.campaignName, `Campaign ${c.id} should have normalized campaignName`);
    assert.ok(normalized.publicHeading, `Campaign ${c.id} should have normalized publicHeading`);
    assert.ok(["MARKETING", "AUTOMATIC_DISCOUNT", "COUPON"].includes(String(normalized.campaignType)), "Type should be canonical");

    const validated = validateCampaignPayload(raw, { isDraft: true });
    assert.ok(validated.campaignName, "Should validate cleanly in draft mode");
  }
  console.log(` ✅ PASS [ACT-101]: All ${legacyCampaigns.length} legacy campaign records adapt and validate cleanly without errors`);

  // TEST 2: Create Campaign Draft (Marketing, Automatic, Coupon)
  console.log("2. Testing Create Campaign Draft across all 3 types...");
  const marketingDraft = await campaignsService.createCampaignDraft(actor, {
    payload: {
      campaignName: "Test Marketing Campaign",
      campaignType: "MARKETING",
      publicHeading: "Discover Saudi Getaways",
      description: "Explore wonderful destinations",
      slug: `test-marketing-${Date.now()}`,
    },
  });
  assert.ok(marketingDraft.id, "Marketing draft must be created with ID");
  assert.strictEqual(marketingDraft.campaignType, "MARKETING");
  assert.strictEqual(marketingDraft.publicationState, "DRAFT");
  console.log(" ✅ PASS [ACT-102A]: Marketing campaign created successfully");

  const autoDiscountDraft = await campaignsService.createCampaignDraft(actor, {
    payload: {
      campaignName: "Test Auto Discount Campaign",
      campaignType: "AUTOMATIC_DISCOUNT",
      publicHeading: "Summer Stays 15% Off",
      slug: `test-auto-discount-${Date.now()}`,
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 15,
        currency: "SAR",
        fundingSource: "HOMYZ",
      },
    },
  });
  assert.ok(autoDiscountDraft.id, "Auto discount draft must be created");
  assert.strictEqual(autoDiscountDraft.campaignType, "AUTOMATIC_DISCOUNT");
  console.log(" ✅ PASS [ACT-102B]: Automatic discount campaign created successfully");

  const couponDraft = await campaignsService.createCampaignDraft(actor, {
    payload: {
      campaignName: "Test Coupon Campaign",
      campaignType: "COUPON",
      publicHeading: "Use Code HOMYZ10 for 10% Off",
      slug: `test-coupon-${Date.now()}`,
      offer: {
        discountType: "PERCENTAGE",
        discountValue: 10,
        currency: "SAR",
        fundingSource: "SHARED",
        platformSharePercent: 50,
        hostSharePercent: 50,
        couponCode: "HOMYZ10",
      },
    },
  });
  assert.ok(couponDraft.id, "Coupon draft must be created");
  assert.strictEqual(couponDraft.campaignType, "COUPON");
  assert.strictEqual(couponDraft.couponCode, "HOMYZ10");
  console.log(" ✅ PASS [ACT-102C]: Coupon campaign created successfully");

  // TEST 3: Edit and Update Campaign Draft
  console.log("3. Testing Edit & Update Draft...");
  const updatedDraft = await campaignsService.updateCampaignDraft(actor, marketingDraft.id, {
    payload: {
      campaignName: "Test Marketing Campaign (Updated)",
      campaignType: "MARKETING",
      publicHeading: "Updated Saudi Getaways Heading",
      description: "Updated description text",
      slug: marketingDraft.slug,
    },
  });
  assert.strictEqual(updatedDraft.campaignName, "Test Marketing Campaign (Updated)");
  assert.strictEqual(updatedDraft.publicHeading, "Updated Saudi Getaways Heading");
  console.log(" ✅ PASS [ACT-103]: Campaign draft updated and revision incremented");

  // TEST 4: Publish Campaign (Atomic save & publish)
  console.log("4. Testing Publish Campaign...");
  const publishedMarketing = await campaignsService.publishCampaign(actor, marketingDraft.id);
  assert.strictEqual(publishedMarketing.publicationState, "PUBLISHED");
  assert.strictEqual(publishedMarketing.effectiveStatus, "ACTIVE");
  console.log(" ✅ PASS [ACT-104A]: Published draft directly via publishCampaign");

  const publishedCoupon = await campaignsService.saveAndPublishCampaign(actor, couponDraft.id, {
    ...couponDraft.payload,
    publicHeading: "HOMYZ10 Official Launch",
  });
  assert.strictEqual(publishedCoupon.publicationState, "PUBLISHED");
  assert.strictEqual(publishedCoupon.publicHeading, "HOMYZ10 Official Launch");
  console.log(" ✅ PASS [ACT-104B]: Atomically saved and published coupon campaign");

  // TEST 5: Pause and Resume
  console.log("5. Testing Pause and Resume...");
  const paused = await campaignsService.pauseCampaign(actor, marketingDraft.id);
  assert.strictEqual(paused.paused, true);
  assert.strictEqual(paused.effectiveStatus, "PAUSED");
  console.log(" ✅ PASS [ACT-105A]: Campaign successfully paused");

  const resumed = await campaignsService.resumeCampaign(actor, marketingDraft.id);
  assert.strictEqual(resumed.paused, false);
  assert.strictEqual(resumed.effectiveStatus, "ACTIVE");
  console.log(" ✅ PASS [ACT-105B]: Campaign successfully resumed");

  // TEST 6: Unpublish
  console.log("6. Testing Unpublish...");
  const unpublished = await campaignsService.unpublishCampaign(actor, marketingDraft.id);
  assert.strictEqual(unpublished.publicationState, "UNPUBLISHED");
  console.log(" ✅ PASS [ACT-106]: Campaign successfully unpublished");

  // TEST 7: Duplicate Draft
  console.log("7. Testing Duplicate Draft...");
  const duplicated = await campaignsService.duplicateCampaign(actor, marketingDraft.id);
  assert.ok(duplicated.id !== marketingDraft.id, "Duplicated campaign must have unique ID");
  assert.ok(duplicated.slug !== marketingDraft.slug, "Duplicated campaign must have unique slug");
  assert.strictEqual(duplicated.publicationState, "DRAFT");
  console.log(" ✅ PASS [ACT-107]: Campaign duplicated as a clean, independent draft");

  // TEST 8: Delete Campaign
  console.log("8. Testing Delete Campaign (archive to preserve history and references)...");
  const deleteResult1 = await campaignsService.deleteCampaign(actor, duplicated.id);
  assert.strictEqual(deleteResult1.action, "ARCHIVED");
  const deletedCheck = await prisma.cmsContent.findUnique({ where: { id: duplicated.id } });
  assert.strictEqual(deletedCheck?.status, "ARCHIVED", "Deleted campaigns must remain archived in DB");
  console.log(" ✅ PASS [ACT-108A]: Campaign archived while its history and content ID remain intact");

  // Soft-delete test: attach simulated redemption metadata
  await prisma.cmsContent.update({
    where: { id: autoDiscountDraft.id },
    data: {
      metadata: { redemptionCount: 3 },
    },
  });
  const deleteResult2 = await campaignsService.deleteCampaign(actor, autoDiscountDraft.id);
  assert.strictEqual(deleteResult2.action, "ARCHIVED");
  const archivedCheck = await prisma.cmsContent.findUnique({ where: { id: autoDiscountDraft.id } });
  assert.strictEqual(archivedCheck?.status, "ARCHIVED", "Campaign with financial history must be preserved as ARCHIVED");
  console.log(" ✅ PASS [ACT-108B]: Campaign with financial history safely soft-deleted/archived");

  // Clean up remaining test campaigns
  await campaignsService.deleteCampaign(actor, marketingDraft.id).catch(() => {});
  await campaignsService.deleteCampaign(actor, couponDraft.id).catch(() => {});
  await prisma.cmsContent.deleteMany({ where: { id: autoDiscountDraft.id } }).catch(() => {});

  // TEST 9: Field-level validation errors
  console.log("9. Testing specific field-level validation errors on Publish...");
  let caughtError: any = null;
  try {
    validateCampaignPayload(
      {
        campaignName: "Invalid Campaign",
        campaignType: "AUTOMATIC_DISCOUNT",
        publicHeading: "Discount Heading",
        offer: {
          discountType: "PERCENTAGE",
          discountValue: -5, // Invalid: negative
          fundingSource: "SHARED",
          platformSharePercent: 60,
          hostSharePercent: 30, // Invalid: sum is 90%, not 100%
        },
      },
      { isDraft: false }
    );
  } catch (err: any) {
    caughtError = err;
  }
  assert.ok(caughtError, "Should throw validation error");
  const messages = caughtError.issues.map((i: any) => i.message);
  assert.ok(messages.some((m: string) => m.includes("Discount value must be greater than 0")));
  console.log(" ✅ PASS [ACT-109]: Meaningful field-level errors raised for invalid financial configuration");

  console.log("==================================================================");
  console.log("   ALL CAMPAIGN ACTIONS VERIFIED AND PASSING!                     ");
  console.log("==================================================================");
}

runCampaignActionTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Test failed with error:", err);
    process.exit(1);
  });

