import "dotenv/config";
import assert from "node:assert/strict";
import {
  SELECTION_METHODS,
  AUDIENCE_TYPES,
  DEFAULT_PROPERTY_FILTER,
  DEFAULT_PROPERTY_SELECTION,
  DEFAULT_AUDIENCE_TARGETING,
  PropertyFilterSchema,
  PropertySelectionSchema,
  AudienceTargetingSchema,
  CampaignPayloadSchema,
  validateCampaignPayload,
  formatSelectionSummary,
  formatAudienceSummary,
  type CampaignPayload,
  type HostParticipationRecord,
} from "@/lib/cms/campaign-registry";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";

console.log("==================================================================");
console.log("   HOMYZ — PHASE 01 / PART 02: PROPERTY ELIGIBILITY & AUDIENCE    ");
console.log("==================================================================");

// -----------------------------------------------------------------------------
// TEST 1: Selection Methods definition
// -----------------------------------------------------------------------------
assert.deepEqual(SELECTION_METHODS, ["AUTOMATIC", "MANUAL", "HYBRID"]);
console.log(" ✅ PASS [ELIG-201]: Exactly three selection methods supported (AUTOMATIC, MANUAL, HYBRID)");

// -----------------------------------------------------------------------------
// TEST 2: Audience Types definition
// -----------------------------------------------------------------------------
assert.deepEqual(AUDIENCE_TYPES, ["ALL", "NEW_GUESTS", "RETURNING_GUESTS"]);
console.log(" ✅ PASS [ELIG-202]: Audience types supported (ALL, NEW_GUESTS, RETURNING_GUESTS)");

// -----------------------------------------------------------------------------
// TEST 3: PropertyFilter schema validation & defaults
// -----------------------------------------------------------------------------
const emptyFilter = PropertyFilterSchema.parse({});
assert.equal(emptyFilter.country, null);
assert.equal(emptyFilter.city, null);
assert.equal(emptyFilter.category, null);
assert.deepEqual(emptyFilter.amenities, []);
assert.equal(emptyFilter.featuredOnly, false);
assert.equal(emptyFilter.minRating, null);

const customFilter = PropertyFilterSchema.parse({
  country: "Saudi Arabia",
  city: "Riyadh",
  category: "VILLA",
  amenities: ["wifi", "pool"],
  minPrice: 500,
  maxPrice: 3000,
  featuredOnly: true,
  minRating: 4.5,
});
assert.equal(customFilter.country, "Saudi Arabia");
assert.equal(customFilter.city, "Riyadh");
assert.equal(customFilter.category, "VILLA");
assert.deepEqual(customFilter.amenities, ["wifi", "pool"]);
assert.equal(customFilter.minPrice, 500);
assert.equal(customFilter.maxPrice, 3000);
assert.equal(customFilter.featuredOnly, true);
assert.equal(customFilter.minRating, 4.5);
console.log(" ✅ PASS [ELIG-203]: PropertyFilter schema validates and applies proper defaults");

// -----------------------------------------------------------------------------
// TEST 4: PropertySelection schema validation
// -----------------------------------------------------------------------------
const defaultSelection = PropertySelectionSchema.parse({});
assert.equal(defaultSelection.selectionMethod, "AUTOMATIC");
assert.deepEqual(defaultSelection.manualPropertyIds, []);

const manualSelection = PropertySelectionSchema.parse({
  selectionMethod: "MANUAL",
  manualPropertyIds: ["prop_1", "prop_2", "prop_3"],
});
assert.equal(manualSelection.selectionMethod, "MANUAL");
assert.deepEqual(manualSelection.manualPropertyIds, ["prop_1", "prop_2", "prop_3"]);
console.log(" ✅ PASS [ELIG-204]: PropertySelection supports Automatic, Manual, and Hybrid");

// -----------------------------------------------------------------------------
// TEST 5: AudienceTargeting schema validation
// -----------------------------------------------------------------------------
const defaultAudience = AudienceTargetingSchema.parse({});
assert.equal(defaultAudience.audienceType, "ALL");
assert.deepEqual(defaultAudience.visitorCountries, []);

const targetedAudience = AudienceTargetingSchema.parse({
  audienceType: "NEW_GUESTS",
  visitorCountries: ["sa", "ae", "gb"],
});
assert.equal(targetedAudience.audienceType, "NEW_GUESTS");
assert.deepEqual(targetedAudience.visitorCountries, ["SA", "AE", "GB"]);
console.log(" ✅ PASS [ELIG-205]: AudienceTargeting validates and normalizes visitor country codes");

