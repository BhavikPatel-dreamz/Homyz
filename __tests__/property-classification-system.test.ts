import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  MASTER_PROPERTY_TYPES,
  PROPERTY_CATEGORIES,
  PROPERTY_SIZE_UNITS,
  TOTAL_PROPERTY_ROOM_RANGES,
  classifyRoomCountToRange,
  expandPropertyTypeFilterTerms,
  formatListingClassificationLabel,
  getAllowedListingTypes,
  getPropertyCategoryLabel,
  getPropertyTypeDescription,
  getPropertyTypeLabel,
  getPropertyTypesForCategory,
  getTotalPropertyRoomsRangeLabel,
  inferCategoryForPropertyType,
  isClassificationCombinationValid,
  resolveClassificationFieldRules,
} from "../lib/constants/property-classification";
import {
  computeListingClassificationBackfill,
  rollbackClassificationBackfill,
  runIdempotentClassificationBackfill,
  type MigrationCandidateListing,
} from "../lib/listings/classification-migration";
import {
  canonicalPropertyType,
  listingTypeLabel,
  normalizeMostLikeSelection,
  propertyTypeLabel,
} from "../lib/constants/listing-enums";
import { createListingSchema, updateListingSchema } from "../lib/validation/listing";
import { toListingDTO, toPublicListingCardDTO, toPublicListingDTO } from "../services/mappers";

test("1. Master taxonomy covers all 6 categories, all reference property types, and unique definitions", () => {
  assert.equal(PROPERTY_CATEGORIES.length, 6);
  const categoryLabels = PROPERTY_CATEGORIES.map((c) => c.label);
  assert.deepEqual(categoryLabels, [
    "Flat",
    "House",
    "Secondary unit",
    "Unique space",
    "Bed and breakfast",
    "Boutique hotel",
  ]);

  // Unique master property type codes (multi-category types appear once with categories[])
  const seenCodes = new Set<string>();
  for (const pt of MASTER_PROPERTY_TYPES) {
    assert.ok(!seenCodes.has(pt.code), `Duplicate master property type code: ${pt.code}`);
    seenCodes.add(pt.code);
    assert.ok(pt.description.trim().length > 15, `Missing description for ${pt.code}`);
    assert.ok(pt.categories.length >= 1, `Missing categories for ${pt.code}`);
  }

  // Exact counts & membership per category (preserving core + preserved Homyz types)
  const flatCodes = getPropertyTypesForCategory("APARTMENT").map((t) => t.code);
  for (const code of ["RENTAL_UNIT", "APARTMENT", "SERVICED_APARTMENT", "LOFT", "STUDIO", "PENTHOUSE", "DUPLEX"]) {
    assert.ok(flatCodes.includes(code), `Flat must include ${code}`);
  }

  const houseCodes = getPropertyTypesForCategory("HOUSE").map((t) => t.code);
  for (const code of [
    "HOME", "TOWNHOUSE", "BUNGALOW", "CABIN", "CHALET", "EARTH_HOME",
    "HUT", "LIGHTHOUSE", "VILLA", "DOME", "COTTAGE", "FARM_STAY",
    "HOUSEBOAT", "TINY_HOME", "CYCLADIC_HOME",
  ]) {
    assert.ok(houseCodes.includes(code), `House must include ${code}`);
  }

  assert.deepEqual(
    getPropertyTypesForCategory("SECONDARY_UNIT").map((t) => t.code),
    ["GUEST_HOUSE", "GUEST_SUITE", "FARM_STAY"],
  );

  const uniqueCodes = getPropertyTypesForCategory("UNIQUE_SPACE").map((t) => t.code);
  for (const code of [
    "BOAT", "CASTLE", "CAVE", "EARTH_HOME", "HUT", "ICE_DOME", "ISLAND",
    "LIGHTHOUSE", "PLANE", "CAMPER_RV", "TENT", "TIPI", "TRAIN", "TREEHOUSE",
    "YURT", "OTHER", "DOME", "BARN", "CAMPSITE", "FARM_STAY", "HOUSEBOAT",
    "TINY_HOME", "WINDMILL", "BUS", "HOLIDAY_PARK", "RANCH",
    "RELIGIOUS_BUILDING", "RIAD", "CONTAINER", "TOWER",
  ]) {
    assert.ok(uniqueCodes.includes(code), `Unique space must include ${code}`);
  }

  assert.deepEqual(
    getPropertyTypesForCategory("BED_AND_BREAKFAST").map((t) => t.code),
    ["BED_AND_BREAKFAST", "NATURE_LODGE", "FARM_STAY"],
  );

  assert.deepEqual(
    getPropertyTypesForCategory("BOUTIQUE_HOTEL").map((t) => t.code),
    ["BOUTIQUE_HOTEL", "NATURE_LODGE", "HOSTEL", "SERVICED_APARTMENT", "HERITAGE_HOTEL", "APARTHOTEL", "HOTEL", "RESORT"],
  );
});

