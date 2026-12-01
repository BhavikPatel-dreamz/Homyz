import { z } from "zod";
import { normalizeSlug, isReservedSlug } from "@/lib/utils/slug";
import { PHOTO_ROOM_TYPES } from "@/lib/listing/photo-room-assignments";
import {
  LISTING_TYPE_CODES,
  PROPERTY_CATEGORY_CODES,
  PROPERTY_SIZE_UNIT_CODES,
  TOTAL_PROPERTY_ROOM_RANGE_CODES,
  canonicalizePropertyTypeCode,
  isClassificationCombinationValid,
  normalizeClassificationToken,
  normalizeTotalPropertyRoomsRange,
  resolveKnownListingTypeCode,
  resolveKnownPropertyTypeCode,
  resolvePropertyCategoryCode,
} from "@/lib/constants/property-classification";

export const HOSTING_TYPES = ["HOME", "EXPERIENCE", "SERVICE"] as const;
export const LISTING_TYPES = LISTING_TYPE_CODES;
export const MAX_ONBOARDING_STEP = 22;
export const LOCATION_FEATURE_IDS = [
  "near_public_transport",
  "near_landmarks",
  "resort_access",
  "beach_access",
  "lake_access",
  "quiet_neighborhood",
] as const;

const normalizedPlaceCategory = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") return value;
    return resolvePropertyCategoryCode(value) ?? value.trim().toUpperCase();
  },
  z.enum(PROPERTY_CATEGORY_CODES).nullable().optional(),
);

const normalizedPropertyType = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") return value;
    return resolveKnownPropertyTypeCode(value) ?? canonicalizePropertyTypeCode(value, "");
  },
  z.string().min(1).max(80).nullable().optional(),
);

const normalizedListingType = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") return value;
    return resolveKnownListingTypeCode(value) ?? normalizeClassificationToken(value);
  },
  z.enum(LISTING_TYPES).nullable().optional(),
);

const normalizedRoomRange = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") return value;
    return normalizeTotalPropertyRoomsRange(value) ?? value.trim().toUpperCase();
  },
  z.enum(TOTAL_PROPERTY_ROOM_RANGE_CODES).nullable().optional(),
);

const normalizedPropertySizeUnit = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") return value;
    const token = normalizeClassificationToken(value);
    if (token === "SQFT" || token === "FT2" || token === "SQUARE_FEET") return "SQFT";
    if (token === "SQM" || token === "M2" || token === "SQUARE_METRES" || token === "SQUARE_METERS") return "SQM";
    return value.trim().toUpperCase();
  },
  z.enum(PROPERTY_SIZE_UNIT_CODES).optional().nullable(),
);

export const DISCOUNT_TYPES = [
  "new_listing",
  "last_minute",
  "weekly",
  "monthly",
] as const;

export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const DISCOUNT_KEYS = {
  NEW_LISTING: "new_listing",
  LAST_MINUTE: "last_minute",
  WEEKLY: "weekly",
  MONTHLY: "monthly",
} as const;

export type DiscountKey = (typeof DISCOUNT_KEYS)[keyof typeof DISCOUNT_KEYS];

export const DEFAULT_DISCOUNT_PERCENTAGES: Record<DiscountType, number> = {
  new_listing: 20,
  last_minute: 15,
  weekly: 10,
  monthly: 25,
};

export interface DiscountConfig {
  enabled: boolean;
  percentage: number | null;
}

export interface ListingDiscountsConfig {
  new_listing?: DiscountConfig;
  last_minute?: DiscountConfig;
  weekly?: DiscountConfig;
  monthly?: DiscountConfig;
  [key: string]: unknown;
}

export const percentageDiscountSchema = z.object({
  enabled: z.boolean(),
  percentage: z.number().finite().min(0).max(100).nullable().optional(),
}).passthrough().superRefine((data, ctx) => {
  if (data.enabled) {
    if (typeof data.percentage !== "number" || !Number.isFinite(data.percentage) || data.percentage <= 0 || data.percentage > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enabled discount must have a valid percentage between 1 and 100.",
        path: ["percentage"],
      });
    }
  }
});