// -----------------------------------------------------------------------------
// TEST 6: CampaignPayload includes selection and audience
// -----------------------------------------------------------------------------
const fullPayload = validateCampaignPayload({
  campaignName: "Riyadh Season Luxury Villas",
  campaignType: "AUTOMATIC_DISCOUNT",
  publicHeading: "Exclusive 15% Off Luxury Villas in Riyadh",
  subtitle: "Limited time seasonal savings",
  description: "Special automatic promotion for stays in Riyadh.",
  slug: "riyadh-season-luxury-villas",
  coverImageUrl: "https://images.unsplash.com/photo-1582268611958-ebfd161ef9cf",
  coverImageAlt: "Luxury Villa",
  promotionalLabel: "Riyadh Season",
  cta: { label: "View Villas", targetType: "CAMPAIGN_PROPERTIES", targetReference: "" },
  offer: {
    discountType: "PERCENTAGE",
    discountValue: 15,
    currency: "SAR",
    fundingSource: "SHARED",
    platformSharePercent: 50,
    hostSharePercent: 50,
  },
  propertySelection: {
    selectionMethod: "HYBRID",
    filters: {
      country: "Saudi Arabia",
      city: "Riyadh",
      category: "VILLA",
      amenities: ["wifi", "pool"],
      featuredOnly: true,
    },
    manualPropertyIds: ["villa_pinned_1", "villa_pinned_2"],
  },
  audience: {
    audienceType: "ALL",
    visitorCountries: ["SA", "AE"],
  },
  schedule: {
    startImmediately: true,
    startAt: null,
    endAt: null,
    timezone: "Asia/Riyadh",
  },
});

assert.equal(fullPayload.propertySelection.selectionMethod, "HYBRID");
assert.equal(fullPayload.cta.targetType, "CAMPAIGN_PROPERTIES");
assert.equal(fullPayload.propertySelection.filters.city, "Riyadh");
assert.deepEqual(fullPayload.propertySelection.manualPropertyIds, ["villa_pinned_1", "villa_pinned_2"]);
assert.equal(fullPayload.audience.audienceType, "ALL");
assert.deepEqual(fullPayload.audience.visitorCountries, ["SA", "AE"]);
console.log(" ✅ PASS [ELIG-206]: CampaignPayload cleanly incorporates propertySelection and audience targeting");

const legacyCampaignPayload = validateCampaignPayload({
  campaignName: "Legacy promotion",
  campaignType: "PROMOTIONAL_OFFER",
  offerMode: "AUTOMATIC",
  publicHeading: "Legacy promotion",
  slug: "legacy-promotion",
  cta: { label: "Browse stays", targetType: "PROPERTIES_RESULTS" },
  funding: {
    plannedDiscountType: "FIXED",
    proposedDiscountValue: 25,
    fundingType: "PLATFORM",
    currency: "SAR",
  },
}, { isDraft: true });
assert.equal(legacyCampaignPayload.campaignType, "AUTOMATIC_DISCOUNT");
assert.equal(legacyCampaignPayload.cta.targetType, "CAMPAIGN_PROPERTIES");
assert.equal(legacyCampaignPayload.offer.discountType, "FIXED_AMOUNT");
assert.equal(legacyCampaignPayload.offer.fundingSource, "HOMYZ");
console.log(" ✅ PASS [ELIG-206A]: Legacy campaign payload values normalize to the current schema");

// -----------------------------------------------------------------------------
// TEST 7: Summary formatters
// -----------------------------------------------------------------------------
assert.equal(formatSelectionSummary({ selectionMethod: "MANUAL", manualPropertyIds: ["p1", "p2"] }), "Manual (2 properties)");
assert.equal(formatSelectionSummary({ selectionMethod: "HYBRID", manualPropertyIds: ["p1"] }), "Hybrid (1 pinned + auto)");
assert.equal(formatSelectionSummary({ selectionMethod: "AUTOMATIC", filters: { country: "Saudi Arabia", city: "Riyadh" } }), "Auto (Saudi Arabia, Riyadh)");
assert.equal(formatAudienceSummary({ audienceType: "ALL", visitorCountries: [] }), "All Guests");
assert.equal(formatAudienceSummary({ audienceType: "NEW_GUESTS", visitorCountries: ["SA", "AE"] }), "New Guests Only (SA, AE)");
assert.equal(formatAudienceSummary({ audienceType: "RETURNING_GUESTS", visitorCountries: [] }), "Returning Guests Only");
console.log(" ✅ PASS [ELIG-207]: Selection and audience summary formatters produce accurate text");

// -----------------------------------------------------------------------------
// TEST 8: Stage B Readiness: Marketing campaigns are NOT_APPLICABLE
// -----------------------------------------------------------------------------
const mktEval = (campaignEligibilityService as any).evaluateStageBReadiness({
  campaignType: "MARKETING",
  offer: null,
  hostId: "host_1",
  listingId: "listing_1",
  hostParticipations: {},
});
assert.equal(mktEval.status, "NOT_APPLICABLE");
assert.equal(mktEval.isReady, true);
console.log(" ✅ PASS [ELIG-208]: Marketing campaigns require no host funding consent (NOT_APPLICABLE, ready)");

