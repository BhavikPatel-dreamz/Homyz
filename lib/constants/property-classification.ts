export type TranslationFn = (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  key: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  paramsOrFallback?: any,
  fallback?: string,
) => string;

export const PROPERTY_CATEGORY_CODES = [
  "APARTMENT",
  "HOUSE",
  "SECONDARY_UNIT",
  "UNIQUE_SPACE",
  "BED_AND_BREAKFAST",
  "BOUTIQUE_HOTEL",
] as const;

export type PropertyCategoryCode = (typeof PROPERTY_CATEGORY_CODES)[number];

export const LISTING_TYPE_CODES = [
  "ENTIRE_PLACE",
  "ROOM",
  "SHARED_ROOM",
] as const;

export type ListingTypeCode = (typeof LISTING_TYPE_CODES)[number];

export const TOTAL_PROPERTY_ROOM_RANGE_CODES = [
  "RANGE_2_5",
  "RANGE_6_10",
  "RANGE_11_20",
  "RANGE_21_30",
  "RANGE_31_40",
  "RANGE_41_50",
  "RANGE_OVER_50",
] as const;

export type TotalPropertyRoomRangeCode = (typeof TOTAL_PROPERTY_ROOM_RANGE_CODES)[number];

export const PROPERTY_SIZE_UNIT_CODES = ["SQM", "SQFT"] as const;
export type PropertySizeUnitCode = (typeof PROPERTY_SIZE_UNIT_CODES)[number];

export interface PropertyCategoryDefinition {
  code: PropertyCategoryCode;
  shortCode: string;
  label: string;
  translationKey: string;
  description: string;
  defaultPropertyType: string;
  displayOrder: number;
  active: boolean;
  aliases: readonly string[];
}

export interface ListingTypeDefinition {
  code: ListingTypeCode;
  label: string;
  onboardingTitle: string;
  description: string;
  translationKey: string;
  displayOrder: number;
  aliases: readonly string[];
}

export interface TotalPropertyRoomRangeDefinition {
  code: TotalPropertyRoomRangeCode;
  label: string;
  minRooms: number;
  maxRooms: number | null;
  semanticNote: string;
  displayOrder: number;
  aliases: readonly string[];
}

export interface PropertySizeUnitDefinition {
  code: PropertySizeUnitCode;
  label: string;
  shortLabel: string;
  displayOrder: number;
}

export interface PropertyTypeDefinition {
  code: string;
  label: string;
  translationKey: string;
  description: string;
  descriptionTranslationKey?: string;
  categories: readonly PropertyCategoryCode[];
  /** Explicit per-category allowed listing types; falls back to `allowedListingTypes`. */
  allowedListingTypes: readonly ListingTypeCode[];
  allowedListingTypesByCategory?: Partial<Record<PropertyCategoryCode, readonly ListingTypeCode[]>>;
  showsTotalPropertyRooms: boolean;
  requiresTotalPropertyRooms: boolean;
  showFloorFields: boolean;
  showBuildingFloors: boolean;
  supportsPrivateEntrance: boolean;
  displayOrder: number;
  active: boolean;
  isLegacyPreserved?: boolean;
  aliases: readonly string[];
  onboardingIcon?: string;
}

export const PROPERTY_CATEGORIES: readonly PropertyCategoryDefinition[] = [
  {
    code: "APARTMENT",
    shortCode: "FLAT",
    label: "Flat",
    translationKey: "host_category_flat",
    description: "Apartments, rental units, serviced apartments, and lofts within residential buildings.",
    defaultPropertyType: "RENTAL_UNIT",
    displayOrder: 1,
    active: true,
    aliases: ["FLAT", "APARTMENT", "CONDO", "FLATS", "APARTMENTS"],
  },
  {
    code: "HOUSE",
    shortCode: "HOUSE",
    label: "House",
    translationKey: "host_category_house",
    description: "Stand-alone or attached residential homes, villas, cabins, cottages, and townhouses.",
    defaultPropertyType: "HOME",
    displayOrder: 2,
    active: true,
    aliases: ["HOUSE", "HOME", "VACATION_HOME", "HOUSES", "HOMES"],
  },
  {
    code: "SECONDARY_UNIT",
    shortCode: "SECONDARY_UNIT",
    label: "Secondary unit",
    translationKey: "host_type_secondary_unit",
    description: "Private suites, guest houses, or secondary dwellings connected to a primary property.",
    defaultPropertyType: "GUEST_HOUSE",
    displayOrder: 3,
    active: true,
    aliases: ["SECONDARY_UNIT", "SECONDARY UNIT", "SECONDARY_UNITS"],
  },
  {
    code: "UNIQUE_SPACE",
    shortCode: "UNIQUE_SPACE",
    label: "Unique space",
    translationKey: "host_type_unique_space",
    description: "One-of-a-kind stays such as boats, castles, treehouses, domes, yurts, and tiny homes.",
    defaultPropertyType: "BOAT",
    displayOrder: 4,
    active: true,
    aliases: ["UNIQUE_SPACE", "UNIQUE SPACE", "UNIQUE_SPACES"],
  },
  {
    code: "BED_AND_BREAKFAST",
    shortCode: "BED_AND_BREAKFAST",
    label: "Bed and breakfast",
    translationKey: "host_type_bed_and_breakfast",
    description: "Hospitality stays offering guest rooms and breakfast with a host on site.",
    defaultPropertyType: "BED_AND_BREAKFAST",
    displayOrder: 5,
    active: true,
    aliases: ["BED_AND_BREAKFAST", "BED & BREAKFAST", "BED AND BREAKFAST", "BNB"],
  },
  {
    code: "BOUTIQUE_HOTEL",
    shortCode: "BOUTIQUE_HOTEL",
    label: "Boutique hotel",
    translationKey: "host_type_boutique_hotel",
    description: "Professionally operated hotels, boutique hotels, hostels, aparthotels, and resorts.",
    defaultPropertyType: "BOUTIQUE_HOTEL",
    displayOrder: 6,
    active: true,
    aliases: ["BOUTIQUE_HOTEL", "BOUTIQUE HOTEL", "HOTEL", "HOTELS"],
  },
] as const;

export const LISTING_TYPE_DEFINITIONS: readonly ListingTypeDefinition[] = [
  {
    code: "ENTIRE_PLACE",
    label: "Entire place",
    onboardingTitle: "An entire place",
    description: "Guests have the whole place to themselves. This usually includes a bedroom, a bathroom, and a kitchen.",
    translationKey: "host_listing_type_entire_place",
    displayOrder: 1,
    aliases: ["ENTIRE_PLACE", "ENTIRE PLACE", "ENTIREPLACE", "ENTIRE_HOME", "ENTIRE HOME", "AN_ENTIRE_PLACE"],
  },
  {
    code: "ROOM",
    label: "Room",
    onboardingTitle: "A room",
    description: "Guests have their own private room for sleeping. Other areas could be shared.",
    translationKey: "host_listing_type_room",
    displayOrder: 2,
    aliases: ["ROOM", "PRIVATE_ROOM", "PRIVATE ROOM", "A_ROOM", "A ROOM"],
  },
  {
    code: "SHARED_ROOM",
    label: "Shared room",
    onboardingTitle: "A shared room",
    description: "Guests sleep in a bedroom or common area that may be shared with others.",
    translationKey: "host_listing_type_shared_room",
    displayOrder: 3,
    aliases: ["SHARED_ROOM", "SHARED ROOM", "A_SHARED_ROOM", "A SHARED ROOM"],
  },
] as const;

