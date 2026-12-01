import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildBookingMethodSummary, buildHouseRulesSummary } from "../lib/listings/house-rules";
import { buildGuestSafetySummary } from "../lib/listings/safety-details";
import { buildCancellationPolicySchedule } from "../lib/refund/cancellation-schedule";
import { calculateRefundEligibility } from "../lib/refund/policy-engine";
import { toPublicListingDTO } from "../services/mappers";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("booking method shows Instant booking OR Request to book confirmation period exclusively", () => {
  const instant = buildBookingMethodSummary({ bookingMode: "INSTANT_BOOK", instantBook: true });
  assert.equal(instant.mode, "INSTANT_BOOK");
  assert.equal(instant.title, "Instant booking");
  assert.equal(instant.confirmationWindowHours, null);
  assert.doesNotMatch(instant.description, /24 hours/i);

  const request = buildBookingMethodSummary({ bookingMode: "REQUEST_TO_BOOK", bookingApprovalMode: "MANUAL", instantBook: false });
  assert.equal(request.mode, "REQUEST_TO_BOOK");
  assert.equal(request.title, "Request to book");
  assert.equal(request.confirmationWindowHours, 24);
  assert.match(request.description, /24 hours/);
});

test("check-in, checkout, timezone, standard rules, false booleans, and additional rules preserve host config", () => {
  const summary = buildHouseRulesSummary({
    bookingMode: "REQUEST_TO_BOOK",
    checkInStart: "15:00",
    checkInEnd: "22:00",
    checkOutTime: "11:00",
    city: "Riyadh",
    country: "Saudi Arabia",
    guests: 6,
    petsAllowed: false,
    smokingAllowed: false,
    quietHours: true,
    quietHoursStart: "22:00",
    quietHoursEnd: "07:00",
    eventsAllowed: false,
    photographyAllowed: false,
    additionalRules: "Remove shoes indoors.\nNo unregistered visitors after 10 PM.",
    securityDeposit: 50000,
    currency: "SAR",
  });

  assert.equal(summary.timeZone, "Asia/Riyadh");
  assert.match(summary.timeZoneDisplay, /Asia\/Riyadh/);
  assert.equal(summary.checkInSummary, "Check-in: 3:00 PM – 10:00 PM");
  assert.equal(summary.checkOutSummary, "Checkout before 11:00 AM");

  const ruleLabels = summary.standardRules.map((item) => item.label);
  assert(ruleLabels.includes("6 guests maximum overnight"));
  assert(ruleLabels.includes("No pets allowed"));
  assert(ruleLabels.includes("No smoking, vaping, or e-cigarettes"));
  assert(ruleLabels.includes("Quiet hours: 10:00 PM – 7:00 AM"));
  assert(ruleLabels.includes("No parties or events"));
  assert(ruleLabels.includes("No commercial photography or filming"));
  assert.equal(summary.additionalRulesText, "Remove shoes indoors.\nNo unregistered visitors after 10 PM.");
  assert.equal(summary.chargesAndRestrictions.length, 1);
  assert.match(summary.chargesAndRestrictions[0].label, /Security deposit:/);

  const petsSummary = buildHouseRulesSummary({
    petsAllowed: true,
    maxPets: 4,
    petFee: 15000,
    petRestrictions: "Only house-trained pets under 20kg.",
    currency: "SAR",
  });
  assert(petsSummary.standardRules.some((r) => r.label === "Pets allowed (up to 4 pets)"));
  assert(petsSummary.chargesAndRestrictions.some((c) => c.label === "Pet restrictions" && c.detail === "Only house-trained pets under 20kg."));
  assert(petsSummary.chargesAndRestrictions.some((c) => c.label.startsWith("Pet fee:")));
});