const orgStaysDiscountSchema = z.object({
  enabled: z.boolean(),
  discountType: z.enum(["FREE", "DISCOUNT"]),
  discountPercentage: z.number().finite().min(5).max(100),
}).strict();

export const discountsSchema = z.preprocess(
  (value) => {
    if (!Array.isArray(value)) return value;
    return Object.fromEntries(value.map((discount) => [String(discount), true]));
  },
  z.object({
    customMinNights: z.record(
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      z.number().int().min(1).max(365),
    ).optional(),
    customCancellationPolicies: z.record(
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      z.enum(["FLEXIBLE", "MODERATE", "FIRM"]),
    ).optional(),
    weekly: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    monthly: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    last_minute: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    lastMinute: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    new_listing: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    newListing: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    early_bird: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    earlyBird: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    custom_promotion: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    non_refundable: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    nonRefundable: z.union([z.boolean(), percentageDiscountSchema]).optional(),
    orgStays: orgStaysDiscountSchema.optional(),
  }).passthrough().optional().nullable(),

);

const listingPhotoUrl = z.string().trim().refine(
  (value) => {
    // Local development storage deliberately returns root-relative URLs. Restrict
    // those to the listing-media directory; production object storage uses HTTPS.
    if (/^\/uploads\/listing-photos\/(?:\d{4}\/(?:0[1-9]|1[0-2])\/)?[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp|avif)$/i.test(value)) {
      return true;
    }
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  },
  { message: "Photo must be an uploaded listing-media URL." },
);

const photoRoomAssignmentSchema = z.object({
  url: listingPhotoUrl,
  roomType: z.enum(PHOTO_ROOM_TYPES).nullable().optional(),
  roomCategory: z.string().trim().min(1).max(120).nullable().optional(),
  categoryId: z.enum(PHOTO_ROOM_TYPES).nullable().optional(),
  roomInstanceId: z.string().trim().min(1).max(120).nullable().optional(),
  roomLabel: z.string().trim().min(1).max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  caption: z.string().trim().max(500).nullable().optional(),
}).passthrough();

const customSlugSchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const normalized = normalizeSlug(value);
      return normalized === "" ? null : normalized;
    }
    return value;
  },
  z
    .string()
    .min(3, "Custom link must be at least 3 characters")
    .max(100, "Custom link must be at most 100 characters")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Custom link may only contain lowercase letters, numbers, and hyphens without consecutive hyphens")
    .refine((s) => !isReservedSlug(s), { message: "This name is reserved and cannot be used" })
    .nullable()
    .optional(),
);

export const DESCRIPTION_SECTIONS_SCHEMA = z.object({
  property: z.string().trim().max(1500).optional().nullable(),
  guestAccess: z.string().trim().max(1500).optional().nullable(),
  guestInteraction: z.string().trim().max(1500).optional().nullable(),
  otherDetails: z.string().trim().max(1500).optional().nullable(),
}).strict();

export const BED_TYPES = [
  "KING",
  "QUEEN",
  "DOUBLE",
  "SINGLE",
  "TWIN",
  "BUNK_BED",
  "SOFA_BED",
  "FLOOR_MATTRESS",
  "CRIB",
] as const;

export const ROOM_TYPES = [
  "BEDROOM",
  "LIVING_ROOM",
  "OTHER",
] as const;

export const bedItemSchema = z.object({
  type: z.enum(BED_TYPES),
  count: z.number().int().min(1).max(20),
});

export const roomSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(100),
  type: z.string().trim().min(1).max(100).default("BEDROOM"),
  beds: z.array(bedItemSchema).default([]),
  amenities: z.array(z.string().trim()).default([]),
  hasPrivateBathroom: z.boolean().optional(),
  privacy: z.record(z.string(), z.any()).optional(),
  accessibilityFeatures: z.array(z.string().trim()).default([]),
  accessibilityDetails: z.array(z.any()).default([]),
}).passthrough();

