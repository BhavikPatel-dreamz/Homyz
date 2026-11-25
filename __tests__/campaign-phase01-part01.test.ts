import assert from "node:assert/strict";
import {
  CAMPAIGN_TYPES,
  DISCOUNT_TYPES,
  FUNDING_SOURCES,
  generateCampaignSlug,
  normalizeCouponCode,
  getCampaignEffectiveStatus,
  getCampaignFinancialReadiness,
  formatDiscountSummary,
  validateCampaignPayload,
  type CampaignPayload,
} from "@/lib/cms/campaign-registry";
import { buildCampaignCtaHref } from "@/lib/campaign/cta-navigation";

console.log("==================================================================");
console.log("   HOMYZ — PHASE 01 / PART 01: CAMPAIGN FOUNDATION TESTS           ");
console.log("==================================================================");

// -----------------------------------------------------------------------------
// TEST 1: Campaign types definition
// -----------------------------------------------------------------------------
assert.deepEqual(CAMPAIGN_TYPES, ["MARKETING", "AUTOMATIC_DISCOUNT", "COUPON"]);
console.log(" ✅ PASS [CMP-101]: Strictly three campaign types supported");

// -----------------------------------------------------------------------------
// TEST 2: Marketing Campaign validation (financial fields cleared)
// -----------------------------------------------------------------------------
const marketingPayload = validateCampaignPayload({
  campaignName: "Discover Dubai 2026",
  campaignType: "MARKETING",
  publicHeading: "Discover Luxury Dubai Stays",
  subtitle: "Explore high-end vacation villas",
  description: "Seasonal promotional spotlight on Dubai properties.",
  slug: "discover-dubai-2026",
  coverImageUrl: "https://images.unsplash.com/photo-1512453979798-5ea266f8880c",
  coverImageAlt: "Dubai skyline",
  promotionalLabel: "Featured Spotlight",
  cta: { label: "Explore Dubai", targetType: "INTERNAL_PAGE", targetReference: "/stays" },
  offer: {
    discountType: "PERCENTAGE",
    discountValue: 20,
    fundingSource: "HOMYZ",
  },
  schedule: {
    startImmediately: true,
    startAt: null,
    endAt: null,
    timezone: "Asia/Dubai",
  },
});

assert.equal(marketingPayload.campaignType, "MARKETING");
assert.equal(marketingPayload.offer.discountType, null, "Marketing campaign must clear discountType");
assert.equal(marketingPayload.offer.discountValue, null, "Marketing campaign must clear discountValue");
assert.equal(marketingPayload.offer.fundingSource, null, "Marketing campaign must clear fundingSource");
assert.equal(getCampaignFinancialReadiness("MARKETING"), "NOT_APPLICABLE");
assert.equal(formatDiscountSummary(marketingPayload.offer, "MARKETING"), "No financial discount");
console.log(" ✅ PASS [CMP-102]: Marketing campaign hides and ignores financial fields");

// -----------------------------------------------------------------------------
// TEST 3: Automatic Discount validation (Percentage & Fixed Amount)
// -----------------------------------------------------------------------------
const autoPercentage = validateCampaignPayload({
  campaignName: "Eid Special 2026",
  campaignType: "AUTOMATIC_DISCOUNT",
  publicHeading: "Eid Mubarak Special - 15% Off",
  slug: "eid-special-2026",
  offer: {
    discountType: "PERCENTAGE",
    discountValue: 15,
    currency: "SAR",
    fundingSource: "HOMYZ",
    maxDiscountPerBooking: 300,
    minBookingAmount: 1000,
    minStayNights: 2,
  },
  schedule: {
    startImmediately: false,
    startAt: "2026-03-20T00:00:00.000Z",
    endAt: "2026-03-30T00:00:00.000Z",
    timezone: "Asia/Riyadh",
  },
});

assert.equal(autoPercentage.offer.discountType, "PERCENTAGE");
assert.equal(autoPercentage.offer.discountValue, 15);
assert.equal(formatDiscountSummary(autoPercentage.offer, "AUTOMATIC_DISCOUNT"), "15% off");

// Exceeding 100% percentage discount must fail
assert.throws(() => {
  validateCampaignPayload({
    ...autoPercentage,
    offer: { ...autoPercentage.offer, discountValue: 120 },
  });
});

const autoFixed = validateCampaignPayload({
  campaignName: "Summer Stays Discount",
  campaignType: "AUTOMATIC_DISCOUNT",
  publicHeading: "SAR 100 Off Summer Stays",
  slug: "summer-stays-discount",
  offer: {
    discountType: "FIXED_AMOUNT",
    discountValue: 100,
    currency: "SAR",
    fundingSource: "HOST",
  },
  schedule: {
    startImmediately: true,
    timezone: "UTC",
  },
});

assert.equal(autoFixed.offer.discountType, "FIXED_AMOUNT");
assert.equal(autoFixed.offer.discountValue, 100);
assert.equal(formatDiscountSummary(autoFixed.offer, "AUTOMATIC_DISCOUNT"), "SAR 100 off");
console.log(" ✅ PASS [CMP-103]: Automatic discount supports percentage and fixed amounts correctly");

