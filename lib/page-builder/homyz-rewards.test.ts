import assert from "node:assert/strict";
import test from "node:test";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { buildHomyzRewardsPuckData, HOMYZ_REWARDS_INTRO, HOMYZ_REWARDS_SLUG, HOMYZ_REWARDS_TITLE } from "./homyz-rewards";
import { convertInformationDocumentToPuck } from "./information-migration";

test("Homyz Rewards Puck layout validates and contains exact authoritative terms without legacy programs, timestamps, or social features", () => {
  const data = buildHomyzRewardsPuckData();
  assert.equal(isValidPageBuilderData(data), true);
  assert.equal(data.root.props?.title, HOMYZ_REWARDS_TITLE);
  assert.equal(data.root.props?.description, HOMYZ_REWARDS_INTRO);
  assert.equal(data.root.props?.slug, HOMYZ_REWARDS_SLUG);
  assert.equal(data.root.props?.fontFamily, "poppins");

  const json = JSON.stringify(data);
  // Required authoritative content
  assert.ok(json.includes("Explorer Tier"));
  assert.ok(json.includes("0–4 Nights"));
  assert.ok(json.includes("Member-only seasonal rates and instant digital check-in access."));
  assert.ok(json.includes("Voyager Tier"));
  assert.ok(json.includes("5–14 Nights"));
  assert.ok(json.includes("1.5x Homyz Points per SAR spent"));
  assert.ok(json.includes("Ambassador Tier"));
  assert.ok(json.includes("15+ Nights"));
  assert.ok(json.includes("2x Homyz Points per SAR spent"));
  assert.ok(json.includes("48 hours after check-out"));
  assert.ok(json.includes("100 Points = SAR 1.00"));
  assert.ok(json.includes("18 months from the date of last qualifying booking activity"));
  assert.ok(json.includes("no cash redemption value"));
  assert.ok(json.includes("/listings"));

  // Forbidden legacy programs, timestamps, and social features
  assert.doesNotMatch(json, /stayelite/i);
  assert.doesNotMatch(json, /referral/i);
  assert.doesNotMatch(json, /last updated/i);
  assert.doesNotMatch(json, /december 2026/i);
  assert.doesNotMatch(json, /\blike count|\bcomment count|\bsocial feed/i);
});

test("convertInformationDocumentToPuck routes guest-loyalty-and-rewards-program to Homyz Rewards layout", () => {
  const res = convertInformationDocumentToPuck({
    id: "cmxrc1lgg004g24as7lsqc3gk",
    slug: HOMYZ_REWARDS_SLUG,
    kind: "POLICY",
    audience: "GUEST",
    status: "PUBLISHED",
    approvalStatus: "APPROVED",
    sourceDocumentNumber: "37",
    documentNumber: "37",
    documentVersion: "December 2026",
    effectiveAt: null,
    jurisdiction: null,
    updatedAt: "2026-12-21T00:00:00Z",
    publishedAt: "2026-12-18T00:00:00Z",
    translations: [{
      locale: "en",
      title: HOMYZ_REWARDS_TITLE,
      excerpt: `${HOMYZ_REWARDS_INTRO} Last Updated: December 2026 | Jurisdiction: Kingdom of Saudi Arabia`,
      heroTitle: null,
      heroDescription: null,
      metaTitle: null,
      metaDescription: null,
    }],
    sections: [],
    faqs: [],
    related: [{ targetSlug: "host-and-guest-referral-program", targetKind: "POLICY", targetAudience: "PUBLIC", targetTitle: "Referral", targetExcerpt: null }],
    primaryCategorySlug: "guest-account-security",
  });
  assert.equal(res.templateId, "homyz-rewards");
  assert.equal(isValidPageBuilderData(res.data), true);
  assert.doesNotMatch(JSON.stringify(res.data), /referral|stayelite|last updated|december 2026/i);
});