test("2. Category -> Property type -> Listing type compatibility matrix enforces exact Airbnb & Homyz rules", () => {
  const flatRental = getAllowedListingTypes("APARTMENT", "RENTAL_UNIT").map((l) => l.code);
  assert.deepEqual(flatRental, ["ENTIRE_PLACE", "ROOM", "SHARED_ROOM"]);

  const houseHome = getAllowedListingTypes("HOUSE", "HOME").map((l) => l.code);
  assert.deepEqual(houseHome, ["ENTIRE_PLACE", "ROOM", "SHARED_ROOM"]);

  const hotelServiced = getAllowedListingTypes("BOUTIQUE_HOTEL", "SERVICED_APARTMENT").map((l) => l.code);
  assert.deepEqual(hotelServiced, ["ENTIRE_PLACE", "ROOM", "SHARED_ROOM"]);

  const hotelHostel = getAllowedListingTypes("BOUTIQUE_HOTEL", "HOSTEL").map((l) => l.code);
  assert.deepEqual(hotelHostel, ["ROOM", "SHARED_ROOM"]);

  const hotelNature = getAllowedListingTypes("BOUTIQUE_HOTEL", "NATURE_LODGE").map((l) => l.code);
  assert.deepEqual(hotelNature, ["ROOM", "SHARED_ROOM"]);

  const bnbNature = getAllowedListingTypes("BED_AND_BREAKFAST", "NATURE_LODGE").map((l) => l.code);
  assert.deepEqual(bnbNature, ["ROOM", "SHARED_ROOM"]);

  const bnbFarm = getAllowedListingTypes("BED_AND_BREAKFAST", "FARM_STAY").map((l) => l.code);
  assert.deepEqual(bnbFarm, ["ENTIRE_PLACE", "ROOM", "SHARED_ROOM"]);

  // Reject cross-category mismatch
  assert.equal(
    isClassificationCombinationValid({
      placeCategory: "APARTMENT",
      propertyType: "VILLA",
      listingType: "ENTIRE_PLACE",
    }).valid,
    false,
  );

  // Reject disallowed listing types (e.g. ENTIRE_PLACE on HOSTEL or NATURE_LODGE or BOUTIQUE_HOTEL)
  assert.equal(
    isClassificationCombinationValid({
      placeCategory: "BOUTIQUE_HOTEL",
      propertyType: "HOSTEL",
      listingType: "ENTIRE_PLACE",
    }).valid,
    false,
  );
  assert.equal(
    isClassificationCombinationValid({
      placeCategory: "BED_AND_BREAKFAST",
      propertyType: "NATURE_LODGE",
      listingType: "ENTIRE_PLACE",
    }).valid,
    false,
  );

  // Multi-category property types remain valid across each parent category without conflict
  for (const cat of ["HOUSE", "SECONDARY_UNIT", "UNIQUE_SPACE", "BED_AND_BREAKFAST"] as const) {
    assert.equal(
      isClassificationCombinationValid({
        placeCategory: cat,
        propertyType: "FARM_STAY",
        listingType: "ENTIRE_PLACE",
      }).valid,
      true,
    );
  }
});

test("3. Dependent rule resolver clears incompatible children when parent changes and governs hospitality room ranges", () => {
  // Hostel shows Room + Shared room and requires total rooms
  const hostelRules = resolveClassificationFieldRules({
    placeCategory: "BOUTIQUE_HOTEL",
    propertyType: "HOSTEL",
    listingType: "ENTIRE_PLACE", // Incompatible -> must clear
  });
  assert.equal(hostelRules.selectedPropertyType?.code, "HOSTEL");
  assert.equal(hostelRules.selectedListingTypeCode, null);
  assert.equal(hostelRules.isSelectionComplete, false);
  assert.equal(hostelRules.showsTotalPropertyRooms, true);
  assert.equal(hostelRules.requiresTotalPropertyRooms, true);

  // Switching Boutique hotel + Hostel -> Flat: incompatible propertyType cleared cleanly
  const flatReset = resolveClassificationFieldRules({
    placeCategory: "FLAT", // Legacy / short code alias resolves to APARTMENT
    propertyType: "HOSTEL",
    listingType: "ROOM",
  });
  assert.equal(flatReset.categoryCode, "APARTMENT");
  assert.equal(flatReset.selectedPropertyType, null);
  assert.equal(flatReset.selectedListingTypeCode, null);
  assert.equal(flatReset.showsTotalPropertyRooms, false);

  // Ambiguous hospitality range boundary: 50 -> "41–50", 51 -> "50+"
  assert.deepEqual(
    TOTAL_PROPERTY_ROOM_RANGES.map((r) => r.label),
    ["2–5", "6–10", "11–20", "21–30", "31–40", "41–50", "50+"],
  );
  assert.equal(classifyRoomCountToRange(50), "RANGE_41_50");
  assert.equal(classifyRoomCountToRange(51), "RANGE_OVER_50");
  assert.equal(getTotalPropertyRoomsRangeLabel("50+"), "50+");
  assert.equal(getTotalPropertyRoomsRangeLabel("41-50"), "41–50");
});