// -----------------------------------------------------------------------------
// TEST 9: Stage B Readiness: Homyz-funded campaigns are automatically READY
// -----------------------------------------------------------------------------
const homyzEval = (campaignEligibilityService as any).evaluateStageBReadiness({
  campaignType: "AUTOMATIC_DISCOUNT",
  offer: {
    fundingSource: "HOMYZ",
    discountType: "PERCENTAGE",
    discountValue: 10,
  },
  hostId: "host_2",
  listingId: "listing_2",
  hostParticipations: {},
});
assert.equal(homyzEval.status, "READY");
assert.equal(homyzEval.isReady, true);
console.log(" ✅ PASS [ELIG-209]: Homyz-funded campaigns are automatically READY (platform pays 100%)");

// -----------------------------------------------------------------------------
// TEST 10: Stage B Readiness: Host-funded and Shared require explicit authorization
// -----------------------------------------------------------------------------
const sharedOffer = {
  fundingSource: "SHARED",
  platformSharePercent: 50,
  hostSharePercent: 50,
  discountType: "PERCENTAGE",
  discountValue: 20,
};

// Case A: Missing or Pending record -> AWAITING_HOST_AUTHORIZATION
const pendingEval = (campaignEligibilityService as any).evaluateStageBReadiness({
  campaignType: "AUTOMATIC_DISCOUNT",
  offer: sharedOffer,
  hostId: "host_3",
  listingId: "listing_3",
  hostParticipations: {
    host_3: {
      status: "PENDING",
      acceptedListingIds: [],
    },
  },
});
assert.equal(pendingEval.status, "AWAITING_HOST_AUTHORIZATION");
assert.equal(pendingEval.isReady, false);

// Case B: Host ACCEPTED with specific listings
const acceptedEval = (campaignEligibilityService as any).evaluateStageBReadiness({
  campaignType: "AUTOMATIC_DISCOUNT",
  offer: sharedOffer,
  hostId: "host_3",
  listingId: "listing_3",
  hostParticipations: {
    host_3: {
      status: "ACCEPTED",
      acceptedListingIds: ["listing_3"],
    },
  },
});
assert.equal(acceptedEval.status, "READY");
assert.equal(acceptedEval.isReady, true);

// Case C: Host DECLINED or WITHDRAWN
const declinedEval = (campaignEligibilityService as any).evaluateStageBReadiness({
  campaignType: "AUTOMATIC_DISCOUNT",
  offer: sharedOffer,
  hostId: "host_3",
  listingId: "listing_3",
  hostParticipations: {
    host_3: {
      status: "DECLINED",
      acceptedListingIds: [],
    },
  },
});
assert.equal(declinedEval.status, "HOST_DECLINED");
assert.equal(declinedEval.isReady, false);
console.log(" ✅ PASS [ELIG-210]: Host-funded and Shared campaigns strictly enforce Host authorization (PENDING, ACCEPTED, DECLINED, WITHDRAWN)");

async function runAsyncTests() {
  // -----------------------------------------------------------------------------
  // TEST 11: Stage C Audience Targeting: Visitor country separation
  // -----------------------------------------------------------------------------
  // Matching visitor country
  const visitorCheck1 = await campaignEligibilityService.evaluateGuestAudience(
    {
      audienceType: "ALL",
      visitorCountries: ["SA", "AE"],
    },
    {
      visitorCountry: "SA",
    }
  );
  assert.equal(visitorCheck1.eligible, true);

  // Non-matching visitor country
  const visitorCheck2 = await campaignEligibilityService.evaluateGuestAudience(
    {
      audienceType: "ALL",
      visitorCountries: ["SA", "AE"],
    },
    {
      visitorCountry: "US",
    }
  );
  assert.equal(visitorCheck2.eligible, false);
  assert.ok(visitorCheck2.reason?.includes("visitors from"));
  console.log(" ✅ PASS [ELIG-211]: Guest visitor country correctly separated from property location and evaluated");
}

runAsyncTests().then(() => {
  // -----------------------------------------------------------------------------
  // TEST 12: In-memory filter matching utility
  // -----------------------------------------------------------------------------
  const testListing = {
    city: "Riyadh",
    country: "Saudi Arabia",
    price: 150000, // 1,500 SAR
    propertyType: "VILLA",
    isFeatured: true,
    amenities: ["wifi", "pool", "kitchen"],
  };

  assert.equal(
    (campaignEligibilityService as any).doesListingMatchFilter(testListing, {
      country: "Saudi Arabia",
      city: "Riyadh",
      category: "VILLA",
      amenities: ["pool"],
      minPrice: 1000,
      maxPrice: 2000,
      featuredOnly: true,
    }),
    true
  );

  // Mismatch price
  assert.equal(
    (campaignEligibilityService as any).doesListingMatchFilter(testListing, {
      maxPrice: 1200,
    }),
    false
  );

  // Mismatch amenity
  assert.equal(
    (campaignEligibilityService as any).doesListingMatchFilter(testListing, {
      amenities: ["hot_tub"],
    }),
    false
  );
  console.log(" ✅ PASS [ELIG-212]: In-memory property filter matching accurately evaluates location, category, price, and amenities");

  console.log("==================================================================");
  console.log("   ALL PHASE 01 / PART 02 TESTS PASSED SUCCESSFULLY!             ");
  console.log("==================================================================");
});