test("safety details strictly separate fields, prevent duplicate descriptions, and never mark unconfigured alarms installed", () => {
  const unconfigured = buildGuestSafetySummary({
    safetyDisclosures: [],
    safetyEquipment: [],
    safetyHazards: [],
    amenities: [],
  });
  const unconfiguredCo = unconfigured.devices.find((d) => d.key === "CARBON_MONOXIDE_ALARM");
  const unconfiguredSmoke = unconfigured.devices.find((d) => d.key === "SMOKE_ALARM");
  assert.equal(unconfiguredCo?.status, "not_reported");
  assert.equal(unconfiguredSmoke?.status, "not_reported");
  assert.doesNotMatch(unconfiguredCo?.title || "", /installed/i);
  assert.doesNotMatch(unconfiguredSmoke?.title || "", /installed/i);

  const configured = buildGuestSafetySummary({
    safetyHazards: [
      "CHILDREN_UNSUITABLE:YES:Open staircase on the second floor.",
      "INFANTS_UNSUITABLE:YES:Steep terrace step.",
      "POOL_NO_GATE:YES:Unfenced backyard lap pool.",
      "NEARBY_WATER:YES:Direct access to creek.",
    ],
    safetyDisclosures: [
      "SMOKE_ALARM:YES:Hallway & bedrooms",
      "CARBON_MONOXIDE_ALARM:NO",
      "MUST_CLIMB_STAIRS:YES:2 flights to loft.",
      "NO_PARKING_ON_PROPERTY:YES:Paid street parking nearby.",
      "POTENTIAL_FOR_NOISE:YES:Morning traffic on main road.",
    ],
    safetyEquipment: ["SMOKE_ALARM", "SMOKE_ALARM_DETAILS:Hallway & bedrooms", "FIRE_EXTINGUISHER"],
  });

  // No item uses another item's detail string
  const children = configured.considerations.find((c) => c.key === "CHILDREN_UNSUITABLE");
  const infants = configured.considerations.find((c) => c.key === "INFANTS_UNSUITABLE");
  const pool = configured.considerations.find((c) => c.key === "POOL_NO_GATE");
  const water = configured.considerations.find((c) => c.key === "NEARBY_WATER");
  assert.equal(children?.details, "Open staircase on the second floor.");
  assert.equal(infants?.details, "Steep terrace step.");
  assert.equal(pool?.details, "Unfenced backyard lap pool.");
  assert.equal(water?.details, "Direct access to creek.");

  // Smoke alarm deduplicated and CO alarm explicitly NOT installed
  const smokeDevices = configured.devices.filter((d) => d.key === "SMOKE_ALARM");
  const smokeDetailsNoise = configured.devices.filter((d) => d.key === "SMOKE_ALARM_DETAILS");
  assert.equal(smokeDevices.length, 1);
  assert.equal(smokeDevices[0].status, "installed");
  assert.equal(smokeDevices[0].details, "Hallway & bedrooms");
  assert.equal(smokeDetailsNoise.length, 0);

  const coDevice = configured.devices.find((d) => d.key === "CARBON_MONOXIDE_ALARM");
  assert.equal(coDevice?.status, "not_installed");
  assert.equal(coDevice?.title, "No carbon monoxide alarm");

  assert(configured.propertyInfo.some((p) => p.key === "MUST_CLIMB_STAIRS" && p.details === "2 flights to loft."));
  assert(configured.propertyInfo.some((p) => p.key === "NO_PARKING_ON_PROPERTY" && p.details === "Paid street parking nearby."));
  assert(configured.propertyInfo.some((p) => p.key === "POTENTIAL_FOR_NOISE" && p.details === "Morning traffic on main road."));
});

test("cancellation policy schedule dynamically computes deadlines by dates, overrides, stay length, and timezone", () => {
  const general = buildCancellationPolicySchedule({
    listing: {
      cancellationPolicy: "FLEXIBLE",
      longTermCancellationPolicy: "STRICT",
      checkInStart: "15:00",
      city: "Riyadh",
      country: "Saudi Arabia",
    },
  });
  assert.equal(general.hasDates, false);
  assert.equal(general.activePolicyId, "FLEXIBLE");
  assert.equal(general.longTermPolicyId, "STRICT");
  assert.equal(general.timeZone, "Asia/Riyadh");

  const flexibleShort = buildCancellationPolicySchedule({
    listing: {
      cancellationPolicy: "FLEXIBLE",
      longTermCancellationPolicy: "FIRM",
      checkInStart: "15:00",
      city: "Riyadh",
      country: "Saudi Arabia",
    },
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    referenceNow: new Date("2026-12-01T10:00:00Z"),
  });
  assert.equal(flexibleShort.hasDates, true);
  assert.equal(flexibleShort.stayCategory, "SHORT_TERM");
  assert.equal(flexibleShort.nights, 2);
  // 2026-12-10 15:00 Asia/Riyadh (UTC+3) = 12:00 UTC -> 24h earlier = 2026-12-09T12:00:00.000Z
  assert.equal(flexibleShort.fullRefundDeadline?.deadlineAtIso, "2026-12-09T12:00:00.000Z");
  assert.equal(flexibleShort.fullRefundDeadline?.isPassed, false);
  assert.equal(flexibleShort.partialRefundWindow, null);
  assert.ok(flexibleShort.nonRefundablePeriod);

  // Date-scoped override + Firm 50% partial window
  const firmWithOverride = buildCancellationPolicySchedule({
    listing: {
      cancellationPolicy: "FLEXIBLE",
      longTermCancellationPolicy: "FIRM",
      discounts: {
        customCancellationPolicies: {
          "2026-12-25": "FIRM",
        },
      },
      checkInStart: "15:00",
      city: "Riyadh",
      country: "Saudi Arabia",
    },
    checkIn: "2026-12-25",
    checkOut: "2026-12-29",
    referenceNow: new Date("2026-12-10T10:00:00Z"),
  });
  assert.equal(firmWithOverride.activePolicyId, "FIRM");
  assert.equal(firmWithOverride.fullRefundDeadline?.isPassed, true);
  assert.equal(firmWithOverride.partialRefundWindow?.accommodationRefundPercent, 50);
  assert.equal(firmWithOverride.partialRefundWindow?.isPassed, false);

  // LIMITED policy supported both by policy engine and UI schedule
  const limitedEngine = calculateRefundEligibility({
    bookingId: "b_limited",
    cancellationActor: "GUEST",
    effectiveCancellationTime: new Date("2026-12-15T12:00:00Z"), // 10 days before Dec 25 -> 50%
    policyIdSnapshot: "LIMITED",
    nights: 3,
    checkInDate: "2026-12-25",
    checkInTimeStr: "15:00",
    propertyTimeZone: "Asia/Riyadh",
    totalPrice: 100000,
    accommodationTotal: 80000,
    cleaningFee: 10000,
    serviceFee: 10000,
    taxes: 0,
    capturedAmount: 100000,
    alreadyRefundedAmount: 0,
  });
  assert.equal(limitedEngine.status, "ELIGIBLE");
  assert.equal(limitedEngine.accommodationRefund, 40000);

  // Long-term >= 28 nights uses host's longTermCancellationPolicy
  const longTermStay = buildCancellationPolicySchedule({
    listing: {
      cancellationPolicy: "FLEXIBLE",
      longTermCancellationPolicy: "STRICT",
      checkInStart: "15:00",
      city: "Riyadh",
      country: "Saudi Arabia",
    },
    checkIn: "2027-01-01",
    checkOut: "2027-02-01",
    referenceNow: new Date("2026-11-01T10:00:00Z"),
  });
  assert.equal(longTermStay.stayCategory, "LONG_TERM");
  assert.equal(longTermStay.activePolicyId, "STRICT_LONG_TERM");
});