export const roomsSchema = z.array(roomSchema).max(50);
export type RoomInput = z.infer<typeof roomSchema>;
export type BedItemInput = z.infer<typeof bedItemSchema>;

const accessibilityDetailSchema = z.object({
  featureId: z.string().trim().min(1).max(80),
  photos: z.array(listingPhotoUrl).min(1).max(10),
}).strict();

const listingFields = {
  title: z.string().trim().max(50).optional().default("Draft Listing"),
  description: z.string().trim().max(5000).optional().default(""),
  descriptionSections: DESCRIPTION_SECTIONS_SCHEMA.optional().nullable(),
  price: z.number().int().min(0).optional().default(10000), // minor units
  smartPricing: z.boolean().optional().default(false),
  smartPricingMinPrice: z.number().int().min(0).max(10000000).optional().nullable(),
  smartPricingMaxPrice: z.number().int().min(0).max(10000000).optional().nullable(),
  published: z.boolean().optional().default(false),
  hostingType: z.enum(HOSTING_TYPES).optional().default("HOME"),
  placeCategory: normalizedPlaceCategory,
  propertyType: normalizedPropertyType,
  listingType: normalizedListingType,
  totalPropertyRoomsRange: normalizedRoomRange,
  locationSearch: z.string().trim().max(500).optional().nullable(),
  shortAddress: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  neighborhoodDescription: z.string().trim().max(2000).optional().nullable(),
  gettingAround: z.string().trim().max(2000).optional().nullable(),
  apartment: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  district: z.string().trim().max(120).optional().nullable(),
  postalCode: z.string().trim().max(32).optional().nullable(),
  country: z.string().trim().max(120).optional().nullable(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
  showExactLocation: z.boolean().optional().default(false),
  guests: z.number().int().min(1).max(50).optional().default(1),
  bedrooms: z.number().int().min(0).max(30).optional().default(1),
  beds: z.number().int().min(1).max(50).optional().default(1),
  bathrooms: z.number().int().min(0).max(30).optional().default(1),

  // Professional Property Details
  propertySize: z.number().finite().positive("Property size must be greater than zero").max(100000).optional().nullable(),
  propertySizeUnit: normalizedPropertySizeUnit,
  listingFloor: z.number().int().min(-5).max(200).optional().nullable(),
  totalFloors: z.number().int().min(1).max(200).optional().nullable(),
  yearBuilt: z
    .number()
    .int()
    .min(1600, "Enter a valid construction year")
    .refine((year) => year <= new Date().getUTCFullYear(), {
      message: "Year built cannot be in the future",
    })
    .optional()
    .nullable(),
  yearRenovated: z.number().int().min(1600).max(2100).optional().nullable(),
  privateEntrance: z.boolean().optional().nullable(),
  elevatorAvailable: z.boolean().optional().nullable(),
  stairsRequired: z.boolean().optional().nullable(),

  // Rooms & Sleeping Arrangements
  rooms: roomsSchema.optional().nullable(),

  // Bathroom Breakdown
  fullBathrooms: z.number().int().min(0).max(50).optional().nullable(),
  halfBathrooms: z.number().int().min(0).max(50).optional().nullable(),
  privateBathrooms: z.number().int().min(0).max(50).optional().nullable(),
  sharedBathrooms: z.number().int().min(0).max(50).optional().nullable(),

  // Parking Details
  parkingAvailable: z.boolean().optional().nullable(),
  parkingType: z.string().trim().max(50).optional().nullable(),
  parkingSpaces: z.number().int().min(0).max(100).optional().nullable(),
  parkingReservation: z.boolean().optional().nullable(),

  // Guest Access
  guestAccess: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  languages: z.array(z.string().trim().regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/)).max(20).optional().default([]),

  // Photos & Highlights & Features
  photos: z.array(listingPhotoUrl).max(100).optional().default([]),
  photoRoomAssignments: z.array(photoRoomAssignmentSchema).max(100).optional().nullable(),
  highlights: z.array(z.string().trim().min(1).max(80)).max(3).optional().default([]),
  amenities: z.array(z.string().trim().min(1).max(80)).max(200).optional().default([]),
  safetyDisclosures: z.array(z.string().trim().min(1).max(500)).max(50).optional().default([]),
  safetyEquipment: z.array(z.string().trim().min(1).max(500)).max(50).optional().default([]),
  safetyHazards: z.array(z.string().trim().min(1).max(500)).max(50).optional().default([]),
  accessibilityFeatures: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  accessibilityDetails: z.array(accessibilityDetailSchema).max(50).optional().default([]),
  views: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  locationFeatures: z.array(z.enum(LOCATION_FEATURE_IDS)).max(LOCATION_FEATURE_IDS.length).optional().default([]),

  // Structured House Rules
  houseRules: z.array(z.string().trim().min(1).max(200)).max(50).optional().default([]),
  petsAllowed: z.boolean().optional().nullable(),
  maxPets: z.number().int().min(0).max(20).optional().nullable(),
  petFee: z.number().int().min(0).optional().nullable(),
  petRestrictions: z.string().trim().max(500).optional().nullable(),
  dogsAllowed: z.boolean().optional().nullable(),
  catsAllowed: z.boolean().optional().nullable(),
  smokingAllowed: z.boolean().optional().nullable(),
  smokingLocation: z.enum(["INSIDE", "OUTSIDE_ONLY", "DESIGNATED_AREA"]).optional().nullable(),
  eventsAllowed: z.boolean().optional().nullable(),
  childrenAllowed: z.boolean().optional().nullable(),
  infantsAllowed: z.boolean().optional().nullable(),
  photographyAllowed: z.boolean().optional().nullable(),
  quietHours: z.boolean().optional().nullable(),
  quietHoursStart: z.string().trim().max(20).optional().nullable(),
  quietHoursEnd: z.string().trim().max(20).optional().nullable(),
  additionalRules: z.string().trim().max(5000).optional().nullable(),

  // Arrival & Access
  checkInMethod: z.string().trim().max(80).optional().default("SMART_LOCK"),
  checkInStart: z.string().trim().max(20).optional().default("15:00"),
  checkInEnd: z.string().trim().max(20).optional().default("22:00"),
  checkOutTime: z.string().trim().max(20).optional().default("11:00"),
  directions: z.string().trim().max(5000).optional().nullable(),
  parkingInstructions: z.string().trim().max(5000).optional().nullable(),
  checkInInstructions: z.string().trim().max(5000).optional().nullable(),
  checkOutInstructions: z.string().trim().max(5000).optional().nullable(),
  houseManual: z.string().trim().max(10000).optional().nullable(),
  wifiNetwork: z.string().trim().max(120).optional().nullable(),
  wifiPassword: z.string().trim().max(120).optional().nullable(),
  doorCode: z.string().trim().max(120).optional().nullable(),
  lockboxCode: z.string().trim().max(120).optional().nullable(),

  cancellationPolicy: z.string().trim().max(80).optional().default("FLEXIBLE"),
  longTermCancellationPolicy: z.enum(["FIRM", "STRICT"]).optional().default("FIRM"),
  bookingMessage: z.string().trim().max(1000).optional().nullable(),
  requireProfilePhoto: z.boolean().optional().default(false),
  requireGoodTrackRecord: z.boolean().optional().default(false),
  bookingApprovalMode: z.enum(["FIRST_THREE", "INSTANT", "MANUAL"]).optional().default("INSTANT"),
  minNights: z.number().int().min(1).max(365).optional().default(1),
  maxNights: z.number().int().min(1).max(365).optional().default(365),
  advanceNotice: z.enum(["Same day", "At least 1 day", "At least 2 days", "At least 3 days", "At least 7 days"]).optional().default("Same day"),
  sameDayCutoff: z.enum(["12:00 AM", "6:00 AM", "12:00 PM", "3:00 PM", "6:00 PM", "9:00 PM"]).optional().default("12:00 AM"),
  allowSameDayRequests: z.boolean().optional().default(true),
  instantBook: z.boolean().optional().default(true),
  isPaused: z.boolean().optional().default(false),
  blockedDates: z.array(z.string().date()).max(730).optional().default([]),
  cleaningFee: z.number().int().min(0).optional().default(0),
  securityDeposit: z.number().int().min(0).optional().default(0),
  weekdayBasePrice: z.number().int().min(0).optional().nullable(),
  weekendPrice: z.number().int().min(0).optional().nullable(),
  weekendPremium: z.number().int().min(0).max(100).optional().nullable(),
  customPrices: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format, expected YYYY-MM-DD"), z.number().int().min(0)).optional().nullable(),
  extraGuestFee: z.number().int().min(0).optional().default(0),
  discounts: discountsSchema,
  currentStep: z.number().int().min(1).max(MAX_ONBOARDING_STEP).optional().default(1),
  customSlug: customSlugSchema,
};