// -----------------------------------------------------------------------------
// TEST 4: Coupon Campaign requires unique, normalized code
// -----------------------------------------------------------------------------
assert.equal(normalizeCouponCode(" homyz10 "), "HOMYZ10");
assert.equal(normalizeCouponCode("dubai-2026!"), "DUBAI-2026");
assert.equal(normalizeCouponCode(""), null);

const couponPayload = validateCampaignPayload({
  campaignName: "Promo Code Launch",
  campaignType: "COUPON",
  publicHeading: "Use Code HOMYZ10 for 10% Off",
  slug: "promo-code-launch",
  offer: {
    discountType: "PERCENTAGE",
    discountValue: 10,
    currency: "SAR",
    fundingSource: "HOMYZ",
    couponCode: "  homyz10  ",
  },
  schedule: {
    startImmediately: true,
    timezone: "UTC",
  },
});

assert.equal(couponPayload.offer.couponCode, "HOMYZ10", "Coupon code must be normalized to uppercase");

// Missing coupon code in Coupon campaign must fail
assert.throws(() => {
  validateCampaignPayload({
    ...couponPayload,
    offer: { ...couponPayload.offer, couponCode: "" },
  });
});
console.log(" ✅ PASS [CMP-104]: Coupon campaign enforces valid normalized coupon codes");

// -----------------------------------------------------------------------------
// TEST 5: Funding Sources and Shared Split validation
// -----------------------------------------------------------------------------
assert.deepEqual(FUNDING_SOURCES, ["HOMYZ", "HOST", "SHARED"]);

// Valid shared funding (60% + 40% = 100%)
const sharedPayload = validateCampaignPayload({
  campaignName: "Shared Summer Promo",
  campaignType: "AUTOMATIC_DISCOUNT",
  publicHeading: "Shared 20% Off",
  slug: "shared-summer-promo",
  offer: {
    discountType: "PERCENTAGE",
    discountValue: 20,
    currency: "SAR",
    fundingSource: "SHARED",
    platformSharePercent: 60,
    hostSharePercent: 40,
  },
  schedule: {
    startImmediately: true,
    timezone: "UTC",
  },
});
assert.equal(sharedPayload.offer.platformSharePercent, 60);
assert.equal(sharedPayload.offer.hostSharePercent, 40);

// Invalid shared funding (50% + 40% = 90% != 100%) must fail
assert.throws(() => {
  validateCampaignPayload({
    ...sharedPayload,
    offer: {
      ...sharedPayload.offer,
      platformSharePercent: 50,
      hostSharePercent: 40,
    },
  });
});
console.log(" ✅ PASS [CMP-105]: Funding sources and 100% shared contribution validation pass");

// -----------------------------------------------------------------------------
// TEST 6: CTA reference validation
// -----------------------------------------------------------------------------
const validCta = validateCampaignPayload({
  campaignName: "CTA Test Campaign",
  campaignType: "MARKETING",
  publicHeading: "CTA Test Heading",
  slug: "cta-test-campaign",
  cta: {
    label: "Explore Riyadh",
    targetType: "DESTINATION",
    targetReference: "riyadh-saudi-arabia",
  },
  schedule: { startImmediately: true, timezone: "UTC" },
});
assert.equal(validCta.cta.targetType, "DESTINATION");
assert.equal(validCta.cta.targetReference, "riyadh-saudi-arabia");

// Missing targetReference when targetType is DESTINATION must fail
assert.throws(() => {
  validateCampaignPayload({
    ...validCta,
    cta: {
      label: "Explore Riyadh",
      targetType: "DESTINATION",
      targetReference: "",
    },
  });
});
console.log(" ✅ PASS [CMP-106]: CTA target references validate strictly");

// CTA actions clear incompatible references and no-button campaigns never
// retain a stale label that could render as a broken public CTA.
const editorialCta = validateCampaignPayload({
  campaignName: "Editorial Campaign",
  campaignType: "MARKETING",
  publicHeading: "Editorial heading",
  slug: "editorial-campaign",
  cta: { label: "Old button", targetType: "NONE", targetReference: "old-reference" },
  schedule: { startImmediately: true, timezone: "UTC" },
});
assert.equal(editorialCta.cta.label, "");
assert.equal(editorialCta.cta.targetReference, "");

const propertyResultsCta = validateCampaignPayload({
  ...editorialCta,
  cta: { label: "Explore stays", targetType: "CAMPAIGN_PROPERTIES", targetReference: "must-not-persist" },
});
assert.equal(propertyResultsCta.cta.targetReference, "");

assert.throws(() => validateCampaignPayload({
  ...editorialCta,
  cta: { label: "Explore", targetType: "INTERNAL_PAGE", targetReference: "https://example.com" },
}));
console.log(" ✅ PASS [CMP-106A]: CTA actions clear incompatible references and reject external routes");