test("4. Shared descriptions, localization compatibility, size units & public headline formatter", () => {
  assert.equal(
    getPropertyTypeDescription("HOME"),
    "A home that may stand alone or have shared walls.",
  );
  assert.equal(
    getPropertyTypeDescription("RENTAL_UNIT"),
    "A rented place within a multi-unit residential building or complex.",
  );
  assert.equal(
    getPropertyTypeDescription("HOSTEL"),
    "A hospitality business that rents beds in shared dorms and private rooms.",
  );
  assert.equal(
    getPropertyTypeDescription("BOUTIQUE_HOTEL"),
    "A hospitality business with a unique style or theme defining its identity.",
  );

  // Headlines match Airbnb examples
  assert.equal(
    formatListingClassificationLabel({ listingType: "ENTIRE_PLACE", propertyType: "RENTAL_UNIT" }),
    "Entire rental unit",
  );
  assert.equal(
    formatListingClassificationLabel({ listingType: "ROOM", propertyType: "VILLA" }),
    "Room in a villa",
  );
  assert.equal(
    formatListingClassificationLabel({ listingType: "SHARED_ROOM", propertyType: "HOSTEL" }),
    "Shared room in a hostel",
  );
  assert.equal(
    formatListingClassificationLabel({ listingType: "ENTIRE_PLACE", propertyType: "GUEST_HOUSE" }),
    "Entire guest house",
  );
  assert.equal(
    formatListingClassificationLabel({ listingType: "ROOM", propertyType: "BOUTIQUE_HOTEL" }),
    "Room in a boutique hotel",
  );
  assert.equal(
    formatListingClassificationLabel({ listingType: "ROOM", propertyType: "APARTMENT" }),
    "Room in an apartment",
  );

  // Size units preserve SQM & SQFT labels accurately
  assert.deepEqual(
    PROPERTY_SIZE_UNITS.map((u) => ({ code: u.code, label: u.label })),
    [
      { code: "SQM", label: "Square metres (m²)" },
      { code: "SQFT", label: "Square feet (ft²)" },
    ],
  );

  // Backwards compatibility for legacy imports
  assert.equal(canonicalPropertyType("HOUSE"), "HOME");
  assert.equal(normalizeMostLikeSelection("HOUSE"), "HOUSE");
  assert.equal(normalizeMostLikeSelection("RENTAL_UNIT"), "APARTMENT");
  assert.equal(getPropertyCategoryLabel("APARTMENT"), "Flat");
  assert.equal(propertyTypeLabel("HOUSE"), "House");
  assert.equal(listingTypeLabel("ENTIRE_PLACE"), "Entire place");
  assert.equal(getPropertyTypeLabel("FARM"), "Farm stay");
});

test("5. Backend Zod validation enforces hierarchy, decimals, future year guard & floor caps", () => {
  // Valid classification with decimal size and ground floor 0
  const validCreate = createListingSchema.safeParse({
    title: "Seaside Serviced Flat",
    placeCategory: "FLAT",
    propertyType: "Serviced apartment",
    listingType: "ENTIRE_PLACE",
    propertySize: 124.75,
    propertySizeUnit: "SQM",
    totalFloors: 8,
    listingFloor: 0,
    yearBuilt: 2022,
  });
  assert.equal(validCreate.success, true);
  if (validCreate.success) {
    assert.equal(validCreate.data.placeCategory, "APARTMENT");
    assert.equal(validCreate.data.propertyType, "SERVICED_APARTMENT");
    assert.equal(validCreate.data.propertySize, 124.75);
    assert.equal(validCreate.data.listingFloor, 0);
  }

  // Reject invalid combination (Flat -> Villa)
  const badCombo = updateListingSchema.safeParse({
    placeCategory: "APARTMENT",
    propertyType: "VILLA",
    listingType: "ENTIRE_PLACE",
  });
  assert.equal(badCombo.success, false);

  // Reject ENTIRE_PLACE on Hostel
  const badListingType = updateListingSchema.safeParse({
    placeCategory: "BOUTIQUE_HOTEL",
    propertyType: "HOSTEL",
    listingType: "ENTIRE_PLACE",
  });
  assert.equal(badListingType.success, false);

  // Reject listingFloor > totalFloors
  const badFloor = updateListingSchema.safeParse({
    totalFloors: 4,
    listingFloor: 7,
  });
  assert.equal(badFloor.success, false);

  // Reject future yearBuilt
  const futureYear = updateListingSchema.safeParse({
    yearBuilt: new Date().getUTCFullYear() + 3,
  });
  assert.equal(futureYear.success, false);

  // Reject negative/zero propertySize
  const badSize = updateListingSchema.safeParse({
    propertySize: 0,
  });
  assert.equal(badSize.success, false);
});