function validateClassificationAndFloorFields(
  value: {
    placeCategory?: string | null;
    propertyType?: string | null;
    listingType?: string | null;
    listingFloor?: number | null;
    totalFloors?: number | null;
  },
  ctx: z.RefinementCtx,
) {
  if (
    typeof value.listingFloor === "number" &&
    typeof value.totalFloors === "number" &&
    value.listingFloor > value.totalFloors
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["listingFloor"],
      message: "Listing floor cannot exceed total building floors.",
    });
  }

  // Validate classification pairs whenever supplied together on request payload.
  if (value.propertyType) {
    const check = isClassificationCombinationValid({
      placeCategory: value.placeCategory ?? undefined,
      propertyType: value.propertyType,
      listingType: value.listingType ?? undefined,
    });
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [value.listingType && check.resolvedCategory && check.resolvedPropertyType ? "listingType" : "propertyType"],
        message: check.reason || "Invalid property classification combination.",
      });
    }
  }
}

export const createListingSchema = z
  .object(listingFields)
  .refine((value) => value.maxNights >= value.minNights, {
    path: ["maxNights"],
    message: "Maximum nights must be at least the minimum nights.",
  })
  .superRefine(validateClassificationAndFloorFields);
export type CreateListingInput = z.infer<typeof createListingSchema>;