assert.equal(buildCampaignCtaHref("campaign-1", "NONE", ""), undefined);
assert.equal(buildCampaignCtaHref("campaign-1", "CAMPAIGN_PROPERTIES", ""), "/listings?campaign=campaign-1");
assert.equal(
  buildCampaignCtaHref("campaign-1", "DESTINATION", "destination-id", { cityName: "Riyadh", countryName: "Saudi Arabia", countryCode: "SA" }),
  "/listings?campaign=campaign-1&destination=Riyadh&city=Riyadh&country=Saudi+Arabia&countryCode=SA",
);
assert.equal(buildCampaignCtaHref("campaign-1", "PROPERTY", "listing-1"), "/listings/listing-1?campaign=campaign-1");
assert.equal(buildCampaignCtaHref("campaign-1", "INTERNAL_PAGE", "/destinations"), "/destinations");
assert.equal(buildCampaignCtaHref("campaign-1", "INTERNAL_PAGE", "//external.example"), undefined);
console.log(" ✅ PASS [CMP-106B]: All CTA actions produce only their intended public navigation");

// -----------------------------------------------------------------------------
// TEST 7: Slug generation and sanitation
// -----------------------------------------------------------------------------
assert.equal(generateCampaignSlug("Summer Getaways 2026!"), "summer-getaways-2026");
assert.equal(generateCampaignSlug("  Discover -- Saudi Arabia -- "), "discover-saudi-arabia");
assert.equal(generateCampaignSlug("HOMYZ_SPECIAL"), "homyz-special");
console.log(" ✅ PASS [CMP-107]: Slug generation produces clean canonical URL tokens");

// -----------------------------------------------------------------------------
// TEST 8: Effective Status Lifecycle Transitions
// -----------------------------------------------------------------------------
const now = new Date("2026-06-15T12:00:00.000Z");

// Draft
assert.equal(
  getCampaignEffectiveStatus({ publicationState: "DRAFT", schedule: null, now }),
  "DRAFT"
);

// Unpublished
assert.equal(
  getCampaignEffectiveStatus({ publicationState: "UNPUBLISHED", schedule: null, now }),
  "UNPUBLISHED"
);

// Scheduled in future
assert.equal(
  getCampaignEffectiveStatus({
    publicationState: "PUBLISHED",
    schedule: {
      startImmediately: false,
      startAt: "2026-07-01T00:00:00.000Z",
      endAt: "2026-07-15T00:00:00.000Z",
      timezone: "UTC",
    },
    now,
  }),
  "SCHEDULED"
);

// Active (start in past, end in future)
assert.equal(
  getCampaignEffectiveStatus({
    publicationState: "PUBLISHED",
    schedule: {
      startImmediately: false,
      startAt: "2026-06-01T00:00:00.000Z",
      endAt: "2026-06-30T00:00:00.000Z",
      timezone: "UTC",
    },
    now,
  }),
  "ACTIVE"
);

// Active (startImmediately, no end date)
assert.equal(
  getCampaignEffectiveStatus({
    publicationState: "PUBLISHED",
    schedule: {
      startImmediately: true,
      startAt: null,
      endAt: null,
      timezone: "UTC",
    },
    now,
  }),
  "ACTIVE"
);

// Paused (even if within active window)
assert.equal(
  getCampaignEffectiveStatus({
    publicationState: "PUBLISHED",
    paused: true,
    schedule: {
      startImmediately: true,
      startAt: "2026-06-01T00:00:00.000Z",
      endAt: "2026-06-30T00:00:00.000Z",
      timezone: "UTC",
    },
    now,
  }),
  "PAUSED"
);

// Expired (end date in past)
assert.equal(
  getCampaignEffectiveStatus({
    publicationState: "PUBLISHED",
    schedule: {
      startImmediately: false,
      startAt: "2026-05-01T00:00:00.000Z",
      endAt: "2026-06-01T00:00:00.000Z",
      timezone: "UTC",
    },
    now,
  }),
  "EXPIRED"
);
console.log(" ✅ PASS [CMP-108]: Effective lifecycle status mapping (Draft, Scheduled, Active, Paused, Expired) accurate");

// -----------------------------------------------------------------------------
// TEST 9: Schedule validation (end date after start date, valid IANA timezone)
// -----------------------------------------------------------------------------
assert.throws(() => {
  validateCampaignPayload({
    campaignName: "Date Error Test",
    campaignType: "MARKETING",
    publicHeading: "Date Error",
    slug: "date-error-test",
    schedule: {
      startImmediately: false,
      startAt: "2026-07-10T00:00:00.000Z",
      endAt: "2026-07-05T00:00:00.000Z", // Earlier than start
      timezone: "UTC",
    },
  });
});

assert.throws(() => {
  validateCampaignPayload({
    campaignName: "Timezone Error Test",
    campaignType: "MARKETING",
    publicHeading: "Timezone Error",
    slug: "timezone-error-test",
    schedule: {
      startImmediately: true,
      timezone: "Invalid/Fake_Zone",
    },
  });
});
console.log(" ✅ PASS [CMP-109]: Schedule timestamps and IANA timezone validation pass");

console.log("==================================================================");
console.log("   ALL CAMPAIGN FOUNDATION TESTS PASSED SUCCESSFULLY!             ");
console.log("==================================================================");