test("6. Search filter expansion covers legacy + new values & preserves multi-category uniqueness", () => {
  const houseSearch = expandPropertyTypeFilterTerms("HOUSE");
  assert.ok(houseSearch.categoryCodes.includes("HOUSE"));
  assert.ok(houseSearch.propertyTypeValues.includes("VILLA"));
  assert.ok(houseSearch.propertyTypeValues.includes("FARM_STAY"));
  assert.ok(houseSearch.propertyTypeValues.includes("HOME"));

  const flatSearch = expandPropertyTypeFilterTerms("Flat");
  assert.ok(flatSearch.categoryCodes.includes("APARTMENT"));
  assert.ok(flatSearch.propertyTypeValues.includes("RENTAL_UNIT"));
  assert.ok(flatSearch.propertyTypeValues.includes("SERVICED_APARTMENT"));

  assert.equal(inferCategoryForPropertyType("GUEST_SUITE"), "SECONDARY_UNIT");
  assert.equal(inferCategoryForPropertyType("FARM_STAY", "BED_AND_BREAKFAST"), "BED_AND_BREAKFAST");
});

test("7. Idempotent DB classification migration, ambiguous legacy protection & safe rollback", async () => {
  const store: MigrationCandidateListing[] = [
    { id: "lst_legacy_house", placeCategory: null, propertyType: "HOUSE", listingType: "Entire home" },
    { id: "lst_legacy_rental", placeCategory: null, propertyType: "Rental unit", listingType: "Private room" },
    { id: "lst_missing", placeCategory: "HOUSE", propertyType: null, listingType: "ENTIRE_PLACE" },
    { id: "lst_ambiguous", placeCategory: null, propertyType: "Desert Nomadic Palace", listingType: "ROOM" },
  ];

  const delegate = {
    findMany: async () => store.map((row) => ({ ...row })),
    update: async ({ where, data }: { where: { id: string }; data: Partial<MigrationCandidateListing> }) => {
      const idx = store.findIndex((r) => r.id === where.id);
      assert.ok(idx >= 0);
      store[idx] = { ...store[idx], ...data };
      return store[idx];
    },
  };

  const firstRun = await runIdempotentClassificationBackfill(delegate);
  assert.equal(firstRun.scannedCount, 4);
  assert.equal(firstRun.updatedCount, 3);
  assert.equal(firstRun.flaggedForReviewCount, 1);

  assert.equal(store[0].placeCategory, "HOUSE");
  assert.equal(store[0].propertyType, "HOME");
  assert.equal(store[0].legacyPropertyType, "HOUSE");
  assert.equal(store[0].listingType, "ENTIRE_PLACE");
  assert.equal(Boolean(store[0].classificationReviewRequired), false);

  assert.equal(store[1].placeCategory, "APARTMENT");
  assert.equal(store[1].propertyType, "RENTAL_UNIT");
  assert.equal(store[1].listingType, "ROOM");

  // Missing propertyType is not forcefully invented
  assert.equal(store[2].propertyType, null);
  assert.equal(computeListingClassificationBackfill(store[2]), null);

  // Ambiguous legacy value is preserved verbatim and marked for review
  assert.equal(store[3].propertyType, "Desert Nomadic Palace");
  assert.equal(store[3].legacyPropertyType, "Desert Nomadic Palace");
  assert.equal(store[3].classificationReviewRequired, true);

  // Re-running migration produces zero duplicate work or mutations
  const secondRun = await runIdempotentClassificationBackfill(delegate);
  assert.equal(secondRun.updatedCount, 0);
  assert.equal(secondRun.unchangedCount, 4);

  // Rollback restores original legacy propertyType
  const rollback = await rollbackClassificationBackfill(delegate);
  assert.equal(rollback.restoredCount, 2);
  assert.equal(store[0].propertyType, "HOUSE");
  assert.equal(store[1].propertyType, "Rental unit");
});