/**
 * Unambiguous total room count range definitions for hospitality properties.
 * Boundary policy:
 * - `RANGE_41_50` covers 41 through 50 rooms inclusive (`minRooms: 41, maxRooms: 50`).
 * - `RANGE_OVER_50` covers strictly more than 50 rooms (`minRooms: 51, maxRooms: null`),
 *   while displaying the Airbnb-style label `"50+"`.
 */
export const TOTAL_PROPERTY_ROOM_RANGES: readonly TotalPropertyRoomRangeDefinition[] = [
  { code: "RANGE_2_5", label: "2–5", minRooms: 2, maxRooms: 5, semanticNote: "2 to 5 rooms inclusive", displayOrder: 1, aliases: ["RANGE_2_5", "2-5", "2–5", "2 TO 5"] },
  { code: "RANGE_6_10", label: "6–10", minRooms: 6, maxRooms: 10, semanticNote: "6 to 10 rooms inclusive", displayOrder: 2, aliases: ["RANGE_6_10", "6-10", "6–10", "6 TO 10"] },
  { code: "RANGE_11_20", label: "11–20", minRooms: 11, maxRooms: 20, semanticNote: "11 to 20 rooms inclusive", displayOrder: 3, aliases: ["RANGE_11_20", "11-20", "11–20", "11 TO 20"] },
  { code: "RANGE_21_30", label: "21–30", minRooms: 21, maxRooms: 30, semanticNote: "21 to 30 rooms inclusive", displayOrder: 4, aliases: ["RANGE_21_30", "21-30", "21–30", "21 TO 30"] },
  { code: "RANGE_31_40", label: "31–40", minRooms: 31, maxRooms: 40, semanticNote: "31 to 40 rooms inclusive", displayOrder: 5, aliases: ["RANGE_31_40", "31-40", "31–40", "31 TO 40"] },
  { code: "RANGE_41_50", label: "41–50", minRooms: 41, maxRooms: 50, semanticNote: "41 to 50 rooms inclusive", displayOrder: 6, aliases: ["RANGE_41_50", "41-50", "41–50", "41 TO 50"] },
  { code: "RANGE_OVER_50", label: "50+", minRooms: 51, maxRooms: null, semanticNote: "51 or more rooms (displayed as 50+)", displayOrder: 7, aliases: ["RANGE_OVER_50", "50+", "51+", "OVER_50", "MORE_THAN_50"] },
] as const;

export const PROPERTY_SIZE_UNITS: readonly PropertySizeUnitDefinition[] = [
  { code: "SQM", label: "Square metres (m²)", shortLabel: "m²", displayOrder: 1 },
  { code: "SQFT", label: "Square feet (ft²)", shortLabel: "ft²", displayOrder: 2 },
] as const;

const ALL_LISTING_TYPES: readonly ListingTypeCode[] = ["ENTIRE_PLACE", "ROOM", "SHARED_ROOM"];
const ROOM_AND_SHARED_ONLY: readonly ListingTypeCode[] = ["ROOM", "SHARED_ROOM"];