test("toPublicListingDTO exposes propertyTimeZone while keeping sensitive access secrets and petFee private", () => {
  const dto = toPublicListingDTO({
    id: "l1",
    hostId: "h1",
    title: "Test Villa",
    description: "Desc",
    price: 50000,
    published: true,
    status: "ACTIVE",
    hostingType: "HOSTING_TYPE",
    placeCategory: "VILLA",
    propertyType: "VILLA",
    listingType: "ENTIRE_PLACE",
    locationSearch: "Riyadh",
    shortAddress: "Olaya",
    address: "123 Street",
    apartment: "Unit 4B",
    city: "Riyadh",
    district: "Olaya",
    postalCode: "11564",
    country: "Saudi Arabia",
    latitude: 24.7136,
    longitude: 46.6753,
    propertyTimeZone: "Asia/Riyadh",
    showExactLocation: false,
    guests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    photos: [],
    highlights: [],
    amenities: [],
    safetyDisclosures: [],
    safetyEquipment: [],
    safetyHazards: [],
    accessibilityFeatures: [],
    views: [],
    locationFeatures: [],
    houseRules: [],
    petFee: 10000,
    wifiPassword: "secret",
    doorCode: "1234",
    lockboxCode: "9999",
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as Parameters<typeof toPublicListingDTO>[0]);

  assert.equal(dto.propertyTimeZone, "Asia/Riyadh");
  assert.equal("petFee" in dto, false);
  assert.equal("wifiPassword" in dto, false);
  assert.equal("doorCode" in dto, false);
  assert.equal("lockboxCode" in dto, false);
});

test("Things to know components obey Airbnb grid structure and GEMINI font-weight guidelines", () => {
  const files = [
    "components/listings/detail/things-to-know-section.tsx",
    "components/listings/detail/things-to-know-modals.tsx",
    "app/listings/[id]/public-listing-detail-client.tsx",
  ];
  for (const file of files) {
    const src = read(file);
    assert.doesNotMatch(src, /\b(font-bold|font-semibold)\b|<b\b|<strong\b/i, `${file} obeys GEMINI font-weight rule`);
  }

  const sectionSrc = read("components/listings/detail/things-to-know-section.tsx");
  assert.match(sectionSrc, /grid-cols-1.*sm:grid-cols-2.*lg:grid-cols-3/, "Responsive 1/2/3-col grid configured");
  const modalsSrc = read("components/listings/detail/things-to-know-modals.tsx");
  assert.match(modalsSrc, /<ModalOverlay/, "Modals use accessible ModalOverlay");
  assert.match(modalsSrc, /item\.status !== "not_reported"/, "Hides redundant Not reported status pill badge");
  assert.match(modalsSrc, /Safety considerations/);
  assert.match(modalsSrc, /Safety devices/);
  assert.match(modalsSrc, /Property information/);
});