test("8. DTO serializers preserve classification & decimal size across Host, Admin, and Client", () => {
  const dbRow = {
    id: "lst_dto_01",
    hostId: "usr_host_1",
    title: "Mountain Timber Lodge",
    description: "Peaceful timber lodge surrounded by pine woods.",
    price: 45000,
    weekdayBasePrice: 45000,
    weekendPrice: 52000,
    weekendPremium: null,
    customPrices: null,
    extraGuestFee: 0,
    smartPricing: false,
    smartPricingMinPrice: null,
    smartPricingMaxPrice: null,
    published: true,
    status: "ACTIVE",
    hostingType: "HOME",
    placeCategory: "BED_AND_BREAKFAST",
    propertyType: "NATURE_LODGE",
    listingType: "ROOM",
    totalPropertyRoomsRange: "RANGE_11_20",
    classificationReviewRequired: false,
    legacyPropertyType: null,
    address: "Secret Road 12",
    shortAddress: "AlUla",
    locationSearch: "AlUla",
    apartment: "Room 4",
    city: "AlUla",
    district: "Old Town",
    postalCode: "43511",
    country: "Saudi Arabia",
    latitude: 26.6174,
    longitude: 37.9235,
    propertyTimeZone: "Asia/Riyadh",
    showExactLocation: false,
    guests: 2,
    bedrooms: 1,
    beds: 1,
    bathrooms: 1,
    propertySize: 38.5,
    propertySizeUnit: "SQM",
    listingFloor: null,
    totalFloors: 2,
    yearBuilt: 2019,
    yearRenovated: null,
    privateEntrance: false,
    elevatorAvailable: null,
    stairsRequired: null,
    rooms: null,
    fullBathrooms: null,
    halfBathrooms: null,
    privateBathrooms: null,
    sharedBathrooms: null,
    parkingAvailable: null,
    parkingType: null,
    parkingSpaces: null,
    parkingReservation: null,
    guestAccess: [],
    languages: ["en", "ar"],
    photos: ["https://cdn.example.com/1.jpg"],
    photoRoomAssignments: [],
    highlights: [],
    amenities: ["wifi"],
    safetyDisclosures: [],
    safetyEquipment: [],
    safetyHazards: [],
    accessibilityFeatures: [],
    accessibilityDetails: [],
    views: [],
    locationFeatures: [],
    houseRules: [],
    petsAllowed: false,
    maxPets: null,
    petFee: null,
    petRestrictions: null,
    dogsAllowed: null,
    catsAllowed: null,
    smokingAllowed: false,
    smokingLocation: null,
    eventsAllowed: false,
    childrenAllowed: true,
    infantsAllowed: true,
    photographyAllowed: true,
    quietHours: false,
    quietHoursStart: null,
    quietHoursEnd: null,
    additionalRules: null,
    directions: null,
    parkingInstructions: null,
    checkInInstructions: null,
    checkOutInstructions: null,
    houseManual: null,
    wifiNetwork: null,
    wifiPassword: null,
    doorCode: null,
    lockboxCode: null,
    descriptionSections: null,
    neighborhoodDescription: null,
    gettingAround: null,
    cancellationPolicy: "FLEXIBLE",
    longTermCancellationPolicy: "FIRM",
    bookingMessage: null,
    requireProfilePhoto: false,
    requireGoodTrackRecord: false,
    bookingApprovalMode: "MANUAL",
    minNights: 1,
    maxNights: 30,
    advanceNotice: "Same day",
    sameDayCutoff: "12:00 AM",
    allowSameDayRequests: true,
    instantBook: false,
    isPaused: false,
    isFeatured: false,
    isGuestFavorite: false,
    guestFavoriteSince: null,
    guestFavoriteLastEvaluatedAt: null,
    licenseEligibilityStatus: "NOT_REQUIRED",
    approvalMethod: null,
    licenseUnlistedAt: null,
    licenseUnlistingReason: null,
    licenseAccommodationType: null,
    encryptedLicenseNationalId: null,
    licenseNationalIdLast4: null,
    licenseRegistrationUpdatedAt: null,
    blockedDates: [],
    cleaningFee: 0,
    securityDeposit: 0,
    discounts: null,
    currentStep: 22,
    customSlug: null,
    deletedAt: null,
    removalReason: null,
    submittedAt: null,
    resubmittedAt: null,
    reviewStartedAt: null,
    reviewerId: null,
    rejectionReason: null,
    requestedChanges: null,
    approvedAt: null,
    approvedById: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hostDto = toListingDTO(dbRow as any);
  assert.equal(hostDto.placeCategory, "BED_AND_BREAKFAST");
  assert.equal(hostDto.propertyType, "NATURE_LODGE");
  assert.equal(hostDto.totalPropertyRoomsRange, "RANGE_11_20");
  assert.equal(hostDto.propertySize, 38.5);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const publicDto = toPublicListingDTO(dbRow as any);
  assert.equal(publicDto.placeCategory, "BED_AND_BREAKFAST");
  assert.equal(publicDto.propertyType, "NATURE_LODGE");
  assert.equal(publicDto.totalPropertyRoomsRange, "RANGE_11_20");
  assert.equal(publicDto.propertySize, 38.5);
  assert.equal(publicDto.apartment, null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cardDto = toPublicListingCardDTO(dbRow as any);
  assert.equal(cardDto.placeCategory, "BED_AND_BREAKFAST");
  assert.equal(cardDto.propertyType, "NATURE_LODGE");
  assert.equal(cardDto.listingType, "ROOM");
});

test("9. UI contracts: centralized field reuse across Host/Admin, no hardcoded client arrays, GEMINI typography rules", () => {
  const root = process.cwd();
  const sharedFields = fs.readFileSync(
    path.join(root, "components/listings/classification/property-classification-fields.tsx"),
    "utf8",
  );
  assert.equal(/\b(font-bold|font-semibold|<b\b|<strong\b)/.test(sharedFields), false, "GEMINI.md violation in shared fields");

  const overview = fs.readFileSync(
    path.join(root, "components/listings/detail/property-overview-section.tsx"),
    "utf8",
  );
  assert.ok(overview.includes("formatListingClassificationLabel"));

  const adminClient = fs.readFileSync(
    path.join(root, "app/(protected)/admin/listings/admin-listings-client.tsx"),
    "utf8",
  );
  assert.ok(adminClient.includes("PropertyClassificationFields"));

  const hostWorkspace = fs.readFileSync(
    path.join(root, "components/host/host-listings-workspace.tsx"),
    "utf8",
  );
  assert.ok(hostWorkspace.includes("PropertyClassificationFields"));

  const propertyDetailsView = fs.readFileSync(
    path.join(root, "app/(protected)/host/listings/[id]/components/PropertyDetailsViews.tsx"),
    "utf8",
  );
  assert.ok(propertyDetailsView.includes("PropertyClassificationFields"));
  assert.ok(!propertyDetailsView.includes("host_not_part_of_part"));

  const resultsClient = fs.readFileSync(
    path.join(root, "app/listings/listings-results-client.tsx"),
    "utf8",
  );
  assert.ok(!resultsClient.includes('const PROPERTY_TYPES = ['));
});

test("10. Service & API integration: create/update/admin/search sync with isolated Prisma mock", async () => {
  type MockRow = Record<string, unknown> & { id: string };
  const listings: MockRow[] = [
    {
      id: "lst_legacy_1",
      hostId: "usr_host_1",
      title: "Legacy House Listing",
      description: "Spacious legacy family house ready for stays.",
      price: 35000,
      weekdayBasePrice: 35000,
      weekendPrice: 40000,
      weekendPremium: null,
      customPrices: null,
      extraGuestFee: 0,
      smartPricing: false,
      smartPricingMinPrice: null,
      smartPricingMaxPrice: null,
      published: true,
      status: "ACTIVE",
      hostingType: "HOME",
      placeCategory: "HOUSE",
      propertyType: "HOUSE",
      listingType: "ENTIRE_PLACE",
      totalPropertyRoomsRange: null,
      classificationReviewRequired: false,
      legacyPropertyType: null,
      address: "100 Main St",
      shortAddress: "Riyadh",
      locationSearch: "Riyadh",
      apartment: null,
      city: "Riyadh",
      district: "Olaya",
      postalCode: "12211",
      country: "Saudi Arabia",
      latitude: 24.7136,
      longitude: 46.6753,
      propertyTimeZone: "Asia/Riyadh",
      showExactLocation: true,
      guests: 6,
      bedrooms: 3,
      beds: 4,
      bathrooms: 2,
      propertySize: 210,
      propertySizeUnit: "SQM",
      listingFloor: null,
      totalFloors: 2,
      yearBuilt: 2015,
      yearRenovated: null,
      privateEntrance: true,
      elevatorAvailable: null,
      stairsRequired: null,
      rooms: null,
      fullBathrooms: null,
      halfBathrooms: null,
      privateBathrooms: null,
      sharedBathrooms: null,
      parkingAvailable: null,
      parkingType: null,
      parkingSpaces: null,
      parkingReservation: null,
      guestAccess: [],
      languages: ["en", "ar"],
      photos: ["https://cdn.example.com/1.jpg", "https://cdn.example.com/2.jpg", "https://cdn.example.com/3.jpg", "https://cdn.example.com/4.jpg", "https://cdn.example.com/5.jpg"],
      photoRoomAssignments: [],
      highlights: [],
      amenities: ["wifi"],
      safetyDisclosures: [],
      safetyEquipment: [],
      safetyHazards: [],
      accessibilityFeatures: [],
      accessibilityDetails: [],
      views: [],
      locationFeatures: [],
      houseRules: [],
      petsAllowed: true,
      maxPets: 2,
      petFee: null,
      petRestrictions: null,
      dogsAllowed: null,
      catsAllowed: null,
      smokingAllowed: false,
      smokingLocation: null,
      eventsAllowed: false,
      childrenAllowed: true,
      infantsAllowed: true,
      photographyAllowed: false,
      quietHours: false,
      quietHoursStart: null,
      quietHoursEnd: null,
      additionalRules: null,
      directions: null,
      parkingInstructions: null,
      checkInInstructions: null,
      checkOutInstructions: null,
      houseManual: null,
      wifiNetwork: null,
      wifiPassword: null,
      doorCode: null,
      lockboxCode: null,
      descriptionSections: null,
      neighborhoodDescription: null,
      gettingAround: null,
      cancellationPolicy: "FLEXIBLE",
      longTermCancellationPolicy: "FIRM",
      bookingMessage: null,
      requireProfilePhoto: false,
      requireGoodTrackRecord: false,
      bookingApprovalMode: "INSTANT",
      minNights: 1,
      maxNights: 365,
      advanceNotice: "Same day",
      sameDayCutoff: "12:00 AM",
      allowSameDayRequests: true,
      instantBook: true,
      isPaused: false,
      isFeatured: false,
      isGuestFavorite: false,
      guestFavoriteSince: null,
      guestFavoriteLastEvaluatedAt: null,
      licenseEligibilityStatus: "NOT_REQUIRED",
      approvalMethod: null,
      licenseUnlistedAt: null,
      licenseUnlistingReason: null,
      licenseAccommodationType: null,
      encryptedLicenseNationalId: null,
      licenseNationalIdLast4: null,
      licenseRegistrationUpdatedAt: null,
      blockedDates: [],
      cleaningFee: 0,
      securityDeposit: 0,
      discounts: null,
      currentStep: 22,
      customSlug: null,
      deletedAt: null,
      removalReason: null,
      submittedAt: null,
      resubmittedAt: null,
      reviewStartedAt: null,
      reviewerId: null,
      rejectionReason: null,
      requestedChanges: null,
      approvedAt: new Date("2026-01-01T00:00:00.000Z"),
      approvedById: "usr_admin_1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      host: { isSuperhost: true },
    },
  ];
  const bookings = [
    { id: "bk_preserve_1", listingId: "lst_legacy_1", status: "CONFIRMED", startDate: new Date("2026-12-10"), endDate: new Date("2026-12-12") },
  ];

  let idSeq = 1;
  function matchWhere(row: MockRow, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    for (const [key, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (key === "AND" && Array.isArray(cond)) {
        if (!cond.every((sub) => matchWhere(row, sub as Record<string, unknown>))) return false;
        continue;
      }
      if (key === "OR" && Array.isArray(cond)) {
        if (!cond.some((sub) => matchWhere(row, sub as Record<string, unknown>))) return false;
        continue;
      }
      if (key === "NOT" && cond && typeof cond === "object") {
        if (matchWhere(row, cond as Record<string, unknown>)) return false;
        continue;
      }
      const val = row[key];
      if (cond === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof cond !== "object") {
        if (val !== cond) return false;
        continue;
      }
      const c = cond as Record<string, unknown>;
      if ("isEmpty" in c && c.isEmpty === false) {
        if (!Array.isArray(val) || val.length === 0) return false;
      }
      if ("equals" in c && typeof c.equals === "string") {
        if (typeof val !== "string") return false;
        const eq = c.mode === "insensitive"
          ? val.toLowerCase() === c.equals.toLowerCase()
          : val === c.equals;
        if (!eq) return false;
      }
      if ("in" in c && Array.isArray(c.in)) {
        if (typeof val !== "string") return false;
        const matched = c.mode === "insensitive"
          ? c.in.some((item) => String(item).toLowerCase() === val.toLowerCase())
          : c.in.includes(val);
        if (!matched) return false;
      }
    }
    return true;
  }

  const prevPrisma = (globalThis as { prisma?: unknown }).prisma;
  (globalThis as { prisma?: unknown }).prisma = {
    user: {
      findUnique: async () => ({ id: "usr_host_1", role: "HOST", status: "ACTIVE" }),
      update: async () => ({ id: "usr_host_1", role: "HOST", status: "ACTIVE" }),
    },
    hostPermissionOverride: { findMany: async () => [] },
    listingCoHost: { findFirst: async () => null },
    auditLog: { create: async () => ({}) },
    review: { groupBy: async () => [] },
    hostPermissionAudit: { create: async () => ({}) },
    booking: {
      findMany: async ({ where }: { where?: { listingId?: string } }) =>
        bookings.filter((b) => !where?.listingId || b.listingId === where.listingId),
    },
    listing: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        listings.find((l) => l.id === where.id) ?? null,
      findMany: async ({ where, skip = 0, take = 50 }: { where?: Record<string, unknown>; skip?: number; take?: number }) =>
        listings.filter((l) => matchWhere(l, where)).slice(skip, skip + take),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        listings.filter((l) => matchWhere(l, where)).length,
      aggregate: async ({ where }: { where?: Record<string, unknown> }) => {
        const matched = listings.filter((l) => matchWhere(l, where));
        const prices = matched.map((l) => Number(l.price ?? 0));
        return {
          _min: { price: prices.length > 0 ? Math.min(...prices) : null },
          _max: { price: prices.length > 0 ? Math.max(...prices) : null },
        };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const created: MockRow = {
          ...listings[0],
          ...data,
          id: `lst_created_${++idSeq}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        listings.push(created);
        return created;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = listings.findIndex((l) => l.id === where.id);
        if (idx < 0) throw new Error("Not found");
        listings[idx] = { ...listings[idx], ...data, updatedAt: new Date() };
        return listings[idx];
      },
    },
  };

  try {
    process.env.DATABASE_URL ??= "postgresql://homyz_local_test:test@127.0.0.1:5432/homyz_local_test";
    const [{ listingService }, { GET: getCatalog }] = await Promise.all([
      import("../services/listing.service"),
      import("../app/api/v1/property-classifications/route"),
    ]);

    // 1. Public classification endpoint returns all 6 categories + rules
    const catalogRes = await getCatalog({} as never);
    const catalogJson = (await catalogRes.json()) as {
      success: boolean;
      data: { categories: Array<{ code: string }>; propertyTypes: Array<{ code: string }> };
    };
    assert.equal(catalogJson.success, true);
    assert.equal(catalogJson.data.categories.length, 6);
    assert.ok(catalogJson.data.propertyTypes.some((p) => p.code === "RENTAL_UNIT"));

    // 2. Reject invalid combination via backend even bypassing frontend
    const hostActor = { id: "usr_host_1", email: "host@example.com", role: "HOST" as const, status: "ACTIVE" as const };
    await assert.rejects(
      () =>
        listingService.create(hostActor, {
          title: "Invalid Hostel Stay",
          placeCategory: "BOUTIQUE_HOTEL",
          propertyType: "HOSTEL",
          listingType: "ENTIRE_PLACE",
          totalPropertyRoomsRange: "RANGE_11_20",
        } as never),
      /not available for Hostel/,
    );

    // 3. Create valid Boutique hotel -> Hostel -> Room with room count range
    const createdHostel = await listingService.create(hostActor, {
      title: "Nomad City Hostel",
      description: "Central social hostel with bright dorms and private rooms.",
      placeCategory: "BOUTIQUE_HOTEL",
      propertyType: "HOSTEL",
      listingType: "ROOM",
      totalPropertyRoomsRange: "41-50",
      city: "Riyadh",
      country: "Saudi Arabia",
      price: 18000,
    } as never);
    assert.equal(createdHostel.placeCategory, "BOUTIQUE_HOTEL");
    assert.equal(createdHostel.propertyType, "HOSTEL");
    assert.equal(createdHostel.listingType, "ROOM");
    assert.equal(createdHostel.totalPropertyRoomsRange, "RANGE_41_50");

    // 4. Reject HOST update bypassing frontend with missing totalPropertyRoomsRange or floor > totalFloors
    await assert.rejects(
      () =>
        listingService.update(hostActor, createdHostel.id, {
          totalFloors: 3,
          listingFloor: 6,
        }),
      /exceed total building floors/,
    );

    // 5. Switching Hostel -> House / Villa clears totalPropertyRoomsRange cleanly
    const switchedToVilla = await listingService.update(hostActor, createdHostel.id, {
      placeCategory: "HOUSE",
      propertyType: "VILLA",
      listingType: "ENTIRE_PLACE",
      propertySize: 320.5,
      propertySizeUnit: "SQM",
    });
    assert.equal(switchedToVilla.placeCategory, "HOUSE");
    assert.equal(switchedToVilla.propertyType, "VILLA");
    assert.equal(switchedToVilla.totalPropertyRoomsRange, null);
    assert.equal(switchedToVilla.propertySize, 320.5);

    // 6. Admin update validates and syncs cleanly without mutating unrelated bookings
    const adminUpdated = await listingService.updateForAdmin(createdHostel.id, {
      placeCategory: "APARTMENT",
      propertyType: "RENTAL_UNIT",
      listingType: "ENTIRE_PLACE",
      totalFloors: 10,
      listingFloor: 0,
      published: true,
      status: "ACTIVE",
    });
    assert.equal(adminUpdated.placeCategory, "APARTMENT");
    assert.equal(adminUpdated.propertyType, "RENTAL_UNIT");
    assert.equal(adminUpdated.listingFloor, 0);
    assert.equal(bookings.length, 1);
    assert.equal(bookings[0].listingId, "lst_legacy_1");

    // 7. Search returns both legacy HOUSE ("lst_legacy_1") and newly classified FLAT/RENTAL_UNIT without duplicates
    const flatSearchResults = await listingService.searchPublicListings({
      propertyType: "FLAT",
      page: 1,
      limit: 20,
    });
    assert.equal(flatSearchResults.items.length, 1);
    assert.equal(flatSearchResults.items[0].id, createdHostel.id);

    const legacyHouseResults = await listingService.searchPublicListings({
      propertyTypes: ["HOUSE", "VILLA"],
      page: 1,
      limit: 20,
    });
    assert.equal(legacyHouseResults.items.length, 1);
    assert.equal(legacyHouseResults.items[0].id, "lst_legacy_1");
  } finally {
    (globalThis as { prisma?: unknown }).prisma = prevPrisma;
  }
});