export const MASTER_PROPERTY_TYPES: readonly PropertyTypeDefinition[] = [
  // ── Flat ───────────────────────────────────────────────────────────────────
  {
    code: "RENTAL_UNIT",
    label: "Rental unit",
    translationKey: "host_property_type_rental_unit",
    description: "A rented place within a multi-unit residential building or complex.",
    categories: ["APARTMENT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 1,
    active: true,
    aliases: ["RENTAL_UNIT", "RENTAL UNIT"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "APARTMENT",
    label: "Apartment",
    translationKey: "host_category_apartment",
    description: "A self-contained residence inside a multi-unit residential building.",
    categories: ["APARTMENT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 2,
    active: true,
    aliases: ["APARTMENT", "FLAT", "CONDO", "CONDOMINIUM"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "SERVICED_APARTMENT",
    label: "Serviced apartment",
    translationKey: "host_property_type_serviced_apartment",
    description: "An apartment with hotel-like amenities serviced by a professional management company.",
    categories: ["APARTMENT", "BOUTIQUE_HOTEL"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 3,
    active: true,
    aliases: ["SERVICED_APARTMENT", "SERVICED APARTMENT"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "LOFT",
    label: "Loft",
    translationKey: "host_type_loft",
    description: "An open-plan dwelling with high ceilings, typically in a converted industrial or urban building.",
    categories: ["APARTMENT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 4,
    active: true,
    aliases: ["LOFT"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "STUDIO",
    label: "Studio",
    translationKey: "host_type_studio",
    description: "A compact open-plan residence combining sleeping and living space with a private bath.",
    categories: ["APARTMENT"],
    // Preserved Homyz flat type: self-contained or private room stay
    allowedListingTypes: ["ENTIRE_PLACE", "ROOM"],
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 5,
    active: true,
    isLegacyPreserved: true,
    aliases: ["STUDIO", "STUDIO_APARTMENT"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "PENTHOUSE",
    label: "Penthouse",
    translationKey: "host_type_penthouse",
    description: "A top-floor residence offering expansive views and upgraded architectural finishes.",
    categories: ["APARTMENT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 6,
    active: true,
    isLegacyPreserved: true,
    aliases: ["PENTHOUSE"],
    onboardingIcon: "/images/icons/apartment.svg",
  },
  {
    code: "DUPLEX",
    label: "Duplex",
    translationKey: "host_property_type_duplex",
    description: "A multi-level residential unit connected by internal stairs within a larger building.",
    categories: ["APARTMENT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 7,
    active: true,
    isLegacyPreserved: true,
    aliases: ["DUPLEX"],
    onboardingIcon: "/images/icons/apartment.svg",
  },

  // ── House ──────────────────────────────────────────────────────────────────
  {
    code: "HOME",
    label: "Home",
    translationKey: "host_property_type_home",
    description: "A home that may stand alone or have shared walls.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 10,
    active: true,
    aliases: ["HOME", "HOUSE", "VACATION_HOME", "VACATION HOME"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "TOWNHOUSE",
    label: "Townhouse",
    translationKey: "host_type_townhouse",
    description: "A multi-floor home that shares one or more walls with neighbouring residences.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 11,
    active: true,
    aliases: ["TOWNHOUSE", "TOWN HOUSE"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "BUNGALOW",
    label: "Bungalow",
    translationKey: "host_property_type_bungalow",
    description: "A single-storey residence featuring a wide veranda or low-pitched roof.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 12,
    active: true,
    aliases: ["BUNGALOW"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "CABIN",
    label: "Cabin",
    translationKey: "host_type_cabin",
    description: "A home constructed from natural wood or logs, typically in wooded or scenic surroundings.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 13,
    active: true,
    aliases: ["CABIN"],
    onboardingIcon: "/images/icons/cabin.svg",
  },
  {
    code: "CHALET",
    label: "Chalet",
    translationKey: "host_property_type_chalet",
    description: "A leisure house with steeply pitched roofs and overhanging eaves for seasonal escapes.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 14,
    active: true,
    aliases: ["CHALET"],
    onboardingIcon: "/images/icons/cabin.svg",
  },
  {
    code: "EARTH_HOME",
    label: "Earthen home",
    translationKey: "host_category_earth_home",
    description: "A dwelling built into the ground or shaped from adobe, rammed earth, or natural cob.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 15,
    active: true,
    aliases: ["EARTH_HOME", "EARTHEN_HOME", "EARTH HOME", "EARTHEN HOME"],
    onboardingIcon: "/images/icons/earth-home.svg",
  },
  {
    code: "HUT",
    label: "Hut",
    translationKey: "host_property_type_hut",
    description: "A modest structure built using wood, mud, thatch, or locally sourced materials.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 16,
    active: true,
    aliases: ["HUT"],
    onboardingIcon: "/images/icons/cabin.svg",
  },
  {
    code: "LIGHTHOUSE",
    label: "Lighthouse",
    translationKey: "host_property_type_lighthouse",
    description: "A coastal or maritime beacon tower converted into elevated guest living space.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 17,
    active: true,
    aliases: ["LIGHTHOUSE"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "VILLA",
    label: "Villa",
    translationKey: "host_category_villa",
    description: "A spacious luxury residence often offering private outdoor grounds, terraces, or a pool.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 18,
    active: true,
    aliases: ["VILLA"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "DOME",
    label: "Dome",
    translationKey: "host_category_dome",
    description: "A geodesic, curved, or spherical structure designed for an immersive scenic stay.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 19,
    active: true,
    aliases: ["DOME"],
    onboardingIcon: "/images/icons/dome.svg",
  },
  {
    code: "COTTAGE",
    label: "Cottage",
    translationKey: "host_type_cottage",
    description: "A cosy small residence situated in a countryside, village, or lakeside setting.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 20,
    active: true,
    aliases: ["COTTAGE"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "FARM_STAY",
    label: "Farm stay",
    translationKey: "host_property_type_farm_stay",
    description: "A rural stay where guests may spend time in an agricultural setting or with animals.",
    categories: ["HOUSE", "SECONDARY_UNIT", "UNIQUE_SPACE", "BED_AND_BREAKFAST"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 21,
    active: true,
    aliases: ["FARM_STAY", "FARM STAY", "FARM", "FARMSTAY"],
    onboardingIcon: "/images/icons/farm.svg",
  },
  {
    code: "HOUSEBOAT",
    label: "Houseboat",
    translationKey: "host_category_houseboat",
    description: "A floating home built or adapted as a stationary residential dwelling on water.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 22,
    active: true,
    aliases: ["HOUSEBOAT", "HOUSE BOAT"],
    onboardingIcon: "/images/icons/houseboat.svg",
  },
  {
    code: "TINY_HOME",
    label: "Tiny home",
    translationKey: "host_property_type_tiny_home",
    description: "A stand-alone, compact dwelling efficiently designed to fit essentials in minimal space.",
    categories: ["HOUSE", "UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 23,
    active: true,
    aliases: ["TINY_HOME", "TINY HOME"],
    onboardingIcon: "/images/icons/house.svg",
  },
  {
    code: "CYCLADIC_HOME",
    label: "Cycladic home",
    translationKey: "host_category_cycladic_home",
    description: "A cubic whitewashed home crafted in traditional Aegean island architecture.",
    categories: ["HOUSE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 24,
    active: true,
    isLegacyPreserved: true,
    aliases: ["CYCLADIC_HOME", "CYCLADIC HOME"],
    onboardingIcon: "/images/icons/cycladic-home.svg",
  },

  // ── Secondary unit ─────────────────────────────────────────────────────────
  {
    code: "GUEST_HOUSE",
    label: "Guest house",
    translationKey: "host_category_guest_house",
    description: "A detached carriage house, backyard cottage, or secondary building sharing property grounds.",
    categories: ["SECONDARY_UNIT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 30,
    active: true,
    aliases: ["GUEST_HOUSE", "GUEST HOUSE", "GUESTHOUSE", "SECONDARY_UNIT"],
    onboardingIcon: "/images/icons/guest-house.svg",
  },
  {
    code: "GUEST_SUITE",
    label: "Guest suite",
    translationKey: "host_property_type_guest_suite",
    description: "A private space with a separate entrance inside or attached to a larger home.",
    categories: ["SECONDARY_UNIT"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 31,
    active: true,
    aliases: ["GUEST_SUITE", "GUEST SUITE"],
    onboardingIcon: "/images/icons/guest-house.svg",
  },

  // ── Unique space ───────────────────────────────────────────────────────────
  {
    code: "BOAT",
    label: "Boat",
    translationKey: "host_category_boat",
    description: "A sailboat, yacht, or docked vessel arranged for overnight stays on the water.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 40,
    active: true,
    aliases: ["BOAT"],
    onboardingIcon: "/images/icons/boat.svg",
  },
  {
    code: "CASTLE",
    label: "Castle",
    translationKey: "host_category_castle",
    description: "A historic fortified estate, château, or landmark castle welcoming overnight guests.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 41,
    active: true,
    aliases: ["CASTLE"],
    onboardingIcon: "/images/icons/castle.svg",
  },
  {
    code: "CAVE",
    label: "Cave",
    translationKey: "host_property_type_cave",
    description: "A furnished habitable space carved into natural cliff walls or subterranean stone.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 42,
    active: true,
    aliases: ["CAVE"],
  },
  {
    code: "ICE_DOME",
    label: "Ice dome",
    translationKey: "host_property_type_ice_dome",
    description: "An igloo or winter ice shelter sculpted for cold-weather stays.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 43,
    active: true,
    aliases: ["ICE_DOME", "ICE DOME", "IGLOO"],
  },
  {
    code: "ISLAND",
    label: "Island",
    translationKey: "host_property_type_island",
    description: "A secluded private island property surrounded by sea, lake, or river.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 44,
    active: true,
    aliases: ["ISLAND"],
  },
  {
    code: "PLANE",
    label: "Plane",
    translationKey: "host_property_type_plane",
    description: "A decommissioned aircraft transformed into distinctive stationary guest quarters.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 45,
    active: true,
    aliases: ["PLANE", "AIRCRAFT"],
  },
  {
    code: "CAMPER_RV",
    label: "Camper van/Motorhome",
    translationKey: "host_category_camper_rv",
    description: "A recreational camper van, RV, or motorhome outfitted with sleeping and living quarters.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ["ENTIRE_PLACE", "ROOM"],
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 46,
    active: true,
    aliases: ["CAMPER_RV", "CAMPER / RV", "CAMPER_VAN_MOTORHOME", "CAMPER VAN/MOTORHOME", "RV"],
    onboardingIcon: "/images/icons/camper-rv.svg",
  },
  {
    code: "TENT",
    label: "Tent",
    translationKey: "host_property_type_tent",
    description: "A pitched fabric, canvas, or bell tent offering open-air or glamping accommodation.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 47,
    active: true,
    aliases: ["TENT"],
  },
  {
    code: "TIPI",
    label: "Tipi",
    translationKey: "host_property_type_tipi",
    description: "A tall conical lodge tent inspired by traditional nomadic shelter design.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 48,
    active: true,
    aliases: ["TIPI", "TEEPEE"],
  },
  {
    code: "TRAIN",
    label: "Train",
    translationKey: "host_property_type_train",
    description: "A refurbished railway car, sleeper carriage, or caboose adapted into lodging.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 49,
    active: true,
    aliases: ["TRAIN"],
  },
  {
    code: "TREEHOUSE",
    label: "Treehouse",
    translationKey: "host_property_type_treehouse",
    description: "A dwelling elevated on stilts or built among the branches of living trees.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 50,
    active: true,
    aliases: ["TREEHOUSE", "TREE HOUSE"],
  },
  {
    code: "YURT",
    label: "Yurt",
    translationKey: "host_property_type_yurt",
    description: "A circular wooden-latticed tent wrapped in insulated canvas for year-round stays.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 51,
    active: true,
    aliases: ["YURT"],
  },
  {
    code: "OTHER",
    label: "Other",
    translationKey: "host_property_type_other",
    description: "An unconventional or custom-built stay that stands outside standard property classifications.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 52,
    active: true,
    aliases: ["OTHER", "UNIQUE_SPACE"],
  },
  {
    code: "BARN",
    label: "Barn",
    translationKey: "host_category_barn",
    description: "A restored agricultural barn or timber structure converted into guest quarters.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 53,
    active: true,
    aliases: ["BARN"],
    onboardingIcon: "/images/icons/barn.svg",
  },
  {
    code: "CAMPSITE",
    label: "Campsite",
    translationKey: "host_property_type_campsite",
    description: "A private outdoor site or campground pitch arranged for tents or touring vehicles.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 54,
    active: true,
    aliases: ["CAMPSITE", "CAMPGROUND"],
  },
  {
    code: "WINDMILL",
    label: "Windmill",
    translationKey: "host_property_type_windmill",
    description: "A historic or restored wind-powered mill converted into a characterful stay.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 55,
    active: true,
    aliases: ["WINDMILL"],
  },
  {
    code: "BUS",
    label: "Bus",
    translationKey: "host_property_type_bus",
    description: "A stationary converted transit coach or double-decker bus set up as living space.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: false,
    supportsPrivateEntrance: true,
    displayOrder: 56,
    active: true,
    aliases: ["BUS"],
  },
  {
    code: "HOLIDAY_PARK",
    label: "Holiday park",
    translationKey: "host_property_type_holiday_park",
    description: "A holiday complex or leisure park providing cottages, lodges, or static cabins.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 57,
    active: true,
    aliases: ["HOLIDAY_PARK", "HOLIDAY PARK"],
  },
  {
    code: "RANCH",
    label: "Ranch",
    translationKey: "host_property_type_ranch",
    description: "A working ranch or rural property with wide pastures and equestrian or livestock grounds.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 58,
    active: true,
    aliases: ["RANCH"],
  },
  {
    code: "RELIGIOUS_BUILDING",
    label: "Religious building",
    translationKey: "host_property_type_religious_building",
    description: "A converted church, chapel, monastery, or historic sacred building adapted for guests.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 59,
    active: true,
    aliases: ["RELIGIOUS_BUILDING", "RELIGIOUS BUILDING"],
  },
  {
    code: "RIAD",
    label: "Riad",
    translationKey: "host_property_type_riad",
    description: "A traditional courtyard house built inward around an interior garden or fountain.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 60,
    active: true,
    aliases: ["RIAD"],
  },
  {
    code: "CONTAINER",
    label: "Shipping container",
    translationKey: "host_category_container",
    description: "A modern architectural stay crafted from repurposed steel freight containers.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 61,
    active: true,
    aliases: ["CONTAINER", "SHIPPING_CONTAINER", "SHIPPING CONTAINER"],
    onboardingIcon: "/images/icons/container.svg",
  },
  {
    code: "TOWER",
    label: "Tower",
    translationKey: "host_property_type_tower",
    description: "A multi-storey freestanding stone, timber, or historic look-out tower.",
    categories: ["UNIQUE_SPACE"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: false,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: true,
    displayOrder: 62,
    active: true,
    aliases: ["TOWER"],
  },

  // ── Bed and breakfast ──────────────────────────────────────────────────────
  {
    code: "BED_AND_BREAKFAST",
    label: "Bed and breakfast",
    translationKey: "host_category_bed_and_breakfast",
    description: "A hospitality business offering guests breakfast with a host onsite.",
    categories: ["BED_AND_BREAKFAST"],
    // Explicit rule: B&Bs offer private rooms or shared rooms (host on site with breakfast)
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 70,
    active: true,
    aliases: ["BED_AND_BREAKFAST", "BED & BREAKFAST", "BED AND BREAKFAST", "BNB"],
    onboardingIcon: "/images/icons/bed-breakfast.svg",
  },
  {
    code: "NATURE_LODGE",
    label: "Nature lodge",
    translationKey: "host_property_type_nature_lodge",
    description: "A business offering stays near natural settings like forests or mountains.",
    categories: ["BED_AND_BREAKFAST", "BOUTIQUE_HOTEL"],
    // Explicit rule from reference: Bed & breakfast / Boutique hotel -> Nature lodge allows Room & Shared room
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    allowedListingTypesByCategory: {
      BED_AND_BREAKFAST: ROOM_AND_SHARED_ONLY,
      BOUTIQUE_HOTEL: ROOM_AND_SHARED_ONLY,
    },
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 71,
    active: true,
    aliases: ["NATURE_LODGE", "NATURE LODGE"],
  },

  // ── Boutique hotel ─────────────────────────────────────────────────────────
  {
    code: "BOUTIQUE_HOTEL",
    label: "Boutique hotel",
    translationKey: "host_type_boutique_hotel",
    description: "A hospitality business with a unique style or theme defining its identity.",
    categories: ["BOUTIQUE_HOTEL"],
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 80,
    active: true,
    aliases: ["BOUTIQUE_HOTEL", "BOUTIQUE HOTEL"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
  {
    code: "HOSTEL",
    label: "Hostel",
    translationKey: "host_property_type_hostel",
    description: "A hospitality business that rents beds in shared dorms and private rooms.",
    categories: ["BOUTIQUE_HOTEL"],
    // Explicit rule from reference: Boutique hotel -> Hostel allows Room & Shared room
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 81,
    active: true,
    aliases: ["HOSTEL"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
  {
    code: "HERITAGE_HOTEL",
    label: "Heritage hotel",
    translationKey: "host_property_type_heritage_hotel",
    description: "A historic commercial hotel housed in an estate or culturally preserved landmark building.",
    categories: ["BOUTIQUE_HOTEL"],
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 82,
    active: true,
    aliases: ["HERITAGE_HOTEL", "HERITAGE HOTEL"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
  {
    code: "APARTHOTEL",
    label: "Aparthotel",
    translationKey: "host_property_type_aparthotel",
    description: "A hotel property offering self-contained suites alongside daily hospitality services.",
    categories: ["BOUTIQUE_HOTEL"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: false,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 83,
    active: true,
    aliases: ["APARTHOTEL", "APART_HOTEL"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
  {
    code: "HOTEL",
    label: "Hotel",
    translationKey: "host_category_hotel",
    description: "A full-service hospitality property offering private guest rooms and shared amenities.",
    categories: ["BOUTIQUE_HOTEL"],
    allowedListingTypes: ROOM_AND_SHARED_ONLY,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: true,
    showFloorFields: true,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 84,
    active: true,
    aliases: ["HOTEL"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
  {
    code: "RESORT",
    label: "Resort",
    translationKey: "host_property_type_resort",
    description: "A destination hotel property featuring on-site leisure, dining, and recreation.",
    categories: ["BOUTIQUE_HOTEL"],
    allowedListingTypes: ALL_LISTING_TYPES,
    showsTotalPropertyRooms: true,
    requiresTotalPropertyRooms: false,
    showFloorFields: false,
    showBuildingFloors: true,
    supportsPrivateEntrance: false,
    displayOrder: 85,
    active: true,
    aliases: ["RESORT"],
    onboardingIcon: "/images/icons/hotel.svg",
  },
] as const;

// Preserve category-specific option ordering matching the Airbnb reference UI.
const CATEGORY_PROPERTY_TYPE_ORDER: Record<PropertyCategoryCode, readonly string[]> = {
  APARTMENT: ["RENTAL_UNIT", "APARTMENT", "SERVICED_APARTMENT", "LOFT", "STUDIO", "PENTHOUSE", "DUPLEX"],
  HOUSE: [
    "HOME",
    "TOWNHOUSE",
    "BUNGALOW",
    "CABIN",
    "CHALET",
    "EARTH_HOME",
    "HUT",
    "LIGHTHOUSE",
    "VILLA",
    "DOME",
    "COTTAGE",
    "FARM_STAY",
    "HOUSEBOAT",
    "TINY_HOME",
    "CYCLADIC_HOME",
  ],
  SECONDARY_UNIT: ["GUEST_HOUSE", "GUEST_SUITE", "FARM_STAY"],
  UNIQUE_SPACE: [
    "BOAT",
    "CASTLE",
    "CAVE",
    "EARTH_HOME",
    "HUT",
    "ICE_DOME",
    "ISLAND",
    "LIGHTHOUSE",
    "PLANE",
    "CAMPER_RV",
    "TENT",
    "TIPI",
    "TRAIN",
    "TREEHOUSE",
    "YURT",
    "OTHER",
    "DOME",
    "BARN",
    "CAMPSITE",
    "FARM_STAY",
    "HOUSEBOAT",
    "TINY_HOME",
    "WINDMILL",
    "BUS",
    "HOLIDAY_PARK",
    "RANCH",
    "RELIGIOUS_BUILDING",
    "RIAD",
    "CONTAINER",
    "TOWER",
  ],
  BED_AND_BREAKFAST: ["BED_AND_BREAKFAST", "NATURE_LODGE", "FARM_STAY"],
  BOUTIQUE_HOTEL: [
    "BOUTIQUE_HOTEL",
    "NATURE_LODGE",
    "HOSTEL",
    "SERVICED_APARTMENT",
    "HERITAGE_HOTEL",
    "APARTHOTEL",
    "HOTEL",
    "RESORT",
  ],
};

// ── Lookup Maps ───────────────────────────────────────────────────────────────

const CATEGORY_MAP = new Map<PropertyCategoryCode, PropertyCategoryDefinition>(
  PROPERTY_CATEGORIES.map((cat) => [cat.code, cat]),
);

const CATEGORY_ALIAS_MAP = new Map<string, PropertyCategoryCode>();
for (const cat of PROPERTY_CATEGORIES) {
  CATEGORY_ALIAS_MAP.set(cat.code, cat.code);
  CATEGORY_ALIAS_MAP.set(cat.shortCode, cat.code);
  CATEGORY_ALIAS_MAP.set(normalizeClassificationToken(cat.label), cat.code);
  for (const alias of cat.aliases) {
    CATEGORY_ALIAS_MAP.set(normalizeClassificationToken(alias), cat.code);
    CATEGORY_ALIAS_MAP.set(alias.trim().toUpperCase(), cat.code);
  }
}

const PROPERTY_TYPE_MAP = new Map<string, PropertyTypeDefinition>(
  MASTER_PROPERTY_TYPES.map((pt) => [pt.code, pt]),
);

const PROPERTY_TYPE_ALIAS_MAP = new Map<string, string>();
for (const pt of MASTER_PROPERTY_TYPES) {
  PROPERTY_TYPE_ALIAS_MAP.set(pt.code, pt.code);
  PROPERTY_TYPE_ALIAS_MAP.set(normalizeClassificationToken(pt.label), pt.code);
  for (const alias of pt.aliases) {
    PROPERTY_TYPE_ALIAS_MAP.set(normalizeClassificationToken(alias), pt.code);
    PROPERTY_TYPE_ALIAS_MAP.set(alias.trim().toUpperCase(), pt.code);
  }
}

const LISTING_TYPE_MAP = new Map<ListingTypeCode, ListingTypeDefinition>(
  LISTING_TYPE_DEFINITIONS.map((lt) => [lt.code, lt]),
);

const LISTING_TYPE_ALIAS_MAP = new Map<string, ListingTypeCode>();
for (const lt of LISTING_TYPE_DEFINITIONS) {
  LISTING_TYPE_ALIAS_MAP.set(lt.code, lt.code);
  LISTING_TYPE_ALIAS_MAP.set(normalizeClassificationToken(lt.label), lt.code);
  LISTING_TYPE_ALIAS_MAP.set(normalizeClassificationToken(lt.onboardingTitle), lt.code);
  for (const alias of lt.aliases) {
    LISTING_TYPE_ALIAS_MAP.set(normalizeClassificationToken(alias), lt.code);
    LISTING_TYPE_ALIAS_MAP.set(alias.trim().toUpperCase(), lt.code);
  }
}

const ROOM_RANGE_MAP = new Map<TotalPropertyRoomRangeCode, TotalPropertyRoomRangeDefinition>(
  TOTAL_PROPERTY_ROOM_RANGES.map((r) => [r.code, r]),
);

const ROOM_RANGE_ALIAS_MAP = new Map<string, TotalPropertyRoomRangeCode>();
for (const range of TOTAL_PROPERTY_ROOM_RANGES) {
  ROOM_RANGE_ALIAS_MAP.set(range.code, range.code);
  ROOM_RANGE_ALIAS_MAP.set(range.label, range.code);
  for (const alias of range.aliases) {
    ROOM_RANGE_ALIAS_MAP.set(alias.trim().toUpperCase(), range.code);
    ROOM_RANGE_ALIAS_MAP.set(normalizeClassificationToken(alias), range.code);
  }
}

export function normalizeClassificationToken(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/&/g, "AND")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// ── Canonicalization Helpers ──────────────────────────────────────────────────

export function resolvePropertyCategoryCode(
  value: string | null | undefined,
): PropertyCategoryCode | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = CATEGORY_ALIAS_MAP.get(trimmed.toUpperCase());
  if (direct) return direct;
  const normalized = CATEGORY_ALIAS_MAP.get(normalizeClassificationToken(trimmed));
  if (normalized) return normalized;
  return null;
}

export function resolveKnownPropertyTypeCode(
  value: string | null | undefined,
): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (PROPERTY_TYPE_ALIAS_MAP.has(upper)) return PROPERTY_TYPE_ALIAS_MAP.get(upper)!;
  const normalized = normalizeClassificationToken(trimmed);
  if (PROPERTY_TYPE_ALIAS_MAP.has(normalized)) return PROPERTY_TYPE_ALIAS_MAP.get(normalized)!;
  return null;
}

export function canonicalizePropertyTypeCode(
  value: string | null | undefined,
  fallback = "APARTMENT",
): string {
  if (!value || typeof value !== "string" || !value.trim()) return fallback;
  return resolveKnownPropertyTypeCode(value) ?? normalizeClassificationToken(value) ?? fallback;
}

export function resolveKnownListingTypeCode(
  value: string | null | undefined,
): ListingTypeCode | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = LISTING_TYPE_ALIAS_MAP.get(trimmed.toUpperCase());
  if (direct) return direct;
  const normalized = LISTING_TYPE_ALIAS_MAP.get(normalizeClassificationToken(trimmed));
  return normalized ?? null;
}

export function canonicalizeListingTypeCode(
  value: string | null | undefined,
  fallback: ListingTypeCode = "ENTIRE_PLACE",
): ListingTypeCode {
  return resolveKnownListingTypeCode(value) ?? fallback;
}

export function normalizeTotalPropertyRoomsRange(
  value: string | null | undefined,
): TotalPropertyRoomRangeCode | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = ROOM_RANGE_ALIAS_MAP.get(trimmed.toUpperCase());
  if (direct) return direct;
  return ROOM_RANGE_ALIAS_MAP.get(normalizeClassificationToken(trimmed)) ?? null;
}

export function classifyRoomCountToRange(roomCount: number): TotalPropertyRoomRangeCode {
  if (!Number.isFinite(roomCount) || roomCount <= 5) return "RANGE_2_5";
  if (roomCount <= 10) return "RANGE_6_10";
  if (roomCount <= 20) return "RANGE_11_20";
  if (roomCount <= 30) return "RANGE_21_30";
  if (roomCount <= 40) return "RANGE_31_40";
  if (roomCount <= 50) return "RANGE_41_50";
  return "RANGE_OVER_50";
}

export function normalizePropertySizeUnit(
  value: string | null | undefined,
  fallback: PropertySizeUnitCode = "SQM",
): PropertySizeUnitCode {
  if (!value || typeof value !== "string") return fallback;
  const normalized = normalizeClassificationToken(value);
  if (normalized === "SQFT" || normalized === "FT2" || normalized === "SQUARE_FEET") {
    return "SQFT";
  }
  if (normalized === "SQM" || normalized === "M2" || normalized === "SQUARE_METRES" || normalized === "SQUARE_METERS") {
    return "SQM";
  }
  return fallback;
}

// ── Lookup & Hierarchy Rules ──────────────────────────────────────────────────

export function getPropertyCategoryDefinition(
  category: string | null | undefined,
): PropertyCategoryDefinition | null {
  const code = resolvePropertyCategoryCode(category);
  return code ? CATEGORY_MAP.get(code) ?? null : null;
}

export function getPropertyTypeDefinition(
  propertyType: string | null | undefined,
): PropertyTypeDefinition | null {
  const code = resolveKnownPropertyTypeCode(propertyType);
  return code ? PROPERTY_TYPE_MAP.get(code) ?? null : null;
}

export function getPropertyTypesForCategory(
  category: string | null | undefined,
  options: { includeInactive?: boolean } = {},
): PropertyTypeDefinition[] {
  const catCode = resolvePropertyCategoryCode(category);
  if (!catCode) return [];
  const order = CATEGORY_PROPERTY_TYPE_ORDER[catCode] ?? [];
  const rankMap = new Map(order.map((code, idx) => [code, idx]));

  return MASTER_PROPERTY_TYPES.filter(
    (pt) => (options.includeInactive || pt.active) && pt.categories.includes(catCode),
  ).sort((a, b) => {
    const rankA = rankMap.get(a.code) ?? Number.MAX_SAFE_INTEGER;
    const rankB = rankMap.get(b.code) ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return a.displayOrder - b.displayOrder;
  });
}

export function inferCategoryForPropertyType(
  propertyType: string | null | undefined,
  preferredCategory?: string | null | undefined,
): PropertyCategoryCode {
  const prefCode = resolvePropertyCategoryCode(preferredCategory);
  const typeDef = getPropertyTypeDefinition(propertyType);
  if (typeDef) {
    if (prefCode && typeDef.categories.includes(prefCode)) return prefCode;
    return typeDef.categories[0];
  }
  if (prefCode) return prefCode;
  return resolvePropertyCategoryCode(propertyType) ?? "APARTMENT";
}

export function isCategoryPropertyTypeValid(
  category: string | null | undefined,
  propertyType: string | null | undefined,
): boolean {
  const catCode = resolvePropertyCategoryCode(category);
  const typeDef = getPropertyTypeDefinition(propertyType);
  if (!catCode || !typeDef || !typeDef.active) return false;
  return typeDef.categories.includes(catCode);
}

export function getAllowedListingTypes(
  category: string | null | undefined,
  propertyType: string | null | undefined,
): ListingTypeDefinition[] {
  const catCode = inferCategoryForPropertyType(propertyType, category);
  const typeDef = getPropertyTypeDefinition(propertyType);
  if (!typeDef) {
    return [...LISTING_TYPE_DEFINITIONS];
  }
  const allowedCodes =
    typeDef.allowedListingTypesByCategory?.[catCode] ?? typeDef.allowedListingTypes;
  return allowedCodes
    .map((code) => LISTING_TYPE_MAP.get(code))
    .filter((def): def is ListingTypeDefinition => Boolean(def));
}

export function isClassificationCombinationValid(input: {
  placeCategory?: string | null;
  propertyType?: string | null;
  listingType?: string | null;
}): {
  valid: boolean;
  reason?: string;
  resolvedCategory: PropertyCategoryCode | null;
  resolvedPropertyType: string | null;
  resolvedListingType: ListingTypeCode | null;
} {
  const catCode = input.placeCategory
    ? resolvePropertyCategoryCode(input.placeCategory)
    : inferCategoryForPropertyType(input.propertyType, null);
  const propCode = resolveKnownPropertyTypeCode(input.propertyType);
  const listCode = input.listingType ? resolveKnownListingTypeCode(input.listingType) : null;

  if (!catCode) {
    return {
      valid: false,
      reason: "Select a valid property category.",
      resolvedCategory: null,
      resolvedPropertyType: propCode,
      resolvedListingType: listCode,
    };
  }
  if (!propCode) {
    return {
      valid: false,
      reason: "Select a valid property type.",
      resolvedCategory: catCode,
      resolvedPropertyType: null,
      resolvedListingType: listCode,
    };
  }
  const typeDef = PROPERTY_TYPE_MAP.get(propCode);
  if (!typeDef || !typeDef.active || !typeDef.categories.includes(catCode)) {
    const catLabel = CATEGORY_MAP.get(catCode)?.label ?? catCode;
    return {
      valid: false,
      reason: `${typeDef?.label ?? propCode} does not belong under ${catLabel}.`,
      resolvedCategory: catCode,
      resolvedPropertyType: propCode,
      resolvedListingType: listCode,
    };
  }

  if (input.listingType !== undefined && input.listingType !== null && input.listingType !== "") {
    if (!listCode) {
      return {
        valid: false,
        reason: "Select a valid listing type.",
        resolvedCategory: catCode,
        resolvedPropertyType: propCode,
        resolvedListingType: null,
      };
    }
    const allowed = typeDef.allowedListingTypesByCategory?.[catCode] ?? typeDef.allowedListingTypes;
    if (!allowed.includes(listCode)) {
      const listLabel = LISTING_TYPE_MAP.get(listCode)?.label ?? listCode;
      return {
        valid: false,
        reason: `${listLabel} is not available for ${typeDef.label}.`,
        resolvedCategory: catCode,
        resolvedPropertyType: propCode,
        resolvedListingType: listCode,
      };
    }
  }

  return {
    valid: true,
    resolvedCategory: catCode,
    resolvedPropertyType: propCode,
    resolvedListingType: listCode,
  };
}

/**
 * Resolves dependent field visibility, requirements, and compatible selections when
 * a parent dropdown changes. Never auto-picks an incompatible listing type silently.
 */
export function resolveClassificationFieldRules(input: {
  placeCategory?: string | null;
  propertyType?: string | null;
  listingType?: string | null;
}) {
  const catCode = resolvePropertyCategoryCode(input.placeCategory);
  const availablePropertyTypes = catCode ? getPropertyTypesForCategory(catCode) : [];
  const rawTypeDef = getPropertyTypeDefinition(input.propertyType);
  const validPropertyType =
    catCode && rawTypeDef && rawTypeDef.categories.includes(catCode) ? rawTypeDef : null;

  const allowedListingTypes = validPropertyType
    ? getAllowedListingTypes(catCode, validPropertyType.code)
    : [];
  const listCode = resolveKnownListingTypeCode(input.listingType);
  const validListingType =
    listCode && allowedListingTypes.some((lt) => lt.code === listCode) ? listCode : null;

  const isValidSelection = Boolean(catCode && validPropertyType && validListingType);

  return {
    categoryCode: catCode,
    availablePropertyTypes,
    selectedPropertyType: validPropertyType,
    allowedListingTypes,
    selectedListingTypeCode: validListingType,
    isSelectionComplete: isValidSelection,
    showsTotalPropertyRooms: Boolean(validPropertyType?.showsTotalPropertyRooms),
    requiresTotalPropertyRooms: Boolean(validPropertyType?.requiresTotalPropertyRooms),
    showFloorFields: validPropertyType?.showFloorFields ?? catCode === "APARTMENT",
    showBuildingFloors: validPropertyType?.showBuildingFloors ?? true,
    supportsPrivateEntrance: validPropertyType?.supportsPrivateEntrance ?? catCode !== "APARTMENT",
  };
}

// ── Labels, Descriptions & Localization ───────────────────────────────────────

export function getPropertyCategoryLabel(
  category: string | null | undefined,
  t?: TranslationFn,
): string {
  const def = getPropertyCategoryDefinition(category);
  if (!def) {
    return category ? category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
  }
  if (t) {
    const keys = [def.translationKey];
    if (def.code === "APARTMENT") keys.push("listings_flat");
    for (const key of keys) {
      const translated = t(key);
      if (translated && translated !== key) return translated;
    }
  }
  return def.label;
}

export function getPropertyTypeLabel(
  propertyType: string | null | undefined,
  t?: TranslationFn,
): string {
  const rawTrimmed = typeof propertyType === "string" ? propertyType.trim().toUpperCase() : "";
  const canonical = canonicalizePropertyTypeCode(propertyType, "APARTMENT");
  const def = PROPERTY_TYPE_MAP.get(canonical);

  if (t) {
    const keysToTry = [
      ...(def ? [def.translationKey] : []),
      ...(rawTrimmed === "HOUSE" ? ["host_category_house"] : []),
      `listings_${canonical.toLowerCase()}`,
      `host_property_type_${canonical.toLowerCase()}`,
      `host_category_${canonical.toLowerCase()}`,
      `host_type_${canonical.toLowerCase()}`,
    ];
    for (const k of keysToTry) {
      const translated = t(k);
      if (translated && translated !== k) return translated;
    }
  }

  if (rawTrimmed === "HOUSE") {
    return "House";
  }
  if (def) return def.label;
  return canonical.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

export function getPropertyTypeDescription(
  propertyType: string | null | undefined,
  t?: TranslationFn,
): string {
  const def = getPropertyTypeDefinition(propertyType);
  if (!def) return "";
  if (t) {
    const descKey = def.descriptionTranslationKey ?? `host_property_type_desc_${def.code.toLowerCase()}`;
    const translated = t(descKey);
    if (translated && translated !== descKey) return translated;
  }
  return def.description;
}

export function getListingTypeLabel(
  listingType: string | null | undefined,
  t?: TranslationFn,
): string {
  const canonical = canonicalizeListingTypeCode(listingType, "ENTIRE_PLACE");
  const def = LISTING_TYPE_MAP.get(canonical);
  if (t) {
    const keysToTry = [
      `host_listing_type_${canonical.toLowerCase()}`,
      ...(canonical === "ENTIRE_PLACE"
        ? ["host_place_type_entire_title", "listings_entire_place"]
        : canonical === "ROOM"
          ? ["listings_room", "host_type_private_room"]
          : ["host_place_type_shared_title", "listings_shared_room"]),
    ];
    for (const k of keysToTry) {
      const translated = t(k);
      if (translated && translated !== k) return translated;
    }
  }
  return def?.label ?? "Entire place";
}

export function getListingTypeDescription(
  listingType: string | null | undefined,
  t?: TranslationFn,
): string {
  const canonical = canonicalizeListingTypeCode(listingType, "ENTIRE_PLACE");
  const def = LISTING_TYPE_MAP.get(canonical);
  if (t) {
    const key =
      canonical === "ENTIRE_PLACE"
        ? "host_entire_place_desc"
        : canonical === "ROOM"
          ? "host_place_type_room_desc"
          : "host_place_type_shared_desc";
    const translated = t(key);
    if (translated && translated !== key) return translated;
  }
  return def?.description ?? "";
}

export function getTotalPropertyRoomsRangeLabel(
  range: string | null | undefined,
): string {
  const code = normalizeTotalPropertyRoomsRange(range);
  if (!code) return "";
  return ROOM_RANGE_MAP.get(code)?.label ?? "";
}

function indefiniteArticleForEnglish(noun: string): "a" | "an" {
  const lower = noun.trim().toLowerCase();
  if (!lower) return "a";
  if (/^(uni|use|eu)/.test(lower)) return "a";
  if (/^(hour|honest|heir|herb)/.test(lower)) return "an";
  return /^[aeiou]/.test(lower) ? "an" : "a";
}

/**
 * Shared formatter for human-readable classification headings across Client, Host, Admin & SEO.
 * Examples:
 * - "Entire rental unit"
 * - "Room in a villa"
 * - "Shared room in a hostel"
 * - "Entire guest house"
 * - "Room in a boutique hotel"
 */
export function formatListingClassificationLabel(input: {
  listingType?: string | null;
  propertyType?: string | null;
  placeCategory?: string | null;
  t?: TranslationFn;
}): string {
  const { t } = input;
  const rawProp = typeof input.propertyType === "string" ? input.propertyType.trim() : "";
  const propDef = getPropertyTypeDefinition(rawProp);
  const resolvedListingType = input.listingType ? resolveKnownListingTypeCode(input.listingType) : null;

  const propLabel = rawProp
    ? (propDef ? getPropertyTypeLabel(propDef.code, t) : getPropertyTypeLabel(rawProp, t))
    : input.placeCategory
      ? getPropertyCategoryLabel(input.placeCategory, t)
      : "";

  if (!propLabel) {
    return resolvedListingType ? getListingTypeLabel(resolvedListingType, t) : "Stay";
  }

  if (!resolvedListingType) {
    return propLabel;
  }

  // Lowercase the leading character of English phrases so "Entire Rental unit" -> "Entire rental unit"
  const lowerProp =
    propLabel.length > 0 && /^[A-Z]/.test(propLabel)
      ? propLabel[0].toLowerCase() + propLabel.slice(1)
      : propLabel;

  if (t) {
    const patternKey =
      resolvedListingType === "ENTIRE_PLACE"
        ? "listing_classification_entire"
        : resolvedListingType === "ROOM"
          ? "listing_classification_room"
          : "listing_classification_shared_room";
    const translatedPattern = t(patternKey, { propertyType: lowerProp });
    if (translatedPattern && translatedPattern !== patternKey && !translatedPattern.includes(patternKey)) {
      return translatedPattern;
    }
  }

  if (resolvedListingType === "ENTIRE_PLACE") {
    return `Entire ${lowerProp}`;
  }
  const article = indefiniteArticleForEnglish(lowerProp);
  if (resolvedListingType === "ROOM") {
    return `Room in ${article} ${lowerProp}`;
  }
  return `Shared room in ${article} ${lowerProp}`;
}

// ── Legacy Classification Mapping & Search Expansion ──────────────────────────

export interface LegacyClassificationResult {
  placeCategory: PropertyCategoryCode | null;
  propertyType: string | null;
  listingType: ListingTypeCode | null;
  classificationReviewRequired: boolean;
  notes?: string;
}

/**
 * Safely classifies legacy DB listing fields (`placeCategory`, `propertyType`, `listingType`).
 * Ambiguous or unknown legacy property types preserve their original value and flag
 * `classificationReviewRequired = true` instead of inventing an incorrect category.
 */
export function resolveLegacyListingClassification(input: {
  placeCategory?: string | null;
  propertyType?: string | null;
  listingType?: string | null;
}): LegacyClassificationResult {
  const rawCategory = input.placeCategory?.trim() || null;
  const rawPropertyType = input.propertyType?.trim() || null;
  const rawListingType = input.listingType?.trim() || null;

  const resolvedListingType = rawListingType
    ? resolveKnownListingTypeCode(rawListingType)
    : null;

  if (!rawPropertyType) {
    const resolvedCategory = resolvePropertyCategoryCode(rawCategory);
    return {
      placeCategory: resolvedCategory,
      propertyType: null,
      listingType: resolvedListingType,
      classificationReviewRequired: false,
      notes: resolvedCategory ? "Missing propertyType preserved cleanly for host completion" : undefined,
    };
  }

  const knownPropCode = resolveKnownPropertyTypeCode(rawPropertyType);
  if (!knownPropCode) {
    // Ambiguous / unsupported legacy value: preserve original text & mark for review
    return {
      placeCategory: resolvePropertyCategoryCode(rawCategory),
      propertyType: rawPropertyType,
      listingType: resolvedListingType,
      classificationReviewRequired: true,
      notes: `Ambiguous legacy propertyType "${rawPropertyType}" preserved for manual review.`,
    };
  }

  const typeDef = PROPERTY_TYPE_MAP.get(knownPropCode)!;
  const preferredCat = resolvePropertyCategoryCode(rawCategory);
  const resolvedCategory =
    preferredCat && typeDef.categories.includes(preferredCat)
      ? preferredCat
      : typeDef.categories[0];

  // Check if listingType violates compatibility rule on legacy row
  const allowedListing =
    typeDef.allowedListingTypesByCategory?.[resolvedCategory] ?? typeDef.allowedListingTypes;
  const listingMismatch = Boolean(resolvedListingType && !allowedListing.includes(resolvedListingType));

  return {
    placeCategory: resolvedCategory,
    propertyType: knownPropCode,
    listingType: resolvedListingType,
    classificationReviewRequired: listingMismatch,
    notes: listingMismatch
      ? `Legacy listingType "${resolvedListingType}" requires review for "${knownPropCode}".`
      : undefined,
  };
}

/**
 * Expands a search/filter term (category code, property type code, or human label)
 * into all legacy + canonical stored database values so search & filters match
 * both migrated and unmigrated rows without duplicates.
 */
export function expandPropertyTypeFilterTerms(rawTerm: string): {
  categoryCodes: PropertyCategoryCode[];
  propertyTypeValues: string[];
} {
  const trimmed = rawTerm.trim();
  if (!trimmed) return { categoryCodes: [], propertyTypeValues: [] };

  const propertyTypeValues = new Set<string>([trimmed]);
  const categoryCodes = new Set<PropertyCategoryCode>();

  // Check if term matches a property type
  const knownProp = resolveKnownPropertyTypeCode(trimmed);
  if (knownProp) {
    const def = PROPERTY_TYPE_MAP.get(knownProp);
    if (def) {
      propertyTypeValues.add(def.code);
      propertyTypeValues.add(def.label);
      def.aliases.forEach((a) => propertyTypeValues.add(a));
    }
  }

  // Check if term matches a primary category (e.g. HOUSE, FLAT / APARTMENT, SECONDARY_UNIT, BOUTIQUE_HOTEL)
  const catCode = resolvePropertyCategoryCode(trimmed);
  if (catCode) {
    categoryCodes.add(catCode);
    const catDef = CATEGORY_MAP.get(catCode);
    catDef?.aliases.forEach((a) => propertyTypeValues.add(a));
    for (const child of getPropertyTypesForCategory(catCode, { includeInactive: true })) {
      propertyTypeValues.add(child.code);
      propertyTypeValues.add(child.label);
      child.aliases.forEach((a) => propertyTypeValues.add(a));
    }
  }

  return {
    categoryCodes: [...categoryCodes],
    propertyTypeValues: [...propertyTypeValues],
  };
}

/** Public master metadata payload exposed by `/api/v1/property-classifications` and SSR props. */
export function getPropertyClassificationCatalog() {
  return {
    categories: PROPERTY_CATEGORIES,
    propertyTypes: MASTER_PROPERTY_TYPES.filter((pt) => pt.active),
    listingTypes: LISTING_TYPE_DEFINITIONS,
    totalPropertyRoomRanges: TOTAL_PROPERTY_ROOM_RANGES,
    propertySizeUnits: PROPERTY_SIZE_UNITS,
    categoryPropertyTypeOrder: CATEGORY_PROPERTY_TYPE_ORDER,
  };
}