type ListingFieldShape = typeof listingFields;
type WithoutDefault<T extends z.ZodType> = T extends z.ZodDefault<infer Inner> ? Inner : T;

// `partial()` alone does not prevent a nested Zod default from being applied.
// Unwrap defaults before making fields optional so PATCH requests preserve every
// field that the caller did not explicitly include.
const updateListingFields = Object.fromEntries(
  Object.entries(listingFields).map(([key, field]) => [
    key,
    field instanceof z.ZodDefault ? field.unwrap() : field,
  ]),
) as { [Key in keyof ListingFieldShape]: WithoutDefault<ListingFieldShape[Key]> };

export const updateListingSchema = z
  .object(updateListingFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "No fields to update",
  })
  .refine(
    (value) =>
      value.minNights == null ||
      value.maxNights == null ||
      value.maxNights >= value.minNights,
    {
      path: ["maxNights"],
      message: "Maximum nights must be at least the minimum nights.",
    },
  )
  .superRefine(validateClassificationAndFloorFields);
export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const bulkAvailabilitySchema = z.object({
  action: z.enum(["BLOCK", "UNBLOCK", "RESTORE"]),
  dates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format, expected YYYY-MM-DD"))
    .min(1, "At least one date is required")
    .max(1095, "Maximum 3 years of dates"),
});
export type BulkAvailabilityInput = z.infer<typeof bulkAvailabilitySchema>;
