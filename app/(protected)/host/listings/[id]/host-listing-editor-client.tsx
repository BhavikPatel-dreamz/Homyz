"use client";
/* eslint-disable @typescript-eslint/no-explicit-any, react/no-unescaped-entities, react-hooks/set-state-in-effect -- legacy editor integration surface; narrowed incrementally outside E4. */

import { ModalOverlay } from "@/components/ui/modal-overlay";
import { CloseIcon } from "@/components/ui/close-icon";
import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { updateListingAction, deleteListingAction, publishListingAction, unpublishListingAction } from "@/actions/host/listings";
import { RealMap } from "@/components/ui/real-map";
import { Container } from "@/components/ui/container";
import { toast } from "@/components/ui/toast";
import { EditorSidebar } from "./components/EditorSidebar";
import { GuestsSafetyView } from "./components/GuestsSafetyView";
import { PropertyDetailsViews } from "./components/PropertyDetailsViews";
import { PricingAndBookingViews } from "./components/PricingAndBookingViews";
import { HostAndLocationViews } from "./components/HostAndLocationViews";
import { PhotoTourManager } from "./components/PhotoTourManager";
import { RemoveListingModal } from "./components/RemoveListingModal";
import { ListingStatusView, computeMissingRequirements, getListingDisplayState } from "./components/ListingStatusView";
import type { ListingAuditItem } from "@/app/(protected)/admin/listings/[id]/admin-listing-review-view";
import { isSaudiArabia } from "@/lib/location/address-countries";
import type { OrgStaysConfig } from "./components/AirbnbOrgStaysView";
import { useLanguage } from "@/lib/i18n/language-context";
import { SectionKey, sectionToSlug, slugToSection, type HostListingData } from "./section-helpers";
import {
  type GuestSafetyState,
  parseSafetyData,
  serializeSafetyData,
} from "./components/guest-safety-helpers";
import { normalizeAmenities, normalizeAmenityId } from "@/lib/constants/amenities";
import {
  canonicalCancellationPolicy,
  canonicalListingType,
  canonicalPropertyType,
  getAllowedListingTypes,
  inferCategoryForPropertyType,
  isCategoryPropertyTypeValid,
  isClassificationCombinationValid,
  normalizeAccessibilityFeatureDetails,
  normalizeAccessibilityFeatureIds,
  normalizeMostLikeSelection,
  normalizePropertySizeUnit,
  normalizeTotalPropertyRoomsRange,
  resolveClassificationFieldRules,
  resolveKnownListingTypeCode,
  resolveKnownPropertyTypeCode,
  resolvePropertyCategoryCode,
  type AccessibilityFeatureDetail,
} from "@/lib/constants/listing-enums";
import { normalizeSlug } from "@/lib/utils/slug";
import { clampWeekendPremium, computeWeekendPrice, deriveWeekendPremium } from "@/lib/utils/listing-pricing";
import { getCurrencyForCountry, resolvePropertyCurrency } from "@/lib/currency";
import {
  normalizePhotoRoomAssignments,
  type PhotoRoomAssignment,
} from "@/lib/listing/photo-room-assignments";

import { clearBookingQuote } from "@/lib/booking/quote-cache";

type ConfigurableDiscount = "weekly" | "monthly" | "last_minute" | "new_listing" | "early_bird" | "custom_promotion";

const DEFAULT_DISCOUNT_PERCENTAGES: Record<ConfigurableDiscount, number> = {
  new_listing: 20,
  last_minute: 15,
  weekly: 10,
  monthly: 25,
  early_bird: 10,
  custom_promotion: 15,
};

function getDiscountEntry(discounts: Record<string, unknown> | null | undefined, period: ConfigurableDiscount) {
  if (!discounts || typeof discounts !== "object") return undefined;
  if (period === "new_listing") return discounts.new_listing ?? discounts.newListing;
  if (period === "last_minute") return discounts.last_minute ?? discounts.lastMinute;
  if (period === "early_bird") return discounts.early_bird ?? discounts.earlyBird;
  if (period === "custom_promotion") return discounts.custom_promotion ?? discounts.customPromotion;
  return discounts[period];
}

function discountPercentage(discounts: Record<string, unknown> | null | undefined, period: ConfigurableDiscount): number {
  const entry = getDiscountEntry(discounts, period);
  if (entry === true) return DEFAULT_DISCOUNT_PERCENTAGES[period];
  if (typeof entry === "number" && Number.isFinite(entry) && entry > 0) return entry;
  if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) {
    const value = (entry as Record<string, unknown>).percentage;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return value;
    }
  }
  return DEFAULT_DISCOUNT_PERCENTAGES[period];
}

function isDiscountEnabled(discounts: Record<string, unknown> | null | undefined, period: ConfigurableDiscount): boolean {
  const entry = getDiscountEntry(discounts, period);
  if (entry === true) return true;
  if (typeof entry === "number" && Number.isFinite(entry) && entry > 0) return true;
  if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) {
    return (entry as Record<string, unknown>).enabled === true;
  }
  return false;
}

function getDiscountDaysBefore(discounts: Record<string, unknown> | null | undefined): number {
  const entry = getDiscountEntry(discounts, "last_minute");
  if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) {
    const val = (entry as Record<string, unknown>).daysBefore;
    if (typeof val === "number" && Number.isFinite(val) && val >= 1) return val;
  }
  return 2;
}

function getDiscountDaysInAdvance(discounts: Record<string, unknown> | null | undefined): number {
  const entry = getDiscountEntry(discounts, "early_bird");
  if (typeof entry === "object" && entry !== null && !Array.isArray(entry)) {
    const val = (entry as Record<string, unknown>).daysInAdvance;
    if (typeof val === "number" && Number.isFinite(val) && val >= 1) return val;
  }
  return 30;
}

export type { HostListingData };

// Regulations imports the licence, tax, guidebook and organization-stay
// workspaces. Keep that sizeable section bundle out of the initial editor
// route; it is only needed after the host opens one of those sections.
const HouseRulesAndArrivalViews = dynamic(() =>
  import("./components/HouseRulesAndArrivalViews").then((module) => module.HouseRulesAndArrivalViews),
);

// This is only rendered from the admin listing route. Keeping the moderation
// actions out of the host editor's initial graph prevents every host opening
// from compiling the entire admin workspace.
const AdminListingReviewView = dynamic(() =>
  import("@/app/(protected)/admin/listings/[id]/admin-listing-review-view").then((module) => module.AdminListingReviewView),
);

interface AccessibilityFeature {
  id: string;
  name: string;
  icon: string;
  description?: string;
  hasFeature: boolean;
}

const ARRIVAL_SECTIONS: SectionKey[] = [
  "arrival-guide",
  "check-in-out",
  "parking",
  "directions",
  "check-in-method",
  "wifi-details",
  "house-manual",
  "checkout-instructions",
  "check-out-instructions",
  "checkout",
  "check-out",
  "checkout-page",
  "check-out-page",
  "checkoutpage",
  "guidebooks",
  "guidebook",
  "interaction-preferences",
  "interactionpreferences",
];

const PREFERENCE_SECTIONS: SectionKey[] = [
  "listing-status",
  "listingstatus",
  "language",
  "languages",
  "guest-requirements",
  "guestrequirements",
  "local-laws",
  "locallaws",
  "regulations",
  "taxes",
  "homyz-stays",
  "homyzstays",
  "homyz-org-stays",
  "airbnb-org-stays",
  "airbnb-stays",
  "remove-listing",
  "removelisting",
];

type PreferenceDraft = {
  languageIds: string[];
  requireProfilePhoto: boolean;
  listingStatus: "listed" | "unlisted";
};

function preferenceDraftMatches(left: PreferenceDraft, right: PreferenceDraft) {
  return (
    left.requireProfilePhoto === right.requireProfilePhoto &&
    left.listingStatus === right.listingStatus &&
    left.languageIds.length === right.languageIds.length &&
    left.languageIds.every((languageId, index) => languageId === right.languageIds[index])
  );
}

export function HostListingEditorClient({
  listing: initialListing,
  initialSection,
  isLoading = false,
  initialGuidebooks,
  routeBase = "/host/listings",
  presentation = "host",
  adminCapabilities,
  initialAuditLogs = [],
  initialAuditLogTotal = 0,
  onReady,
}: {
  listing: HostListingData;
  initialSection?: SectionKey;
  isLoading?: boolean;
  initialGuidebooks?: any[];
  /** Allows the Admin route to reuse the full editor flow without host navigation. */
  routeBase?: string;
  /** Keeps editor structure while allowing an Admin workspace visual shell. */
  presentation?: "host" | "admin";
  adminCapabilities?: { canApprove: boolean; canSuspend: boolean; canEdit: boolean };
  initialAuditLogs?: ListingAuditItem[];
  initialAuditLogTotal?: number;
  /** Signals that the editor's client bundle has mounted successfully. */
  onReady?: () => void;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [listing, setListing] = useState<HostListingData>(initialListing);
  const [activeSection, setActiveSectionState] = useState<SectionKey>(initialSection || "propertyType");
  const [editorTab, setEditorTab] = useState<"space" | "arrival" | "preferences">(
    initialSection && PREFERENCE_SECTIONS.includes(initialSection)
      ? "preferences"
      : initialSection && ARRIVAL_SECTIONS.includes(initialSection)
        ? "arrival"
        : "space"
  );
  // Mobile navigation drawer state; starts closed so desktop renders the static sidebar immediately
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    // Delay the notification until after the first paint so the route-level
    // loading shell remains available while this large editor initializes.
    const frame = window.requestAnimationFrame(() => onReady?.());
    return () => window.cancelAnimationFrame(frame);
  }, [onReady]);

  useEffect(() => {
    if (presentation === "host" && !initialSection && window.matchMedia("(max-width: 767px)").matches) {
      setIsMobileSidebarOpen(true);
    }
  }, [initialSection, presentation]);

  const activeSectionRef = useRef(activeSection);
  const editorContentScrollRef = useRef<HTMLElement>(null);
  const requestSectionNavigationRef = useRef<(section: SectionKey, fromHistory?: boolean) => void>(() => {});
  const requestBrowserLeaveRef = useRef<(destination: string) => void>(() => {});

  const scrollEditorToTop = useCallback(() => {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const contentPane = editorContentScrollRef.current;
      if (contentPane && window.matchMedia("(min-width: 1024px)").matches) {
        contentPane.scrollTo({ top: 0, behavior: "auto" });
        return;
      }
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
  }, []);

  const isHouseRulesOrRegulationsSection =
    ARRIVAL_SECTIONS.includes(activeSection) ||
    [
      "language",
      "languages",
      "guest-requirements",
      "guestrequirements",
      "local-laws",
      "regulations",
      "taxes",
      "homyz-stays",
      "homyzstays",
      "homyz-org-stays",
      "airbnb-org-stays",
      "airbnb-stays",
    ].includes(activeSection);

  const applySectionNavigation = useCallback(
    (newSection: SectionKey, updateHistory = true) => {
      setActiveSectionState(newSection);
      if (PREFERENCE_SECTIONS.includes(newSection)) {
        setEditorTab("preferences");
      } else if (ARRIVAL_SECTIONS.includes(newSection)) {
        setEditorTab("arrival");
      } else {
        setEditorTab("space");
      }

      const slug = sectionToSlug(newSection);
      const targetPath = presentation === "admin"
        ? `${routeBase}/${listing.id}?section=${slug}`
        : `${routeBase}/${listing.id}/${slug}`;
      if (updateHistory && typeof window !== "undefined" && `${window.location.pathname}${window.location.search}` !== targetPath) {
        window.history.pushState(null, "", targetPath);
      }
      scrollEditorToTop();
    },
    [listing.id, presentation, routeBase, scrollEditorToTop]
  );

  useEffect(() => {
    // The editor becomes a desktop split layout at Tailwind's `lg` breakpoint.
    // Keep the navigation overlay in sync with that CSS boundary so it never
    // renders on top of the desktop sidebar at intermediate widths.
    const mobileQuery = window.matchMedia("(max-width: 1023px)");
    if (!mobileQuery.matches) setIsMobileSidebarOpen(false);

    const closeOnDesktop = () => {
      if (!mobileQuery.matches) setIsMobileSidebarOpen(false);
    };
    mobileQuery.addEventListener("change", closeOnDesktop);
    return () => mobileQuery.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const parts = window.location.pathname.split("/").filter(Boolean);
      if (parts.length >= 3 && parts[0] === "host" && parts[1] === "listings" && parts[2] === listing.id) {
        const slug = parts[3];
        const targetSec = slugToSection(slug);
        requestSectionNavigationRef.current(targetSec, true);
      } else {
        requestBrowserLeaveRef.current(window.location.href);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [listing.id]);

  // Editable Form States
  const [editTitle, setEditTitle] = useState(listing.title);
  const [editDescription, setEditDescription] = useState(listing.description);
  const [structuredDescription, setStructuredDescription] = useState<Record<string, string>>(() => {
    const value = (listing as any).descriptionSections ?? {};
    return {
      property: typeof value.property === "string" ? value.property : "",
      guestAccess: typeof value.guestAccess === "string" ? value.guestAccess : "",
      guestInteraction: typeof value.guestInteraction === "string" ? value.guestInteraction : "",
      otherDetails: typeof value.otherDetails === "string" ? value.otherDetails : "",
    };
  });
  const [editHostingType, setEditHostingType] = useState(listing.hostingType || "HOME");
  const [whichIsMostLike, setWhichIsMostLike] = useState<string>(() =>
    resolvePropertyCategoryCode(listing.placeCategory) ??
    inferCategoryForPropertyType(listing.propertyType, listing.placeCategory),
  );
  const [editPropertyType, setEditPropertyType] = useState<string>(() =>
    resolveKnownPropertyTypeCode(listing.propertyType) ?? canonicalPropertyType(listing.propertyType),
  );
  const [editListingType, setEditListingType] = useState<string>(() =>
    resolveKnownListingTypeCode(listing.listingType) ?? canonicalListingType(listing.listingType),
  );
  const [totalPropertyRoomsRange, setTotalPropertyRoomsRange] = useState<string>(
    () => normalizeTotalPropertyRoomsRange(listing.totalPropertyRoomsRange) ?? "",
  );
  const [buildingFloors, setBuildingFloors] = useState(listing.totalFloors ?? 1);
  const [listingFloor, setListingFloor] = useState(listing.listingFloor ?? 1);
  const [yearBuilt, setYearBuilt] = useState(listing.yearBuilt ? String(listing.yearBuilt) : "");
  const [propertySize, setPropertySize] = useState(listing.propertySize ? String(listing.propertySize) : "");
  const [propertySizeUnit, setPropertySizeUnit] = useState<string>(() =>
    normalizePropertySizeUnit(listing.propertySizeUnit, "SQM"),
  );
  const [privateEntrance, setPrivateEntrance] = useState(listing.privateEntrance ?? false);
  const [elevatorAvailable, setElevatorAvailable] = useState(listing.elevatorAvailable ?? false);

  const handleChangePlaceCategory = useCallback(
    (nextCategory: string) => {
      const normalizedCat = resolvePropertyCategoryCode(nextCategory) ?? nextCategory;
      setWhichIsMostLike(normalizedCat);
      if (isCategoryPropertyTypeValid(normalizedCat, editPropertyType)) {
        const nextAllowed = getAllowedListingTypes(normalizedCat, editPropertyType);
        if (!nextAllowed.some((lt) => lt.code === editListingType)) {
          setEditListingType("");
        }
        const rules = resolveClassificationFieldRules({
          placeCategory: normalizedCat,
          propertyType: editPropertyType,
          listingType: editListingType,
        });
        if (!rules.showsTotalPropertyRooms) {
          setTotalPropertyRoomsRange("");
        }
        return;
      }
      setEditPropertyType("");
      setEditListingType("");
      setTotalPropertyRoomsRange("");
    },
    [editListingType, editPropertyType],
  );

  const handleChangePropertyType = useCallback(
    (nextType: string) => {
      const normalizedType = resolveKnownPropertyTypeCode(nextType) ?? nextType;
      setEditPropertyType(normalizedType);
      const allowed = getAllowedListingTypes(whichIsMostLike, normalizedType);
      if (!allowed.some((lt) => lt.code === editListingType)) {
        setEditListingType("");
      }
      const rules = resolveClassificationFieldRules({
        placeCategory: whichIsMostLike,
        propertyType: normalizedType,
        listingType: editListingType,
      });
      if (!rules.showsTotalPropertyRooms) {
        setTotalPropertyRoomsRange("");
      }
      if (!rules.showFloorFields && rules.showBuildingFloors === false) {
        setListingFloor(1);
      }
    },
    [editListingType, whichIsMostLike],
  );

  const propertyTypeValidationError = React.useMemo(() => {
    const combo = isClassificationCombinationValid({
      placeCategory: whichIsMostLike,
      propertyType: editPropertyType,
      listingType: editListingType,
    });
    if (!combo.valid || !editListingType) {
      return combo.reason || "Complete Category, Property type, and Listing type.";
    }
    const rules = resolveClassificationFieldRules({
      placeCategory: whichIsMostLike,
      propertyType: editPropertyType,
      listingType: editListingType,
    });
    if (rules.requiresTotalPropertyRooms && !totalPropertyRoomsRange) {
      return "Select how many rooms the property has in total.";
    }
    if (rules.showFloorFields && rules.showBuildingFloors && Number(listingFloor) > Number(buildingFloors || 1)) {
      return "Listing floor cannot exceed total building floors.";
    }
    if (yearBuilt.trim()) {
      const yr = Number(yearBuilt);
      const currentYr = new Date().getFullYear();
      if (!Number.isInteger(yr) || yr < 1600 || yr > currentYr) {
        return `Year built must be between 1600 and ${currentYr}.`;
      }
    }
    if (propertySize.trim()) {
      const sz = Number(propertySize);
      if (!Number.isFinite(sz) || sz <= 0 || sz > 100000) {
        return "Property size must be a positive number.";
      }
    }
    return null;
  }, [
    whichIsMostLike,
    editPropertyType,
    editListingType,
    totalPropertyRoomsRange,
    listingFloor,
    buildingFloors,
    yearBuilt,
    propertySize,
  ]);

  const hasPropertyTypeChanges = React.useMemo(() => {
    const savedCategory =
      resolvePropertyCategoryCode(listing.placeCategory) ??
      inferCategoryForPropertyType(listing.propertyType, listing.placeCategory);
    const savedProp =
      resolveKnownPropertyTypeCode(listing.propertyType) ?? canonicalPropertyType(listing.propertyType);
    const savedList =
      resolveKnownListingTypeCode(listing.listingType) ?? canonicalListingType(listing.listingType);
    const savedRoomsRange = normalizeTotalPropertyRoomsRange(listing.totalPropertyRoomsRange) ?? "";
    const savedFloors = listing.totalFloors ?? 1;
    const savedFloor = listing.listingFloor ?? 1;
    const savedYear = listing.yearBuilt ? String(listing.yearBuilt) : "";
    const savedSize = listing.propertySize ? String(listing.propertySize) : "";
    const savedUnit = normalizePropertySizeUnit(listing.propertySizeUnit, "SQM");
    const savedEntrance = listing.privateEntrance ?? false;
    const savedElevator = listing.elevatorAvailable ?? false;

    return (
      whichIsMostLike !== savedCategory ||
      editPropertyType !== savedProp ||
      editListingType !== savedList ||
      totalPropertyRoomsRange !== savedRoomsRange ||
      buildingFloors !== savedFloors ||
      listingFloor !== savedFloor ||
      yearBuilt !== savedYear ||
      propertySize !== savedSize ||
      propertySizeUnit !== savedUnit ||
      privateEntrance !== savedEntrance ||
      elevatorAvailable !== savedElevator
    );
  }, [
    listing.placeCategory,
    listing.propertyType,
    listing.listingType,
    listing.totalPropertyRoomsRange,
    listing.totalFloors,
    listing.listingFloor,
    listing.yearBuilt,
    listing.propertySize,
    listing.propertySizeUnit,
    listing.privateEntrance,
    listing.elevatorAvailable,
    whichIsMostLike,
    editPropertyType,
    editListingType,
    totalPropertyRoomsRange,
    buildingFloors,
    listingFloor,
    yearBuilt,
    propertySize,
    propertySizeUnit,
    privateEntrance,
    elevatorAvailable,
  ]);

  const [editAddress, setEditAddress] = useState(listing.address || "");
  const [editApartment, setEditApartment] = useState(listing.apartment || "");
  const [neighborhoodDescription, setNeighborhoodDescription] = useState<string>(() => {
    const value = (listing as any).neighborhoodDescription;
    return typeof value === "string" ? value : "";
  });
  const [gettingAround, setGettingAround] = useState<string>(() => {
    const value = (listing as any).gettingAround;
    return typeof value === "string" ? value : "";
  });
  const [scenicViews, setScenicViews] = useState<Record<string, boolean>>(() => {
    const viewSet = new Set((Array.isArray((listing as any).views) ? (listing as any).views : []) as string[]);
    const map: Record<string, boolean> = {};
    [
      "bay_view",
      "marina_view",
      "beach_view",
      "mountain_view",
      "canal_view",
      "ocean_view",
      "city_skyline_view",
      "park_view",
      "courtyard_view",
      "pool_view",
      "desert_view",
      "resort_view",
      "garden_view",
      "river_view",
      "golf_course_view",
      "sea_view",
      "harbor_view",
      "valley_view",
      "lake_view",
      "vineyard_view",
    ].forEach((key) => {
      map[key] = viewSet.has(key);
    });
    return map;
  });
  const [editCity, setEditCity] = useState(listing.city || "");
  const [editDistrict, setEditDistrict] = useState(listing.district || "");
  const [editPostalCode, setEditPostalCode] = useState(listing.postalCode || "");
  const [editCountry, setEditCountry] = useState(listing.country || "Saudi Arabia");
  const [showExactLocation, setShowExactLocation] = useState(Boolean(listing.showExactLocation ?? true));
  const [latitude, setLatitude] = useState<number | null>(listing.latitude ?? null);
  const [longitude, setLongitude] = useState<number | null>(listing.longitude ?? null);
  const [locationResolutionError, setLocationResolutionError] = useState<string | null>(null);
  const [locationIsResolving, setLocationIsResolving] = useState(false);

  const [editGuests, setEditGuests] = useState(listing.guests || 2);
  const [editBedrooms, setEditBedrooms] = useState(listing.bedrooms || 1);
  const [editBeds, setEditBeds] = useState(listing.beds || 1);
  const [editBathrooms, setEditBathrooms] = useState(listing.bathrooms || 1);
  const [fullBathrooms, setFullBathrooms] = useState(listing.fullBathrooms ?? listing.bathrooms ?? 1);
  const [halfBathrooms, setHalfBathrooms] = useState(listing.halfBathrooms ?? 0);
  const [privateBathrooms, setPrivateBathrooms] = useState(listing.privateBathrooms ?? listing.bathrooms ?? 1);
  const [sharedBathrooms, setSharedBathrooms] = useState(listing.sharedBathrooms ?? 0);
  const [rooms, setRooms] = useState<any[]>(
    Array.isArray(listing.rooms) && listing.rooms.length > 0
      ? (listing.rooms as any[])
      : [{ id: "room_1", name: "Bedroom 1", type: "BEDROOM", beds: [{ type: "QUEEN", count: 1 }] }]
  );

  // Arrival guide & parking fields
  const [checkInMethod, setCheckInMethod] = useState(listing.checkInMethod || "SMART_LOCK");
  const [checkInStart, setCheckInStart] = useState(listing.checkInStart || "15:00");
  const [checkInEnd, setCheckInEnd] = useState(listing.checkInEnd || "22:00");
  const [checkOutTime, setCheckOutTime] = useState(listing.checkOutTime || "11:00");
  const [wifiNetwork, setWifiNetwork] = useState(listing.wifiNetwork || "");
  const [wifiPassword, setWifiPassword] = useState(listing.wifiPassword || "");
  const [houseManual, setHouseManual] = useState(listing.houseManual || "");
  const [directions, setDirections] = useState<string>(listing.directions || "");
  const [checkInInstructions, setCheckInInstructions] = useState<string>(listing.checkInInstructions || "");
  const [checkOutInstructions, setCheckOutInstructions] = useState<string>(listing.checkOutInstructions || "");
  const [doorCode, setDoorCode] = useState<string>(listing.doorCode || "");
  const [lockboxCode, setLockboxCode] = useState<string>(listing.lockboxCode || "");

  // Parking State
  const [parkingAvailable, setParkingAvailable] = useState<boolean>(listing.parkingAvailable ?? false);
  const [parkingType, setParkingType] = useState<string>(listing.parkingType || "FREE");
  const [parkingSpaces, setParkingSpaces] = useState<number>(listing.parkingSpaces ?? 1);
  const [parkingReservation, setParkingReservation] = useState<boolean>(listing.parkingReservation ?? false);
  const [parkingInstructions, setParkingInstructions] = useState<string>(listing.parkingInstructions || "");

  // Pricing & Discounts
  const listingCurrency = resolvePropertyCurrency({
    currency: listing.currency,
    country: editCountry || listing.country,
  });
  const [editPrice, setEditPrice] = useState(((listing.weekdayBasePrice ?? listing.price) || 0) / 100);
  const [smartPricing, setSmartPricing] = useState(Boolean(listing.smartPricing ?? false));
  const [smartPricingMinPrice, setSmartPricingMinPrice] = useState(() => {
    const value = listing.smartPricingMinPrice ?? Math.max(0, Math.round((listing.price || 0) * 0.9));
    return value / 100;
  });
  const [smartPricingMaxPrice, setSmartPricingMaxPrice] = useState(() => {
    const value = listing.smartPricingMaxPrice ?? Math.max(0, Math.round((listing.price || 0) * 1.1));
    return value / 100;
  });
  const [weekendPremium, setWeekendPremium] = useState(() => {
    const premiumFromListing = listing.weekendPremium ?? deriveWeekendPremium(listing.price, listing.weekendPrice ?? null);
    return clampWeekendPremium(premiumFromListing);
  });
  const [weekendPrice, setWeekendPrice] = useState(() => {
    const baseCents = Math.round((listing.price || 0) * 100);
    const derived = computeWeekendPrice(baseCents, weekendPremium);
    return (listing.weekendPrice ?? derived) / 100;
  });
  useEffect(() => {
    const nextWeekendPrice = computeWeekendPrice(Math.round(editPrice * 100), weekendPremium) / 100;
    setWeekendPrice(nextWeekendPrice);
  }, [editPrice, weekendPremium]);
  const [weeklyDiscount, setWeeklyDiscount] = useState(() => discountPercentage(listing.discounts, "weekly"));
  const [weeklyEnabled, setWeeklyEnabled] = useState(() => isDiscountEnabled(listing.discounts, "weekly"));
  const [monthlyDiscount, setMonthlyDiscount] = useState(() => discountPercentage(listing.discounts, "monthly"));
  const [monthlyEnabled, setMonthlyEnabled] = useState(() => isDiscountEnabled(listing.discounts, "monthly"));
  const [lastMinuteDiscount, setLastMinuteDiscount] = useState(() => discountPercentage(listing.discounts, "last_minute"));
  const [lastMinuteEnabled, setLastMinuteEnabled] = useState(() => isDiscountEnabled(listing.discounts, "last_minute"));
  const [lastMinuteDaysBefore, setLastMinuteDaysBefore] = useState(() => getDiscountDaysBefore(listing.discounts));
  const [newListingDiscount, setNewListingDiscount] = useState(() => discountPercentage(listing.discounts, "new_listing"));
  const [newListingEnabled, setNewListingEnabled] = useState(() => isDiscountEnabled(listing.discounts, "new_listing"));
  const [earlyBirdDiscount, setEarlyBirdDiscount] = useState(() => discountPercentage(listing.discounts, "early_bird"));
  const [earlyBirdEnabled, setEarlyBirdEnabled] = useState(() => isDiscountEnabled(listing.discounts, "early_bird"));
  const [earlyBirdDaysInAdvance, setEarlyBirdDaysInAdvance] = useState(() => getDiscountDaysInAdvance(listing.discounts));
  const [customPromoDiscount, setCustomPromoDiscount] = useState(() => discountPercentage(listing.discounts, "custom_promotion"));
  const [customPromoEnabled, setCustomPromoEnabled] = useState(() => isDiscountEnabled(listing.discounts, "custom_promotion"));
  const [cleaningFee, setCleaningFee] = useState(() => ((listing.cleaningFee || 0) / 100));

  const handleDiscardPricing = useCallback(() => {
    setEditPrice(((listing.weekdayBasePrice ?? listing.price) || 0) / 100);
    setSmartPricing(Boolean(listing.smartPricing ?? false));
    setSmartPricingMinPrice((listing.smartPricingMinPrice ?? Math.max(0, Math.round((listing.price || 0) * 0.9))) / 100);
    setSmartPricingMaxPrice((listing.smartPricingMaxPrice ?? Math.max(0, Math.round((listing.price || 0) * 1.1))) / 100);
    const premium = clampWeekendPremium(listing.weekendPremium ?? deriveWeekendPremium(listing.price, listing.weekendPrice ?? null));
    setWeekendPremium(premium);
    setWeekendPrice((listing.weekendPrice ?? computeWeekendPrice(Math.round((listing.price || 0) * 100), premium)) / 100);
    setWeeklyDiscount(discountPercentage(listing.discounts, "weekly"));
    setWeeklyEnabled(isDiscountEnabled(listing.discounts, "weekly"));
    setMonthlyDiscount(discountPercentage(listing.discounts, "monthly"));
    setMonthlyEnabled(isDiscountEnabled(listing.discounts, "monthly"));
    setLastMinuteDiscount(discountPercentage(listing.discounts, "last_minute"));
    setLastMinuteEnabled(isDiscountEnabled(listing.discounts, "last_minute"));
    setLastMinuteDaysBefore(getDiscountDaysBefore(listing.discounts));
    setNewListingDiscount(discountPercentage(listing.discounts, "new_listing"));
    setNewListingEnabled(isDiscountEnabled(listing.discounts, "new_listing"));
    setEarlyBirdDiscount(discountPercentage(listing.discounts, "early_bird"));
    setEarlyBirdEnabled(isDiscountEnabled(listing.discounts, "early_bird"));
    setEarlyBirdDaysInAdvance(getDiscountDaysInAdvance(listing.discounts));
    setCustomPromoDiscount(discountPercentage(listing.discounts, "custom_promotion"));
    setCustomPromoEnabled(isDiscountEnabled(listing.discounts, "custom_promotion"));
    setCleaningFee((listing.cleaningFee || 0) / 100);
  }, [listing]);

  // Availability
  const [minNights, setMinNights] = useState(listing.minNights || 1);
  const [maxNights, setMaxNights] = useState(listing.maxNights || 365);
  const [advanceNotice, setAdvanceNotice] = useState(listing.advanceNotice || "Same day");
  const [sameDayCutoff, setSameDayCutoff] = useState(listing.sameDayCutoff || "12:00 AM");
  const [allowSameDayRequests, setAllowSameDayRequests] = useState(listing.allowSameDayRequests ?? true);

  // Photos & Amenities
  const [editPhotos, setEditPhotos] = useState<string[]>(listing.photos || []);
  const [editPhotoRoomAssignments, setEditPhotoRoomAssignments] = useState<PhotoRoomAssignment[]>(() =>
    normalizePhotoRoomAssignments(listing.photoRoomAssignments, listing.photos || []),
  );
  const handlePhotoTourChange = useCallback((nextPhotos: string[]) => {
    setEditPhotos(nextPhotos);
    setEditPhotoRoomAssignments((current) => normalizePhotoRoomAssignments(current, nextPhotos));
  }, []);
  const [editAmenities, setEditAmenities] = useState<string[]>(() => normalizeAmenities(listing.amenities || []));
  const [selectedLanguageIds, setSelectedLanguageIds] = useState<string[]>(() =>
    Array.isArray(listing.languages)
      ? listing.languages.filter((language) => typeof language === "string" && language.trim().length > 0)
      : []
  );

  // Accessibility State (Matches Figma Screenshots #1 & #2)
  const [accessibilityFeatures, setAccessibilityFeatures] = useState<string[]>(() =>
    normalizeAccessibilityFeatureIds(listing.accessibilityFeatures || [])
  );
  const [accessibilityDetails, setAccessibilityDetails] = useState<AccessibilityFeatureDetail[]>(() =>
    normalizeAccessibilityFeatureDetails(listing.accessibilityDetails || [])
  );
  const [expandedAccessibility, setExpandedAccessibility] = useState<string | null>("disabled_parking");

  // Accordion open state for Description view
  const [openDescAccordion, setOpenDescAccordion] = useState<string | null>("description");
  const [editPropertyDetails, setEditPropertyDetails] = useState(structuredDescription.property);
  const [editGuestAccess, setEditGuestAccess] = useState(structuredDescription.guestAccess);
  const [editGuestInteraction, setEditGuestInteraction] = useState(structuredDescription.guestInteraction);
  const [editOtherDetails, setEditOtherDetails] = useState(structuredDescription.otherDetails);
  const [isEditingAmenities, setIsEditingAmenities] = useState(false);

  // Location Accordion & Sub-sections state
  const [openLocationAccordion, setOpenLocationAccordion] = useState<string | null>("sharing");
  const [addressPrivacyForCancellation, setAddressPrivacyForCancellation] = useState(false);
  const [locationFeatures, setLocationFeatures] = useState<string[]>(listing.locationFeatures || []);
  const [coHosts, setCoHosts] = useState<NonNullable<HostListingData["coHosts"]>>(listing.coHosts || []);

  const initialRules = Array.isArray(listing.houseRules) ? listing.houseRules : [];
  const normalizedListingAmenities = (listing.amenities || []).map(normalizeAmenityId);

  // Booking Settings State (Matches Figma Screenshots 1 & 2)
  const [bookingMethod, setBookingMethod] = useState<"instant" | "approve">(
    listing.bookingApprovalMode === "MANUAL" || listing.bookingApprovalMode === "FIRST_THREE" || listing.instantBook === false
      ? "approve"
      : "instant"
  );
  const [customBookingMessage, setCustomBookingMessage] = useState(listing.bookingMessage || "");
  const [customBookingMessageDraft, setCustomBookingMessageDraft] = useState(listing.bookingMessage || "");
  const [requireProfilePhoto, setRequireProfilePhoto] = useState(listing.requireProfilePhoto ?? false);
  const [requireGoodTrackRecord, setRequireGoodTrackRecord] = useState(listing.requireGoodTrackRecord ?? false);
  const [isTurnOffInstantBookModalOpen, setIsTurnOffInstantBookModalOpen] = useState(false);
  const [pendingInstantBookMethod, setPendingInstantBookMethod] = useState<"approve">("approve");
  const [isCustomMessageModalOpen, setIsCustomMessageModalOpen] = useState(false);
  const [listingStatusSetting, setListingStatusSetting] = useState<"listed" | "unlisted">(
    listing.published && listing.status === "ACTIVE" && !listing.isPaused ? "listed" : "unlisted"
  );
  const [savedPreferenceDraft, setSavedPreferenceDraft] = useState<PreferenceDraft>(() => ({
    languageIds: [...selectedLanguageIds],
    requireProfilePhoto,
    listingStatus: listingStatusSetting,
  }));
  const [hasExternalPreferenceDraft, setHasExternalPreferenceDraft] = useState(false);

  const currentPreferenceDraft: PreferenceDraft = {
    languageIds: [...selectedLanguageIds],
    requireProfilePhoto,
    listingStatus: listingStatusSetting,
  };
  const hasUnsavedPreferenceChanges =
    !preferenceDraftMatches(currentPreferenceDraft, savedPreferenceDraft) || hasExternalPreferenceDraft;

  const restoreSavedPreferenceDraft = useCallback(() => {
    setSelectedLanguageIds(savedPreferenceDraft.languageIds);
    setRequireProfilePhoto(savedPreferenceDraft.requireProfilePhoto);
    setListingStatusSetting(savedPreferenceDraft.listingStatus);
    setHasExternalPreferenceDraft(false);
  }, [savedPreferenceDraft, setHasExternalPreferenceDraft, setListingStatusSetting, setRequireProfilePhoto, setSelectedLanguageIds]);

  const markPreferenceDraftSaved = useCallback((next?: Partial<PreferenceDraft>) => {
    setSavedPreferenceDraft({
      languageIds: next?.languageIds ?? [...selectedLanguageIds],
      requireProfilePhoto: next?.requireProfilePhoto ?? requireProfilePhoto,
      listingStatus: next?.listingStatus ?? listingStatusSetting,
    });
    setHasExternalPreferenceDraft(false);
  }, [listingStatusSetting, requireProfilePhoto, selectedLanguageIds, setHasExternalPreferenceDraft, setSavedPreferenceDraft]);

  // House Rules State (Structured & Real Database Backed)
  const [petsAllowed, setPetsAllowed] = useState<boolean | null>(() => {
    if (listing.petsAllowed !== null && listing.petsAllowed !== undefined) return listing.petsAllowed;
    if (initialRules.some((r) => /no pets/i.test(r))) return false;
    if (initialRules.some((r) => /pets allowed/i.test(r))) return true;
    return null;
  });
  const [maxPetsAllowedToggle, setMaxPetsAllowedToggle] = useState<boolean | null>(null);
  const [maxPetsCount, setMaxPetsCount] = useState<number>(listing.maxPets ?? 1);
  const [petRestrictions, setPetRestrictions] = useState<string>(listing.petRestrictions || "");
  const [dogsAllowed, setDogsAllowed] = useState<boolean>(listing.dogsAllowed ?? true);
  const [catsAllowed, setCatsAllowed] = useState<boolean>(listing.catsAllowed ?? true);
  const [petFee, setPetFee] = useState<number | string>(() => {
    if (listing.petFee !== null && listing.petFee !== undefined) {
      return listing.petFee / 100;
    }
    return "";
  });

  const [eventsAllowed, setEventsAllowed] = useState<boolean | null>(() => {
    if (listing.eventsAllowed !== null && listing.eventsAllowed !== undefined) return listing.eventsAllowed;
    if (initialRules.some((r) => /no (wild )?parties|no events/i.test(r))) return false;
    if (initialRules.some((r) => /events allowed/i.test(r))) return true;
    return true;
  });
  const [smokingAllowed, setSmokingAllowed] = useState<boolean | null>(() => {
    if (listing.smokingAllowed !== null && listing.smokingAllowed !== undefined) return listing.smokingAllowed;
    if (initialRules.some((r) => /no smoking/i.test(r))) return false;
    if (initialRules.some((r) => /smoking allowed/i.test(r))) return true;
    return false;
  });
  const [smokingLocation, setSmokingLocation] = useState<string>(listing.smokingLocation || "OUTSIDE_ONLY");
  const [quietHoursToggle, setQuietHoursToggle] = useState<boolean | null>(() => {
    if (listing.quietHours !== null && listing.quietHours !== undefined) return listing.quietHours;
    return initialRules.some((r) => /quiet hours/i.test(r));
  });
  const [quietHoursStart, setQuietHoursStart] = useState<string>(listing.quietHoursStart || "11:00 pm");
  const [quietHoursEnd, setQuietHoursEnd] = useState<string>(listing.quietHoursEnd || "7:00 am");
  const [commercialFilmingAllowed, setCommercialFilmingAllowed] = useState<boolean | null>(() => {
    if (listing.photographyAllowed !== null && listing.photographyAllowed !== undefined) return listing.photographyAllowed;
    if (initialRules.some((r) => /no commercial filming/i.test(r))) return false;
    if (initialRules.some((r) => /commercial filming allowed/i.test(r))) return true;
    return false;
  });
  const [maxGuestsCount, setMaxGuestsCount] = useState<number>(listing.guests || 1);
  const [additionalHouseRules, setAdditionalHouseRules] = useState<string>(() => {
    if (listing.additionalRules) return listing.additionalRules;
    const knownPattern = /pets|smoking|parties|events|quiet hours|commercial filming/i;
    const customs = initialRules.filter((r) => !knownPattern.test(r));
    return customs.join("\n");
  });
  const [isEditingAdditionalRulesModalOpen, setIsEditingAdditionalRulesModalOpen] = useState<boolean>(false);

  // Guests Safety & Cancellation Policy State (Matches Figma Screenshot 100%)
  const [carbonMonoxideAlarm, setCarbonMonoxideAlarm] = useState<boolean>(
    normalizedListingAmenities.includes("carbon_monoxide_alarm")
  );
  const [smokeAlarm, setSmokeAlarm] = useState<boolean>(
    normalizedListingAmenities.includes("smoke_alarm")
  );
  const [firstAidKit, setFirstAidKit] = useState<boolean>(
    normalizedListingAmenities.includes("first_aid_kit")
  );
  const [fireExtinguisher, setFireExtinguisher] = useState<boolean>(
    normalizedListingAmenities.includes("fire_extinguisher")
  );
  const [cancellationPolicy, setCancellationPolicy] = useState<string>(() =>
    canonicalCancellationPolicy(listing.cancellationPolicy)
  );
  const [longTermCancellationPolicy, setLongTermCancellationPolicy] = useState<"FIRM" | "STRICT">(
    listing.longTermCancellationPolicy === "STRICT" ? "STRICT" : "FIRM"
  );
  const [customSlug, setCustomSlug] = useState<string>(listing.customSlug || "");

  const [isSafetyConsiderationsModalOpen, setIsSafetyConsiderationsModalOpen] = useState(false);
  const [isSafetyDevicesModalOpen, setIsSafetyDevicesModalOpen] = useState(false);
  const [isPropertyInfoModalOpen, setIsPropertyInfoModalOpen] = useState(false);

  const [safetyConsiderations, setSafetyConsiderations] = useState<string[]>(() =>
    Array.isArray(listing.safetyHazards) ? listing.safetyHazards.filter(Boolean).map(String) : []
  );
  const [propertyInfoDetails, setPropertyInfoDetails] = useState<string[]>([]);
  const [guestSafetyState, setGuestSafetyState] = useState<GuestSafetyState>(() => parseSafetyData(listing));

  const missingRequirements = computeMissingRequirements(listing);
  const isSaudi = isSaudiArabia(listing.country);
  const listingDisplayState = getListingDisplayState(
    listing.status,
    listing.published,
    missingRequirements.length,
    listing.country
  );

  const arrivalGuideCompletedCount = [
    Boolean(checkInStart && checkOutTime),
    Boolean(directions && directions.trim().length > 0),
    Boolean(checkInMethod && checkInMethod.trim().length > 0),
    Boolean(wifiNetwork && wifiNetwork.trim().length > 0),
    Boolean(houseManual && houseManual.trim().length > 0),
    Boolean(checkOutInstructions && checkOutInstructions.trim().length > 0),
    Boolean((initialGuidebooks?.length ?? 0) > 0),
    Boolean(editGuestInteraction && editGuestInteraction.trim().length > 0),
  ].filter(Boolean).length;

  const [isSaving, setIsSaving] = useState(false);
  const [isUnsavedChangesDialogOpen, setIsUnsavedChangesDialogOpen] = useState(false);
  const pendingNavigationRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  const completeSectionNavigation = useCallback((newSection: SectionKey, updateHistory = true) => {
    applySectionNavigation(newSection, updateHistory);
  }, [applySectionNavigation]);

  const requestSectionNavigation = useCallback((newSection: SectionKey, fromHistory = false) => {
    if (newSection === activeSectionRef.current) {
      scrollEditorToTop();
      return;
    }

    const leave = () => {
      restoreSavedPreferenceDraft();
      completeSectionNavigation(newSection, !fromHistory);
    };

    if (!hasUnsavedPreferenceChanges) {
      completeSectionNavigation(newSection, !fromHistory);
      return;
    }

    if (fromHistory && typeof window !== "undefined") {
      const currentPath = presentation === "admin"
        ? `${routeBase}/${listing.id}?section=${sectionToSlug(activeSectionRef.current)}`
        : `${routeBase}/${listing.id}/${sectionToSlug(activeSectionRef.current)}`;
      if (`${window.location.pathname}${window.location.search}` !== currentPath) window.history.pushState(null, "", currentPath);
    }

    pendingNavigationRef.current = leave;
    setIsUnsavedChangesDialogOpen(true);
  }, [completeSectionNavigation, hasUnsavedPreferenceChanges, listing.id, presentation, restoreSavedPreferenceDraft, routeBase, scrollEditorToTop]);

  const requestBrowserLeave = useCallback((destination: string) => {
    if (!hasUnsavedPreferenceChanges || typeof window === "undefined") return;

    const currentPath = presentation === "admin"
      ? `${routeBase}/${listing.id}?section=${sectionToSlug(activeSectionRef.current)}`
      : `${routeBase}/${listing.id}/${sectionToSlug(activeSectionRef.current)}`;
    if (`${window.location.pathname}${window.location.search}` !== currentPath) window.history.pushState(null, "", currentPath);
    pendingNavigationRef.current = () => {
      restoreSavedPreferenceDraft();
      window.location.assign(destination);
    };
    setIsUnsavedChangesDialogOpen(true);
  }, [hasUnsavedPreferenceChanges, listing.id, presentation, restoreSavedPreferenceDraft, routeBase]);

  useEffect(() => {
    requestSectionNavigationRef.current = requestSectionNavigation;
  }, [requestSectionNavigation]);

  // A retained `[id]` layout can receive a new child route without remounting
  // this editor. Keep the visible panel in sync with that route while leaving
  // the loaded sidebar and listing state in place.
  useEffect(() => {
    if (initialSection && initialSection !== activeSectionRef.current) {
      requestSectionNavigationRef.current(initialSection, true);
    }
  }, [initialSection]);

  useEffect(() => {
    requestBrowserLeaveRef.current = requestBrowserLeave;
  }, [requestBrowserLeave]);

  const setActiveSection = useCallback((newSection: SectionKey) => {
    requestSectionNavigation(newSection);
  }, [requestSectionNavigation]);

  const setMobileEditorSection = useCallback((newSection: SectionKey) => {
    if (newSection === activeSectionRef.current) {
      setIsMobileSidebarOpen(false);
      scrollEditorToTop();
      return;
    }

    if (hasUnsavedPreferenceChanges) {
      pendingNavigationRef.current = () => {
        restoreSavedPreferenceDraft();
        completeSectionNavigation(newSection);
        setIsMobileSidebarOpen(false);
      };
      setIsUnsavedChangesDialogOpen(true);
      return;
    }

    completeSectionNavigation(newSection);
    setIsMobileSidebarOpen(false);
  }, [completeSectionNavigation, hasUnsavedPreferenceChanges, restoreSavedPreferenceDraft, scrollEditorToTop]);

  const cancelPreferenceChanges = useCallback((targetSection: SectionKey) => {
    restoreSavedPreferenceDraft();
    completeSectionNavigation(targetSection);
  }, [completeSectionNavigation, restoreSavedPreferenceDraft]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedPreferenceChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedPreferenceChanges]);

  useEffect(() => {
    const handleDocumentNavigation = (event: MouseEvent) => {
      if (
        !hasUnsavedPreferenceChanges ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;

      event.preventDefault();
      pendingNavigationRef.current = () => {
        restoreSavedPreferenceDraft();
        router.push(`${destination.pathname}${destination.search}${destination.hash}`);
      };
      setIsUnsavedChangesDialogOpen(true);
    };

    document.addEventListener("click", handleDocumentNavigation, true);
    return () => document.removeEventListener("click", handleDocumentNavigation, true);
  }, [hasUnsavedPreferenceChanges, restoreSavedPreferenceDraft, router]);

  const setFeedbackMsg = useCallback((msg: { type: "success" | "error"; text: string } | null) => {
    if (!msg) return;
    if (msg.type === "success") {
      toast.success(msg.text);
    } else {
      toast.error(msg.text);
    }
  }, []);

  async function handleSaveSafetyState(newState: GuestSafetyState) {
    setIsSaving(true);
    setFeedbackMsg(null);
    try {
      const serialized = serializeSafetyData({
        devices: newState.devices,
        propertyInfo: newState.propertyInfo,
        considerations: newState.considerations,
        currentAmenities: editAmenities,
      });
      const payload = {
        safetyDisclosures: serialized.safetyDisclosures,
        safetyEquipment: serialized.safetyEquipment,
        safetyHazards: serialized.safetyHazards,
        amenities: serialized.amenities,
      };
      const res = await updateListingAction(listing.id, payload);
      setIsSaving(false);
      if (res.ok && res.data) {
        setListing((prev) => ({
          ...prev,
          safetyDisclosures: serialized.safetyDisclosures,
          safetyEquipment: serialized.safetyEquipment,
          safetyHazards: serialized.safetyHazards,
          amenities: serialized.amenities,
        }));
        setEditAmenities(serialized.amenities);
        setSmokeAlarm(newState.devices.smokeAlarm === true);
        setCarbonMonoxideAlarm(newState.devices.carbonMonoxideAlarm === true);
        setSafetyConsiderations(serialized.safetyHazards);
        setGuestSafetyState(newState);
        setFeedbackMsg({ type: "success", text: "Guest safety saved successfully!" });
      } else {
        setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to save guest safety." });
      }
    } catch (err: any) {
      setIsSaving(false);
      setFeedbackMsg({ type: "error", text: "Error saving guest safety: " + err.message });
    }
  }

  // Save changes handler
  async function handleSaveSection(
    sectionToSave: SectionKey,
    sectionSubtype?: "property" | "access" | "interaction" | "other",
    overrides?: Record<string, any>
  ) {
    setIsSaving(true);
    setFeedbackMsg(null);

    let payload: Record<string, any> = {};

    if (sectionToSave === "title") {
      payload = { title: editTitle };
    } else if (sectionToSave === "description") {
      if (sectionSubtype === "property") {
        const nextSections = {
          ...(listing as any).descriptionSections ?? {},
          property: editPropertyDetails,
        };
        payload = { descriptionSections: nextSections };
      } else if (sectionSubtype === "access") {
        const nextSections = {
          ...(listing as any).descriptionSections ?? {},
          guestAccess: editGuestAccess,
        };
        payload = { descriptionSections: nextSections };
      } else if (sectionSubtype === "interaction") {
        const nextSections = {
          ...(listing as any).descriptionSections ?? {},
          guestInteraction: editGuestInteraction,
        };
        payload = { descriptionSections: nextSections };
      } else if (sectionSubtype === "other") {
        const nextSections = {
          ...(listing as any).descriptionSections ?? {},
          otherDetails: editOtherDetails,
        };
        payload = { descriptionSections: nextSections };
      } else {
        payload = { description: editDescription };
      }
    } else if (sectionToSave === "propertyType") {
      if (propertyTypeValidationError) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: propertyTypeValidationError });
        return;
      }
      const categoryValue = normalizeMostLikeSelection(whichIsMostLike);
      const propertyTypeValue = canonicalPropertyType(editPropertyType);
      const listingTypeValue = canonicalListingType(editListingType);
      const rules = resolveClassificationFieldRules({
        placeCategory: categoryValue,
        propertyType: propertyTypeValue,
        listingType: listingTypeValue,
      });

      const parsedSize = propertySize.trim() ? Number(propertySize) : null;
      const parsedYear = yearBuilt.trim() ? parseInt(yearBuilt, 10) : null;

      payload = {
        hostingType: editHostingType,
        placeCategory: categoryValue,
        propertyType: propertyTypeValue,
        listingType: listingTypeValue,
        totalPropertyRoomsRange: rules.showsTotalPropertyRooms
          ? (totalPropertyRoomsRange || null)
          : null,
        propertySize: parsedSize,
        propertySizeUnit: normalizePropertySizeUnit(propertySizeUnit, "SQM"),
        listingFloor: rules.showFloorFields ? Number(listingFloor) : null,
        totalFloors: rules.showBuildingFloors ? (Number(buildingFloors) || null) : null,
        yearBuilt: parsedYear,
        elevatorAvailable: rules.showFloorFields ? elevatorAvailable : null,
        privateEntrance: rules.supportsPrivateEntrance ? privateEntrance : null,
      };
    } else if (sectionToSave === "guests" || sectionToSave === "sleeping-arrangements") {
      payload = {
        guests: editGuests,
        bedrooms: editBedrooms,
        beds: editBeds,
        bathrooms: editBathrooms,
        fullBathrooms,
        halfBathrooms,
        privateBathrooms,
        sharedBathrooms,
        rooms,
      };
    } else if (sectionToSave === "pricing") {
      if (!editPrice || editPrice <= 0) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: "Base price must be greater than zero." });
        return;
      }
      const parsedCleaningFee = Math.max(0, Math.round(Number(cleaningFee || 0) * 100));
      const manualPricing = !smartPricing;
      const nextDiscounts = {
        ...(typeof listing.discounts === "object" && listing.discounts ? listing.discounts : {}),
        ...(manualPricing ? {
          new_listing: {
            enabled: newListingEnabled,
            percentage: Math.max(1, Math.min(100, Number(newListingDiscount) || 20)),
          },
          last_minute: {
            enabled: lastMinuteEnabled,
            percentage: Math.max(1, Math.min(100, Number(lastMinuteDiscount) || 15)),
            daysBefore: Math.max(1, Math.min(14, Number(lastMinuteDaysBefore) || 2)),
          },
          weekly: {
            enabled: weeklyEnabled,
            percentage: Math.max(1, Math.min(100, Number(weeklyDiscount) || 10)),
          },
          monthly: {
            enabled: monthlyEnabled,
            percentage: Math.max(1, Math.min(100, Number(monthlyDiscount) || 25)),
          },
          early_bird: {
            enabled: earlyBirdEnabled,
            percentage: Math.max(1, Math.min(100, Number(earlyBirdDiscount) || 10)),
            daysInAdvance: Math.max(1, Math.min(365, Number(earlyBirdDaysInAdvance) || 30)),
          },
          custom_promotion: {
            ...(((listing.discounts as any)?.custom_promotion || {}) as Record<string, any>),
            enabled: customPromoEnabled,
            percentage: Math.max(1, Math.min(100, Number(customPromoDiscount) || 15)),
          },
        } : {}),
      };
      payload = {
        price: Math.round(editPrice * 100),
        weekdayBasePrice: Math.round(editPrice * 100),
        cleaningFee: parsedCleaningFee,
        smartPricing,
        smartPricingMinPrice: smartPricing ? Math.round(Number(smartPricingMinPrice || 0) * 100) : listing.smartPricingMinPrice ?? null,
        smartPricingMaxPrice: smartPricing ? Math.round(Number(smartPricingMaxPrice || 0) * 100) : listing.smartPricingMaxPrice ?? null,
        ...(manualPricing ? {
          weekendPrice: computeWeekendPrice(Math.round(editPrice * 100), weekendPremium),
          weekendPremium: clampWeekendPremium(weekendPremium),
          discounts: nextDiscounts,
        } : {}),
      };
    } else if (sectionToSave === "availability") {
      const min = Number(minNights);
      const max = Number(maxNights);
      if (!min || min < 1) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: "Minimum stay must be at least 1 night." });
        return;
      }
      if (!max || max < 1) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: "Maximum stay must be at least 1 night." });
        return;
      }
      if (max < min) {
        setIsSaving(false);
        setFeedbackMsg({
          type: "error",
          text: `Maximum stay (${max} nights) cannot be less than minimum stay (${min} nights).`,
        });
        return;
      }
      payload = {
        minNights: min,
        maxNights: max,
        advanceNotice,
        sameDayCutoff,
        allowSameDayRequests,
      };
    } else if (sectionToSave === "photos") {
      // Photo Tour operations always pass their exact changed field(s) as an
      // override. Never submit the entire photo/room snapshot here: React
      // state can be stale while an upload or another section save is pending.
      payload = {};
    } else if (sectionToSave === "amenities" || sectionToSave === "add-amenities") {
      payload = { amenities: normalizeAmenities(editAmenities) };
    } else if (sectionToSave === "location") {
      if (latitude === null || longitude === null || locationResolutionError || locationIsResolving) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: locationResolutionError || "Choose a precise location on the map before saving." });
        return;
      }
      const selectedViews = Object.entries(scenicViews)
        .filter(([, isEnabled]) => Boolean(isEnabled))
        .map(([key]) => key.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""));
      payload = {
        address: editAddress,
        apartment: editApartment || null,
        shortAddress: [editAddress, editCity].filter(Boolean).join(", ") || null,
        locationSearch: [editAddress, editDistrict, editCity, editCountry].filter(Boolean).join(", ") || null,
        neighborhoodDescription,
        gettingAround,
        city: editCity,
        district: editDistrict,
        postalCode: editPostalCode,
        country: editCountry,
        latitude,
        longitude,
        showExactLocation,
        views: selectedViews,
        locationFeatures: [...new Set(locationFeatures)],
      };
    } else if (sectionToSave === "language" || sectionToSave === "languages") {
      payload = {
        languages: [...new Set(selectedLanguageIds.map((language) => String(language).trim()).filter(Boolean))].slice(0, 20),
      };
    } else if (sectionToSave === "guest-requirements") {
      payload = { requireProfilePhoto };
    } else if (sectionToSave === "parking") {
      payload = {
        parkingAvailable,
        parkingType: parkingAvailable ? parkingType : null,
        parkingSpaces: parkingAvailable ? Number(parkingSpaces) : null,
        parkingReservation: parkingAvailable ? parkingReservation : null,
        parkingInstructions,
      };
    } else if (sectionToSave === "directions") {
      payload = { directions };
    } else if (sectionToSave === "wifi-details") {
      payload = { wifiNetwork, wifiPassword };
    } else if (sectionToSave === "house-manual") {
      payload = { houseManual };
    } else if (sectionToSave === "check-in-method") {
      payload = {
        checkInMethod,
        checkInInstructions,
        doorCode: doorCode || null,
        lockboxCode: lockboxCode || null,
      };
    } else if (
      sectionToSave === "checkout-instructions" ||
      sectionToSave === "check-out-instructions" ||
      sectionToSave === "checkout" ||
      sectionToSave === "check-out" ||
      sectionToSave === "checkout-page" ||
      sectionToSave === "check-out-page" ||
      sectionToSave === "checkoutpage"
    ) {
      payload = {
        checkOutInstructions,
      };
    } else if (sectionToSave === "arrival-guide" || sectionToSave === "check-in-out") {
      payload = {
        checkInMethod,
        checkInStart,
        checkInEnd,
        checkOutTime,
        directions,
        parkingInstructions,
        checkInInstructions,
        checkOutInstructions,
        houseManual,
        wifiNetwork,
        wifiPassword,
        doorCode: doorCode || null,
        lockboxCode: lockboxCode || null,
      };
    } else if (sectionToSave === "booking-settings") {
      payload = {
        instantBook: bookingMethod === "instant",
        bookingMessage: customBookingMessage.trim() || null,
        requireGoodTrackRecord,
        bookingApprovalMode: bookingMethod === "instant" ? "INSTANT" : "MANUAL",
      };
    } else if (sectionToSave === "house-rules") {
      const rules: string[] = [];
      if (petsAllowed === true) {
        rules.push(maxPetsCount > 1 ? `Pets allowed (up to ${maxPetsCount})` : "Pets allowed");
      } else if (petsAllowed === false) {
        rules.push("No pets");
      }

      if (eventsAllowed === true) {
        rules.push("Events allowed");
      } else if (eventsAllowed === false) {
        rules.push("No events or parties");
      }

      if (smokingAllowed === true) {
        rules.push(`Smoking allowed (${smokingLocation.toLowerCase().replace(/_/g, " ")})`);
      } else if (smokingAllowed === false) {
        rules.push("No smoking inside property");
      }

      if (quietHoursToggle === true) {
        rules.push(`Quiet hours between ${quietHoursStart} - ${quietHoursEnd}`);
      }

      if (commercialFilmingAllowed === true) {
        rules.push("Commercial filming allowed");
      } else if (commercialFilmingAllowed === false) {
        rules.push("No commercial filming");
      }

      if (additionalHouseRules && additionalHouseRules.trim()) {
        const customLines = additionalHouseRules.split("\n").map((l) => l.trim()).filter(Boolean);
        rules.push(...customLines);
      }

      const parsedPetFee =
        petsAllowed && petFee !== "" && petFee !== null && !isNaN(Number(petFee))
          ? Math.round(Number(petFee) * 100)
          : null;

      payload = {
        houseRules: rules,
        guests: Math.max(1, Number(maxGuestsCount) || 1),
        petsAllowed,
        maxPets: petsAllowed ? Number(maxPetsCount) : null,
        petFee: parsedPetFee,
        petRestrictions: petsAllowed ? petRestrictions : null,
        dogsAllowed: petsAllowed ? dogsAllowed : null,
        catsAllowed: petsAllowed ? catsAllowed : null,
        smokingAllowed,
        smokingLocation: smokingAllowed ? smokingLocation : null,
        eventsAllowed,
        photographyAllowed: commercialFilmingAllowed,
        quietHours: quietHoursToggle,
        quietHoursStart: quietHoursToggle ? quietHoursStart : null,
        quietHoursEnd: quietHoursToggle ? quietHoursEnd : null,
        additionalRules: additionalHouseRules,
        checkInStart,
        checkInEnd,
        checkOutTime,
      };
    } else if (sectionToSave === "guests-safety" || sectionToSave === "safety-equipment") {
      const serialized = serializeSafetyData({
        devices: guestSafetyState.devices,
        propertyInfo: guestSafetyState.propertyInfo,
        considerations: guestSafetyState.considerations,
        currentAmenities: editAmenities,
      });

      payload = {
        safetyDisclosures: serialized.safetyDisclosures,
        safetyEquipment: serialized.safetyEquipment,
        safetyHazards: serialized.safetyHazards,
        amenities: serialized.amenities,
      };
      setEditAmenities(serialized.amenities);
      setSmokeAlarm(guestSafetyState.devices.smokeAlarm === true);
      setCarbonMonoxideAlarm(guestSafetyState.devices.carbonMonoxideAlarm === true);
      setSafetyConsiderations(serialized.safetyHazards);
    } else if (sectionToSave === "accessibility") {
      const selectedFeatures = normalizeAccessibilityFeatureIds(accessibilityFeatures);
      const details = normalizeAccessibilityFeatureDetails(accessibilityDetails)
        .filter((detail) => selectedFeatures.includes(detail.featureId) && detail.photos.length > 0);
      payload = {
        accessibilityFeatures: selectedFeatures,
        accessibilityDetails: details,
      };
    } else if (sectionToSave === "cancellation-policy") {
      payload = {
        cancellationPolicy: canonicalCancellationPolicy(cancellationPolicy),
        longTermCancellationPolicy,
      };
    } else if (sectionToSave === "custom-link") {
      const normalized = normalizeSlug(customSlug);
      payload = {
        customSlug: normalized || null,
      };
    } else if (sectionToSave === "listing-status" || sectionToSave === "listingstatus") {
      try {
        if (listingStatusSetting === "listed") {
          const res = await publishListingAction(listing.id);
          setIsSaving(false);
          if (res.ok && res.data) {
            if (res.data.published || isSaudiArabia(listing.country)) {
              setListing((prev) => ({
                ...prev,
                published: true,
                status: "ACTIVE",
                isPaused: false,
              }));
              setListingStatusSetting("listed");
              markPreferenceDraftSaved({ listingStatus: "listed" });
              setFeedbackMsg({ type: "success", text: "Listing published successfully! Your property is now live." });
            } else {
              setListing((prev) => ({
                ...prev,
                published: false,
                status: "PENDING_REVIEW",
                isPaused: false,
              }));
              setListingStatusSetting("unlisted");
              markPreferenceDraftSaved({ listingStatus: "unlisted" });
              setFeedbackMsg({ type: "success", text: "Listing submitted for Admin approval. It will go live after approval." });
            }
          } else {
            setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to publish listing. Please verify all required listing fields." });
          }
        } else {
          const res = await unpublishListingAction(listing.id);
          setIsSaving(false);
          if (res.ok && res.data) {
            setListing((prev) => ({ ...prev, published: false, status: "DRAFT" }));
            setListingStatusSetting("unlisted");
            markPreferenceDraftSaved({ listingStatus: "unlisted" });
            setFeedbackMsg({ type: "success", text: "Listing unpublished successfully." });
          } else {
            setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to unpublish listing." });
          }
        }
      } catch (err: any) {
        setIsSaving(false);
        setFeedbackMsg({ type: "error", text: "Error saving listing status: " + err.message });
      }
      return;
    } else {
      setIsSaving(false);
      setFeedbackMsg({ type: "error", text: "This setting is not available yet." });
      return;
    }

    // Apply explicit overrides (used by inner components to pass freshly typed values)
    if (overrides && typeof overrides === "object") {
      payload = { ...payload, ...overrides };
    }

    try {
      const res = await updateListingAction(listing.id, payload);
      setIsSaving(false);
      if (res.ok && res.data) {
        clearBookingQuote(listing.id);
        setListing((prev) => ({ ...prev, ...payload }));
        if (PREFERENCE_SECTIONS.includes(sectionToSave)) {
          markPreferenceDraftSaved();
        }
        if (payload.guests !== undefined) {
          setEditGuests(payload.guests);
          setMaxGuestsCount(payload.guests);
        }
        if (payload.rooms !== undefined) {
          setRooms((res.data as any)?.rooms ?? payload.rooms);
        }
        if (payload.photos !== undefined) {
          setEditPhotos((res.data as any)?.photos ?? payload.photos);
        }
        if (payload.photoRoomAssignments !== undefined) {
          setEditPhotoRoomAssignments((res.data as any)?.photoRoomAssignments ?? payload.photoRoomAssignments);
        }
        if (payload.smartPricing !== undefined) {
          setSmartPricing(Boolean((res.data as any).smartPricing ?? payload.smartPricing));
        }
        if (payload.smartPricingMinPrice !== undefined) {
          setSmartPricingMinPrice((Number((res.data as any).smartPricingMinPrice ?? payload.smartPricingMinPrice ?? 0)) / 100);
        }
        if (payload.smartPricingMaxPrice !== undefined) {
          setSmartPricingMaxPrice((Number((res.data as any).smartPricingMaxPrice ?? payload.smartPricingMaxPrice ?? 0)) / 100);
        }
        if (payload.cleaningFee !== undefined) {
          setCleaningFee((Number((res.data as any).cleaningFee ?? payload.cleaningFee ?? 0)) / 100);
        }
        if (payload.amenities !== undefined) {
          const freshAmenities = normalizeAmenities((res.data as any).amenities || payload.amenities);
          setEditAmenities(freshAmenities);
        }
        if (payload.descriptionSections) {
          setStructuredDescription({
            property: payload.descriptionSections.property ?? editPropertyDetails,
            guestAccess: payload.descriptionSections.guestAccess ?? editGuestAccess,
            guestInteraction: payload.descriptionSections.guestInteraction ?? editGuestInteraction,
            otherDetails: payload.descriptionSections.otherDetails ?? editOtherDetails,
          });
        }
        if (payload.neighborhoodDescription !== undefined) {
          setNeighborhoodDescription(payload.neighborhoodDescription ?? "");
        }
        if (payload.gettingAround !== undefined) {
          setGettingAround(payload.gettingAround ?? "");
        }
        if (payload.customSlug !== undefined) {
          setCustomSlug(payload.customSlug || "");
        }
        if (payload.apartment !== undefined) {
          setEditApartment(payload.apartment ?? "");
        }
        if (payload.minNights !== undefined) {
          setMinNights(payload.minNights);
        }
        if (payload.maxNights !== undefined) {
          setMaxNights(payload.maxNights);
        }
        if (payload.advanceNotice !== undefined) {
          setAdvanceNotice(payload.advanceNotice);
        }
        if (payload.sameDayCutoff !== undefined) {
          setSameDayCutoff(payload.sameDayCutoff);
        }
        if (payload.allowSameDayRequests !== undefined) {
          setAllowSameDayRequests(payload.allowSameDayRequests);
        }
        if (payload.directions !== undefined) {
          setDirections(payload.directions || "");
        }
        setFeedbackMsg({ type: "success", text: "Changes saved successfully!" });
      } else {
        const fieldErrors = (res as any).fieldErrors;
        const detailedError = fieldErrors
          ? Object.entries(fieldErrors).map(([field, msg]) => `${field}: ${msg}`).join(", ")
          : (res as any).error || "Failed to update section.";
        setFeedbackMsg({ type: "error", text: detailedError });
      }
    } catch (err: any) {
      setIsSaving(false);
      setFeedbackMsg({ type: "error", text: "Error saving: " + err.message });
    }
  }

  async function saveBookingSettings(next: {
    bookingMethod: "instant" | "approve";
    requireGoodTrackRecord: boolean;
    bookingMessage?: string;
  }) {
    if (isSaving) return false;

    const nextMessage = next.bookingMessage ?? customBookingMessage;
    const previous = { bookingMethod, requireGoodTrackRecord, bookingMessage: customBookingMessage };
    const bookingApprovalMode: NonNullable<HostListingData["bookingApprovalMode"]> = next.bookingMethod === "instant"
      ? "INSTANT"
      : "MANUAL";
    const payload = {
      instantBook: next.bookingMethod === "instant",
      requireGoodTrackRecord: next.requireGoodTrackRecord,
      bookingApprovalMode,
      bookingMessage: nextMessage.trim() || null,
    };

    setBookingMethod(next.bookingMethod);
    setRequireGoodTrackRecord(next.requireGoodTrackRecord);
    setCustomBookingMessage(nextMessage);
    setIsSaving(true);
    setFeedbackMsg(null);

    try {
      const res = await updateListingAction(listing.id, payload);
      if (res.ok && res.data) {
        setListing((current) => ({ ...current, ...payload }));
        setFeedbackMsg({ type: "success", text: "Booking settings saved." });
        return true;
      } else {
        setBookingMethod(previous.bookingMethod);
        setRequireGoodTrackRecord(previous.requireGoodTrackRecord);
        setCustomBookingMessage(previous.bookingMessage);
        setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to save booking settings." });
        return false;
      }
    } catch (error: any) {
      setBookingMethod(previous.bookingMethod);
      setRequireGoodTrackRecord(previous.requireGoodTrackRecord);
      setCustomBookingMessage(previous.bookingMessage);
      setFeedbackMsg({ type: "error", text: `Error saving booking settings: ${error.message}` });
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  function requestInstantBookOff(bookingMethod: "approve") {
    setPendingInstantBookMethod(bookingMethod);
    setIsTurnOffInstantBookModalOpen(true);
  }

  const handleSaveOrgStays = async (orgConfig: OrgStaysConfig) => {
    setIsSaving(true);
    try {
      const nextDiscounts = {
        ...(typeof listing.discounts === "object" && listing.discounts ? listing.discounts : {}),
        orgStays: orgConfig,
      };
      const res = await updateListingAction(listing.id, { discounts: nextDiscounts });
      if (res.ok) {
        setListing((prev) => ({
          ...prev,
          discounts: nextDiscounts,
        }));
        setFeedbackMsg({ type: "success", text: "Homyz.org stays preferences saved successfully!" });
      } else {
        const message = (res as any).error || "Failed to save preferences.";
        setFeedbackMsg({ type: "error", text: message });
        throw new Error(message);
      }
    } catch (err: any) {
      console.error("Failed to save Airbnb.org stays preferences:", err);
      setFeedbackMsg({ type: "error", text: err?.message || "Failed to save preferences." });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  async function handleSaveCancellationPolicy(data: {
    cancellationPolicy: string;
    longTermCancellationPolicy: "FIRM" | "STRICT";
    nonRefundable?: boolean;
    nonRefundablePercentage?: number | null;
  }) {
    setIsSaving(true);
    setFeedbackMsg(null);
    try {
      const existingNonRefundable = (typeof listing.discounts === "object" && listing.discounts)
        ? (listing.discounts as any).non_refundable
        : undefined;
      const currentPercentage = typeof existingNonRefundable === "object" && existingNonRefundable?.percentage !== undefined
        ? existingNonRefundable.percentage
        : (listing.nonRefundableDiscountPercentage || 10);
      const targetPercentage = typeof data.nonRefundablePercentage === "number"
        ? data.nonRefundablePercentage
        : currentPercentage;

      const nextDiscounts = {
        ...(typeof listing.discounts === "object" && listing.discounts ? listing.discounts : {}),
        ...(data.nonRefundable !== undefined ? {
          non_refundable: {
            enabled: data.nonRefundable,
            percentage: targetPercentage,
          },
        } : {}),
      };
      const payload = {
        cancellationPolicy: canonicalCancellationPolicy(data.cancellationPolicy),
        longTermCancellationPolicy: data.longTermCancellationPolicy,
        discounts: nextDiscounts,
      };
      const res = await updateListingAction(listing.id, payload);
      setIsSaving(false);
      if (res.ok && res.data) {
        setListing((prev) => ({
          ...prev,
          cancellationPolicy: payload.cancellationPolicy,
          longTermCancellationPolicy: payload.longTermCancellationPolicy,
          discounts: nextDiscounts,
          nonRefundableDiscountPercentage: targetPercentage,
        }));
        setCancellationPolicy(payload.cancellationPolicy);
        setLongTermCancellationPolicy(payload.longTermCancellationPolicy);
        setFeedbackMsg({ type: "success", text: "Cancellation policy saved successfully!" });
        return true;
      } else {
        setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to save cancellation policy." });
        return false;
      }
    } catch (err: any) {
      setIsSaving(false);
      setFeedbackMsg({ type: "error", text: "Error saving cancellation policy: " + err.message });
      return false;
    }
  }

  const [isRemoveListingModalOpen, setIsRemoveListingModalOpen] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDeleteListing() {
    setIsDeleting(true);
    const res = await deleteListingAction(listing.id);
    setIsDeleting(false);
    if (res.ok) {
      router.push(routeBase);
    } else {
      setFeedbackMsg({ type: "error", text: (res as any).error || "Failed to delete listing." });
      setShowDeleteModal(false);
    }
  }

  return (
    <div
      suppressHydrationWarning
      className={`flex min-h-screen min-w-0 flex-col overflow-x-clip bg-white pb-12 font-sans text-[#1F1F1F] selection:bg-[#FCDF9C] selection:text-[#1F1F1F] lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:pb-0 ${presentation === "admin" ? "admin-listing-editor" : ""}`}
    >
      <div className="flex justify-end px-8 sm:pt-10 pt-5 lg:hidden">
        <button
          type="button"
          aria-label={t("host_editor_open_aria", "Open listing editor")}
          onClick={() => setIsMobileSidebarOpen(true)}
          className="flex h-8 w-8 items-center justify-center text-[#1F1F1F]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="sm:h-7 sm:w-7 h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
            <path d="m5 5 14 14M19 5 5 19" />
          </svg>
        </button>
      </div>

      {/* 3. MAIN EDITOR CONTENT AREA (2-Column Split Layout) */}
      <Container className={presentation === "admin" ? "max-w-full !px-0" : "lg:-mt-3 lg:flex-1 lg:min-h-0 lg:overflow-hidden"}>
        <div className={`flex-1 grid grid-cols-1 gap-8 sm:py-10 py-6 lg:py-0 ${presentation === "admin" ? "lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)] lg:h-[calc(100vh-6.5rem)] lg:gap-6 lg:overflow-hidden xl:gap-8" : "lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[440px_minmax(0,1fr)] lg:grid-rows-1 lg:h-full lg:min-h-0 lg:gap-8 lg:overflow-hidden xl:gap-10"}`}>
          {/* ============================================================ */}
          {/* LEFT COLUMN: MAIN SECTION EDITOR PANEL */}
          {/* ============================================================ */}
          <main ref={editorContentScrollRef} className={`flex min-w-0 flex-col space-y-6 pb-12 lg:col-span-1 lg:pb-12 ${presentation === "admin" ? "admin-editor-content lg:order-2 lg:pt-0 lg:h-full lg:max-h-full lg:overflow-y-auto lg:pl-3 custom-scrollbar" : "lg:order-2 lg:pt-10 lg:h-full lg:max-h-full lg:overflow-y-auto lg:overscroll-contain lg:pl-4 custom-scrollbar"}`}>
            {/* Mobile/Tablet Arrival Guide Progress Banner */}
            {/* {editorTab === "arrival" && (
              <div className="block lg:hidden rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#1F1F1F]">{t("host_editor_arrival_guide_progress", "Arrival Guide Progress")}</span>
                  <button
                    type="button"
                    onClick={() => setIsMobileSidebarOpen(true)}
                    className="text-xs font-medium text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 cursor-pointer"
                  >
                    {t("host_editor_completed_view_all", { count: arrivalGuideCompletedCount })}
                  </button>
                </div>
                <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${(arrivalGuideCompletedCount / 8) * 100}%` }}
                  />
                </div>
              </div>
            )} */}

            {/* Persistent Status Indicator Banner across all edit sections */}
            {activeSection !== "listing-status" && activeSection !== "listingstatus" && (
              <div className="hidden space-y-3">
                {listingDisplayState === "PENDING_APPROVAL" && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs animate-in fade-in">
                    <div className="flex items-start gap-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse mt-1 shrink-0" />
                      <div>
                        <div className="font-medium text-amber-950 text-sm flex items-center gap-2">
                          <span>{t("host_editor_status_pending", "Listing Status: Pending Admin Approval")}</span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 uppercase">{t("host_editor_under_review", "Under Review")}</span>
                        </div>
                        <p className="text-amber-900 mt-1 leading-relaxed">
                          {t("host_editor_pending_approval_desc", "This listing has already been submitted for approval. You can continue reviewing your listing details, but the property will not become publicly available until the admin approves it.")}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("listing-status")}
                      className="shrink-0 px-4 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100/60 font-medium text-amber-950 transition-all cursor-pointer text-xs"
                    >
                      {t("host_editor_view_status_link", "View Status →")}
                    </button>
                  </div>
                )}

                {listingDisplayState === "REJECTED" && (
                  <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs animate-in fade-in">
                    <div className="flex items-start gap-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 shrink-0" />
                      <div>
                        <div className="font-medium text-rose-950 text-sm flex items-center gap-2">
                          <span>{t("host_editor_status_changes_req", "Listing Status: Changes Required")}</span>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 uppercase">{t("host_editor_action_needed", "Action Needed")}</span>
                        </div>
                        <p className="text-rose-900 mt-1 leading-relaxed line-clamp-2">
                          {t("host_editor_rejected_prefix", "The admin requested updates before this listing can be approved:")}{" "}
                          <span className="font-medium">{listing.rejectionReason || t("host_editor_rejected_fallback", "Please review feedback and update details.")}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("listing-status")}
                      className="shrink-0 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium transition-all cursor-pointer text-xs"
                    >
                      {t("host_editor_view_feedback_resubmit", "View Feedback & Resubmit →")}
                    </button>
                  </div>
                )}

                {listingDisplayState === "PUBLISHED" && (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-700 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <span className="font-medium">{t("host_editor_status_published_live_banner", "Listing Status: Published (Live)")}</span>
                      <span className="text-emerald-700 font-normal hidden sm:inline">{t("host_editor_status_published_sub", "— Guests can find and book your property")}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("listing-status")}
                      className="font-medium text-emerald-800 hover:underline cursor-pointer"
                    >
                      {t("host_editor_manage_status_link", "Manage Status →")}
                    </button>
                  </div>
                )}

     
                {listingDisplayState === "DRAFT" && (
                  <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-700 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-zinc-400" />
                      <span className="font-medium">{t("host_editor_status_draft_banner", "Listing Status: Draft (Incomplete)")}</span>
                      <span className="text-[#727272] font-normal hidden sm:inline">
                        {missingRequirements.length === 1
                          ? t("host_editor_required_section_one", { count: missingRequirements.length }, `— ${missingRequirements.length} required section remaining`)
                          : t("host_editor_required_section_many", { count: missingRequirements.length }, `— ${missingRequirements.length} required sections remaining`)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("listing-status")}
                      className="font-medium text-[#1F1F1F] hover:underline cursor-pointer"
                    >
                      {t("host_editor_view_checklist_link", "View Checklist →")}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeSection === "photos" && (
              <PhotoTourManager
                listingId={listing.id}
                photos={editPhotos}
                photoRoomAssignments={editPhotoRoomAssignments}
                onChange={handlePhotoTourChange}
                onChangeRoomAssignments={setEditPhotoRoomAssignments}
                rooms={rooms}
                onChangeRooms={setRooms}
                onSave={(overrides) => handleSaveSection("photos", undefined, overrides)}
                isSaving={isSaving}
                isLoading={isLoading}
                onBack={() => setActiveSection("sleeping-arrangements")}
                setActiveSection={setActiveSection}
                presentation={presentation}
              />
            )}

            {presentation === "admin" && activeSection === "admin-review" && (
              <AdminListingReviewView
                listing={listing}
                missingRequirements={missingRequirements}
                auditLogs={initialAuditLogs}
                auditTotal={initialAuditLogTotal}
                canApprove={adminCapabilities?.canApprove ?? false}
                canSuspend={adminCapabilities?.canSuspend ?? false}
                canEdit={adminCapabilities?.canEdit ?? false}
                onNavigate={(section) => setActiveSection(section as SectionKey)}
                onListingChange={(change) => setListing((current) => ({ ...current, ...change }))}
              />
            )}

            {presentation === "admin" && activeSection === "audit-history" && (
              <AdminListingReviewView
                listing={listing}
                missingRequirements={missingRequirements}
                auditLogs={initialAuditLogs}
                auditTotal={initialAuditLogTotal}
                auditOnly
                canApprove={false}
                canSuspend={false}
                canEdit={false}
                onNavigate={(section) => setActiveSection(section as SectionKey)}
                onListingChange={() => undefined}
              />
            )}

            <PropertyDetailsViews
              presentation={presentation}
              activeSection={activeSection}
              setActiveSection={setActiveSection}
              feedbackMsg={null}
              isSaving={isSaving}
              isLoading={isLoading}
              handleSaveSection={handleSaveSection}
              editDescription={editDescription}
              setEditDescription={setEditDescription}
              editPropertyDetails={editPropertyDetails}
              setEditPropertyDetails={setEditPropertyDetails}
              editAccessDetails={editGuestAccess}
              setEditAccessDetails={setEditGuestAccess}
              interactionDetails={editGuestInteraction}
              setInteractionDetails={setEditGuestInteraction}
              otherDetails={editOtherDetails}
              setOtherDetails={setEditOtherDetails}
              openDescAccordion={openDescAccordion}
              setOpenDescAccordion={setOpenDescAccordion}
              editTitle={editTitle}
              setEditTitle={setEditTitle}
              whichIsMostLike={whichIsMostLike}
              setWhichIsMostLike={setWhichIsMostLike}
              editPropertyType={editPropertyType}
              setEditPropertyType={setEditPropertyType}
              editListingType={editListingType}
              setEditListingType={setEditListingType}
              totalPropertyRoomsRange={totalPropertyRoomsRange}
              setTotalPropertyRoomsRange={setTotalPropertyRoomsRange}
              onChangePlaceCategory={handleChangePlaceCategory}
              onChangePropertyType={handleChangePropertyType}
              propertyTypeValidationError={propertyTypeValidationError}
              hasPropertyTypeChanges={hasPropertyTypeChanges}
              buildingFloors={buildingFloors}
              setBuildingFloors={setBuildingFloors}
              listingFloor={listingFloor}
              setListingFloor={setListingFloor}
              yearBuilt={yearBuilt}
              setYearBuilt={setYearBuilt}
              propertySize={propertySize}
              setPropertySize={setPropertySize}
              propertySizeUnit={propertySizeUnit}
              setPropertySizeUnit={setPropertySizeUnit}
              editGuests={editGuests}
              setEditGuests={setEditGuests}
              editBedrooms={editBedrooms}
              setEditBedrooms={setEditBedrooms}
              editBeds={editBeds}
              setEditBeds={setEditBeds}
              editBathrooms={editBathrooms}
              setEditBathrooms={setEditBathrooms}
              fullBathrooms={fullBathrooms}
              setFullBathrooms={setFullBathrooms}
              halfBathrooms={halfBathrooms}
              setHalfBathrooms={setHalfBathrooms}
              privateBathrooms={privateBathrooms}
              setPrivateBathrooms={setPrivateBathrooms}
              sharedBathrooms={sharedBathrooms}
              setSharedBathrooms={setSharedBathrooms}
              privateEntrance={privateEntrance}
              setPrivateEntrance={setPrivateEntrance}
              elevatorAvailable={elevatorAvailable}
              setElevatorAvailable={setElevatorAvailable}
              rooms={rooms}
              setRooms={setRooms}
              editAmenities={editAmenities}
              setEditAmenities={setEditAmenities}
              accessibilityFeatures={accessibilityFeatures}
              setAccessibilityFeatures={setAccessibilityFeatures}
              accessibilityDetails={accessibilityDetails}
              setAccessibilityDetails={setAccessibilityDetails}
              expandedAccessibility={expandedAccessibility}
              setExpandedAccessibility={setExpandedAccessibility}
            />

          <PricingAndBookingViews
            activeSection={activeSection}
            setActiveSection={setActiveSection}
            isSaving={isSaving}
            isLoading={isLoading}
            handleSaveSection={handleSaveSection}
            currency={listingCurrency}
            editPrice={editPrice}
            setEditPrice={setEditPrice}
            smartPricing={smartPricing}
            setSmartPricing={setSmartPricing}
            smartPricingMinPrice={smartPricingMinPrice}
            setSmartPricingMinPrice={setSmartPricingMinPrice}
            smartPricingMaxPrice={smartPricingMaxPrice}
            setSmartPricingMaxPrice={setSmartPricingMaxPrice}
            weekendPrice={weekendPrice}
            weekendPremium={weekendPremium}
            setWeekendPremium={(nextValue) => setWeekendPremium(clampWeekendPremium(nextValue))}
            weeklyDiscount={weeklyDiscount}
            setWeeklyDiscount={setWeeklyDiscount}
            weeklyEnabled={weeklyEnabled}
            setWeeklyEnabled={setWeeklyEnabled}
            monthlyDiscount={monthlyDiscount}
            setMonthlyDiscount={setMonthlyDiscount}
            monthlyEnabled={monthlyEnabled}
            setMonthlyEnabled={setMonthlyEnabled}
            lastMinuteDiscount={lastMinuteDiscount}
            setLastMinuteDiscount={setLastMinuteDiscount}
            lastMinuteEnabled={lastMinuteEnabled}
            setLastMinuteEnabled={setLastMinuteEnabled}
            newListingDiscount={newListingDiscount}
            setNewListingDiscount={setNewListingDiscount}
            newListingEnabled={newListingEnabled}
            setNewListingEnabled={setNewListingEnabled}
            lastMinuteDaysBefore={lastMinuteDaysBefore}
            setLastMinuteDaysBefore={setLastMinuteDaysBefore}
            earlyBirdDiscount={earlyBirdDiscount}
            setEarlyBirdDiscount={setEarlyBirdDiscount}
            earlyBirdEnabled={earlyBirdEnabled}
            setEarlyBirdEnabled={setEarlyBirdEnabled}
            earlyBirdDaysInAdvance={earlyBirdDaysInAdvance}
            setEarlyBirdDaysInAdvance={setEarlyBirdDaysInAdvance}
            customPromoDiscount={customPromoDiscount}
            setCustomPromoDiscount={setCustomPromoDiscount}
            customPromoEnabled={customPromoEnabled}
            setCustomPromoEnabled={setCustomPromoEnabled}
            cleaningFee={cleaningFee}
            setCleaningFee={setCleaningFee}
            onDiscardPricing={handleDiscardPricing}
            minNights={minNights}
            setMinNights={setMinNights}
            maxNights={maxNights}
            setMaxNights={setMaxNights}
            advanceNotice={advanceNotice}
            setAdvanceNotice={setAdvanceNotice}
            sameDayCutoff={sameDayCutoff}
            setSameDayCutoff={setSameDayCutoff}
            allowSameDayRequests={allowSameDayRequests}
            setAllowSameDayRequests={setAllowSameDayRequests}
            bookingMethod={bookingMethod}
            requireGoodTrackRecord={requireGoodTrackRecord}
            approvedBookingCount={listing.approvedBookingCount ?? 0}
            hasCustomBookingMessage={Boolean(customBookingMessage.trim())}
            saveBookingSettings={saveBookingSettings}
            requestInstantBookOff={requestInstantBookOff}
            openCustomMessage={() => {
              setCustomBookingMessageDraft(customBookingMessage);
              setIsCustomMessageModalOpen(true);
            }}
            cancellationPolicy={cancellationPolicy}
            setCancellationPolicy={setCancellationPolicy}
            longTermCancellationPolicy={longTermCancellationPolicy}
            setLongTermCancellationPolicy={setLongTermCancellationPolicy}
            customSlug={customSlug}
            setCustomSlug={setCustomSlug}
            onSaveCancellationPolicy={handleSaveCancellationPolicy}
            discounts={listing.discounts as Record<string, unknown> | null}
            nonRefundableDiscountPercentage={listing.nonRefundableDiscountPercentage}
          />

            <HostAndLocationViews
              activeSection={activeSection}
              onBack={() => setActiveSection("accessibility")}
              isSaving={isSaving}
              isLoading={isLoading}
              handleSaveSection={handleSaveSection}
              editAddress={editAddress}
              setEditAddress={setEditAddress}
              editApartment={editApartment}
              setEditApartment={setEditApartment}
              editCity={editCity}
              setEditCity={setEditCity}
              editDistrict={editDistrict}
              setEditDistrict={setEditDistrict}
              editPostalCode={editPostalCode}
              setEditPostalCode={setEditPostalCode}
              editCountry={editCountry}
              setEditCountry={setEditCountry}
              latitude={latitude}
              longitude={longitude}
              setLatitude={setLatitude}
              setLongitude={setLongitude}
              locationResolutionError={locationResolutionError}
              setLocationResolutionError={setLocationResolutionError}
              locationIsResolving={locationIsResolving}
              setLocationIsResolving={setLocationIsResolving}
              showExactLocation={showExactLocation}
              setShowExactLocation={setShowExactLocation}
              addressPrivacyForCancellation={addressPrivacyForCancellation}
              setAddressPrivacyForCancellation={setAddressPrivacyForCancellation}
              neighborhoodDescription={neighborhoodDescription}
              setNeighborhoodDescription={setNeighborhoodDescription}
              gettingAround={gettingAround}
              setGettingAround={setGettingAround}
              scenicViews={scenicViews}
              setScenicViews={setScenicViews}
              locationFeatures={locationFeatures}
              setLocationFeatures={setLocationFeatures}
              openLocationAccordion={openLocationAccordion}
              setOpenLocationAccordion={setOpenLocationAccordion}
              listingId={listing.id}
              coHosts={coHosts}
              setCoHosts={setCoHosts}
              hostProfile={listing.host}
              hostAbout={listing.hostAbout}
              presentation={presentation}
              canEdit={presentation === "admin" ? (adminCapabilities?.canEdit ?? false) : true}
              onHostProfileSaved={(publicProfile, hostUpdate) => setListing((prev) => ({
                ...prev,
                host: { ...prev.host, publicProfile, ...hostUpdate },
              }))}
            />

          {isHouseRulesOrRegulationsSection && <HouseRulesAndArrivalViews
            listing={listing}
            onUpdateListing={(updated) => setListing((prev) => ({ ...prev, ...updated }))}
            listingId={listing.id}
            listingCity={editCity || listing.city}
            listingCountry={editCountry || listing.country}
            listingLatitude={listing.latitude}
            listingLongitude={listing.longitude}
            guidebooksEnabled={true}
            presentation={presentation}
            canManageLicense={presentation === "host" || (adminCapabilities?.canEdit ?? false)}
            listingDiscounts={listing.discounts}
            onSaveOrgStays={handleSaveOrgStays}
            initialGuidebooks={initialGuidebooks}
            activeSection={activeSection}
            setActiveSection={setActiveSection}
            isSaving={isSaving}
            isLoading={isLoading}
            handleSaveSection={handleSaveSection}
            checkInStart={checkInStart}
            setCheckInStart={setCheckInStart}
            checkInEnd={checkInEnd}
            setCheckInEnd={setCheckInEnd}
            checkOutTime={checkOutTime}
            setCheckOutTime={setCheckOutTime}
            maxGuestsCount={maxGuestsCount}
            setMaxGuestsCount={(val: number) => {
              setMaxGuestsCount(val);
              setEditGuests(val);
            }}
            petsAllowed={petsAllowed}
            setPetsAllowed={setPetsAllowed}
            maxPetsCount={maxPetsCount}
            setMaxPetsCount={setMaxPetsCount}
            petRestrictions={petRestrictions}
            setPetRestrictions={setPetRestrictions}
            dogsAllowed={dogsAllowed}
            setDogsAllowed={setDogsAllowed}
            catsAllowed={catsAllowed}
            setCatsAllowed={setCatsAllowed}
            petFee={petFee}
            setPetFee={setPetFee}
            quietHours={quietHoursToggle}
            setQuietHours={setQuietHoursToggle}
            quietHoursStart={quietHoursStart}
            setQuietHoursStart={setQuietHoursStart}
            quietHoursEnd={quietHoursEnd}
            setQuietHoursEnd={setQuietHoursEnd}
            eventsAllowed={eventsAllowed}
            setEventsAllowed={setEventsAllowed}
            commercialFilmingAllowed={commercialFilmingAllowed}
            setCommercialFilmingAllowed={setCommercialFilmingAllowed}
            smokingAllowed={smokingAllowed}
            setSmokingAllowed={setSmokingAllowed}
            smokingLocation={smokingLocation}
            setSmokingLocation={setSmokingLocation}
            additionalHouseRules={additionalHouseRules}
            setAdditionalHouseRules={setAdditionalHouseRules}
            setIsEditingAdditionalRulesModalOpen={setIsEditingAdditionalRulesModalOpen}
            checkInMethod={checkInMethod}
            setCheckInMethod={setCheckInMethod}
            wifiNetwork={wifiNetwork}
            setWifiNetwork={setWifiNetwork}
            wifiPassword={wifiPassword}
            setWifiPassword={setWifiPassword}
            houseManual={houseManual}
            setHouseManual={setHouseManual}
            directions={directions}
            setDirections={setDirections}
            checkInInstructions={checkInInstructions}
            setCheckInInstructions={setCheckInInstructions}
            checkOutInstructions={checkOutInstructions}
            setCheckOutInstructions={setCheckOutInstructions}
            doorCode={doorCode}
            setDoorCode={setDoorCode}
            lockboxCode={lockboxCode}
            setLockboxCode={setLockboxCode}
            parkingAvailable={parkingAvailable}
            setParkingAvailable={setParkingAvailable}
            parkingType={parkingType}
            setParkingType={setParkingType}
            parkingSpaces={parkingSpaces}
            setParkingSpaces={setParkingSpaces}
            parkingReservation={parkingReservation}
            setParkingReservation={setParkingReservation}
            parkingInstructions={parkingInstructions}
            setParkingInstructions={setParkingInstructions}
            selectedLanguageIds={selectedLanguageIds}
            setSelectedLanguageIds={setSelectedLanguageIds}
            guestInteractionPreference={editGuestInteraction}
            setGuestInteractionPreference={setEditGuestInteraction}
            requireProfilePhoto={requireProfilePhoto}
            setRequireProfilePhoto={setRequireProfilePhoto}
            onCancelPreferenceChanges={cancelPreferenceChanges}
            onOrgStaysDirtyChange={setHasExternalPreferenceDraft}
            onTaxesDirtyChange={setHasExternalPreferenceDraft}
            onRegulationsDirtyChange={setHasExternalPreferenceDraft}
            listingStatusSetting={listingStatusSetting}
            setListingStatusSetting={setListingStatusSetting}
          />}

            <GuestsSafetyView
              activeSection={activeSection}
              setActiveSection={setActiveSection}
              isSaving={isSaving}
              isLoading={isLoading}
              guestSafetyState={guestSafetyState}
              setGuestSafetyState={setGuestSafetyState}
              onSaveSafety={handleSaveSafetyState}
              initialSafetyState={parseSafetyData(listing)}
              handleSaveSection={handleSaveSection}
              safetyConsiderations={safetyConsiderations}
              setSafetyConsiderations={setSafetyConsiderations}
              carbonMonoxideAlarm={carbonMonoxideAlarm}
              setCarbonMonoxideAlarm={setCarbonMonoxideAlarm}
              smokeAlarm={smokeAlarm}
              setSmokeAlarm={setSmokeAlarm}
              firstAidKit={firstAidKit}
              setFirstAidKit={setFirstAidKit}
              fireExtinguisher={fireExtinguisher}
              setFireExtinguisher={setFireExtinguisher}
              propertyInfoDetails={propertyInfoDetails}
              setPropertyInfoDetails={setPropertyInfoDetails}
              isSafetyConsiderationsModalOpen={isSafetyConsiderationsModalOpen}
              setIsSafetyConsiderationsModalOpen={setIsSafetyConsiderationsModalOpen}
              isSafetyDevicesModalOpen={isSafetyDevicesModalOpen}
              setIsSafetyDevicesModalOpen={setIsSafetyDevicesModalOpen}
              isPropertyInfoModalOpen={isPropertyInfoModalOpen}
              setIsPropertyInfoModalOpen={setIsPropertyInfoModalOpen}
            />

            {(activeSection === "listing-status" || activeSection === "listingstatus") && (
              <ListingStatusView
                listing={listing}
                setActiveSection={setActiveSection}
                onUpdateListing={(updated) => setListing((previous) => ({ ...previous, ...updated }))}
                status={listingStatusSetting}
                setStatus={setListingStatusSetting}
                isSaving={isSaving}
                handleSaveSection={handleSaveSection}
              />
            )}

            {(activeSection === "remove-listing" || activeSection === "removelisting") && (
              <div className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-8 space-y-4 text-xs font-sans animate-in fade-in shadow-2xs">
                <div className="flex items-center gap-3 text-[#1F1F1F]">
                  <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center font-medium text-lg text-zinc-600">
                    🏠
                  </div>
                  <div>
                    <h2 className="text-base font-medium text-[#1F1F1F]">{t("host_remove_listing_card_title") || "Remove listing"}</h2>
                    <p className="text-xs text-[#727272]">{t("host_remove_listing_card_sub") || "Permanently remove your listing from Homyz."}</p>
                  </div>
                </div>
                <p className="text-zinc-600 leading-relaxed">
                  {t("host_remove_listing_card_body_prefix") || "If you no longer wish to host or need to remove "}<strong>{listing.title}</strong>{t("host_remove_listing_card_body_suffix") || ", please complete our quick removal survey to permanently remove your listing."}
                </p>
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsRemoveListingModalOpen(true)}
                    className="rounded-full bg-rose-600 hover:bg-rose-700 text-white font-medium px-6 py-2.5 text-xs transition-all shadow-2xs cursor-pointer"
                  >
                    {t("host_remove_listing_btn") || "Remove listing"}
                  </button>
                </div>
              </div>
            )}

          </main>

        {/* ============================================================ */}
        {/* LEFT COLUMN: LISTING EDITOR NAVIGATION */}
        {/* ============================================================ */}
        <div className={presentation === "admin" ? "order-first lg:order-1 lg:h-full lg:min-h-0 lg:max-h-full" : "lg:order-1 lg:min-w-0 lg:h-full lg:min-h-0 lg:overflow-hidden lg:bg-[rgba(241,241,241,0.5)]"}><EditorSidebar
          presentation={presentation}
          routeBase={routeBase}
          editorTab={editorTab}
          setEditorTab={setEditorTab}
          activeSection={activeSection}
          setActiveSection={setMobileEditorSection}
          isLoading={isLoading}
          editTitle={editTitle}
          editListingType={editListingType}
          editPropertyType={editPropertyType}
          currency={listingCurrency}
          editPrice={editPrice}
          smartPricing={smartPricing}
          smartPricingMinPrice={smartPricingMinPrice}
          smartPricingMaxPrice={smartPricingMaxPrice}
          weeklyDiscount={weeklyDiscount}
          monthlyDiscount={monthlyDiscount}
          cleaningFee={cleaningFee}
          minNights={minNights}
          maxNights={maxNights}
          advanceNotice={advanceNotice}
          sameDayCutoff={sameDayCutoff}
          allowSameDayRequests={allowSameDayRequests}
          accessibilityFeatures={accessibilityFeatures}
          accessibilityDetails={accessibilityDetails}
          editGuests={editGuests}
          editDescription={editDescription}
          editAmenities={editAmenities}
          editPhotos={editPhotos}
          editAddress={editAddress}
          editCity={editCity}
          editCountry={editCountry}
          latitude={latitude}
          longitude={longitude}
          showExactLocation={showExactLocation}
          listing={listing}
          coHosts={coHosts}
          bookingMethod={bookingMethod}
          requireGoodTrackRecord={requireGoodTrackRecord}
          checkInStart={checkInStart}
          checkOutTime={checkOutTime}
          maxGuestsCount={maxGuestsCount}
          petsAllowed={petsAllowed}
          maxPetsCount={maxPetsCount}
          eventsAllowed={eventsAllowed}
          smokingAllowed={smokingAllowed}
          quietHours={quietHoursToggle}
          quietHoursStart={quietHoursStart}
          quietHoursEnd={quietHoursEnd}
          commercialFilmingAllowed={commercialFilmingAllowed}
          additionalHouseRules={additionalHouseRules}
          carbonMonoxideAlarm={guestSafetyState.devices.carbonMonoxideAlarm === true}
          smokeAlarm={guestSafetyState.devices.smokeAlarm === true}
          guestSafetyState={guestSafetyState}
          safetyDisclosures={listing.safetyDisclosures}
          safetyEquipment={listing.safetyEquipment}
          safetyHazards={listing.safetyHazards}
          cancellationPolicy={cancellationPolicy}
          longTermCancellationPolicy={longTermCancellationPolicy}
          customSlug={customSlug}
          checkInMethod={checkInMethod}
          checkInEnd={checkInEnd}
          wifiNetwork={wifiNetwork}
          houseManual={houseManual}
          checkOutInstructions={checkOutInstructions}
          directions={directions}
          guestInteractionPreference={editGuestInteraction}
          guidebooksCount={initialGuidebooks?.length ?? 0}
          editBedrooms={editBedrooms}
          editBeds={editBeds}
          editBathrooms={editBathrooms}
          parkingAvailable={parkingAvailable}
          parkingType={parkingType}
          setIsRemoveListingModalOpen={setIsRemoveListingModalOpen}
          mobileOpen={isMobileSidebarOpen}
          onMobileClose={() => {
            if (hasUnsavedPreferenceChanges) {
              pendingNavigationRef.current = () => {
                restoreSavedPreferenceDraft();
                router.push(routeBase);
              };
              setIsUnsavedChangesDialogOpen(true);
              return;
            }
            router.push(routeBase);
          }}
        /></div>
          </div>
      </Container>

      {isUnsavedChangesDialogOpen && (
        <ModalOverlay className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-preferences-title"
            className="relative w-full max-w-md rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl sm:p-7"
          >
            <button
              type="button"
              onClick={() => {
                pendingNavigationRef.current = null;
                setIsUnsavedChangesDialogOpen(false);
              }}
              aria-label={t("host_editor_close_unsaved_aria")}
              className="absolute right-4 top-4 inline-flex size-8 items-center justify-center rounded-full text-[#727272] transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 dark:text-[#727272] dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:outline-zinc-100 cursor-pointer"
            >
              <CloseIcon className="size-4" />
            </button>
            <h2 id="unsaved-preferences-title" className="text-lg font-medium tracking-tight text-zinc-950 dark:text-zinc-100">
              {t("host_editor_unsaved_title")}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-[#727272]">
              {t("host_editor_unsaved_desc", "Your changes haven't been saved. Are you sure you want to leave?")}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  pendingNavigationRef.current = null;
                  setIsUnsavedChangesDialogOpen(false);
                }}
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-zinc-300 bg-white px-3.5 text-xs font-medium text-[#1f1f1f] transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
              >
                {t("host_editor_keep_editing")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const pendingNavigation = pendingNavigationRef.current;
                  pendingNavigationRef.current = null;
                  setIsUnsavedChangesDialogOpen(false);
                  pendingNavigation?.();
                }}
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-zinc-950 bg-zinc-950 px-3.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 cursor-pointer"
              >
                {t("host_editor_discard_leave", "Discard & leave")}
              </button>
            </div>
          </section>
        </ModalOverlay>
      )}

      {/* --------------------------------------------------------- */}
      {/* --------------------------------------------------------- */}
      {/* GLOBAL MODAL: TURN OFF INSTANT BOOK (Matches Figma Screenshot 1) */}
      {/* --------------------------------------------------------- */}
      {isTurnOffInstantBookModalOpen && (
        <ModalOverlay className="fixed inset-0 z-999 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-8 max-w-md w-full space-y-6 shadow-2xl animate-in zoom-in-95 relative">
            {/* Top Close Button */}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsTurnOffInstantBookModalOpen(false)}
              className="absolute top-6 right-6 cursor-pointer p-1 text-xl font-medium text-[#1f1f1f] hover:text-[#727272] disabled:cursor-wait disabled:opacity-50 transition duration-300"
            >
              ✕
            </button>

            {/* Modal Title & Subtitle */}
            <div className="space-y-1">
              <h3 className="font-medium text-2xl tracking-tight text-[#1F1F1F] dark:text-zinc-100">
                {t("host_booking_turn_off_instant_title") || "Turn off Instant Book?"}
              </h3>
              <p className="text-sm text-[#727272] font-normal">
                {t("host_booking_turn_off_instant_subtitle") || "Your setting will not change until you confirm."}
              </p>
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800" />

            {/* 3 Consideration Items */}
            <div className="space-y-5">
              {/* Item 1 */}
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-full border border-[#727272] bg-white flex items-center justify-center text-zinc-700 shrink-0 shadow-2xs mt-0.5">
                  <svg className="w-5 h-5 text-zinc-700" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="space-y-0.5">
                  <h4 className="font-medium text-base text-[#1F1F1F]">{t("host_booking_consideration_1_title") || "Guests may experience slower confirmation"}</h4>
                  <p className="text-sm text-[#727272] leading-relaxed font-normal">
                    {t("host_booking_consideration_1_desc") || "Guests will wait for your approval instead of receiving an immediate booking confirmation."}
                  </p>
                </div>
              </div>

              {/* Item 2 */}
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-full border border-[#727272] bg-white flex items-center justify-center text-zinc-700 shrink-0 shadow-2xs mt-0.5">
                  <svg className="w-5 h-5 text-zinc-700" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <div className="space-y-0.5">
                  <h4 className="font-medium text-base text-[#1F1F1F]">{t("host_booking_consideration_2_title") || "Review every booking request"}</h4>
                  <p className="text-sm text-[#727272] leading-relaxed font-normal">
                    {t("host_booking_consideration_2_desc") || "All booking requests will need your review before they are confirmed."}
                  </p>
                </div>
              </div>

              {/* Item 3 */}
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-full border border-[#727272] bg-white flex items-center justify-center text-zinc-700 shrink-0 shadow-2xs mt-0.5">
                  <svg className="w-5 h-5 text-zinc-700" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="space-y-0.5">
                  <h4 className="font-medium text-base text-[#1F1F1F]">{t("host_booking_consideration_3_title") || "Respond within 24 hours"}</h4>
                  <p className="text-sm text-[#727272] leading-relaxed font-normal">
                    {t("host_booking_consideration_3_desc") || "Unanswered requests expire automatically after 24 hours and affect your host response rate."}
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-200 dark:border-zinc-800" />

            {/* Modal Actions */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsTurnOffInstantBookModalOpen(false)}
                className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_booking_modal_cancel_button") || "Cancel"}
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  if (await saveBookingSettings({ bookingMethod: pendingInstantBookMethod, requireGoodTrackRecord })) {
                    setIsTurnOffInstantBookModalOpen(false);
                  }
                }}
                className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_booking_turn_instant_off_confirm") || "Turn Instant Book off"}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* --------------------------------------------------------- */}
      {/* GLOBAL MODAL: ADD A CUSTOM MESSAGE */}
      {/* --------------------------------------------------------- */}
      {isCustomMessageModalOpen && (
        <ModalOverlay className="fixed inset-0 z-999 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-md w-full space-y-5 shadow-2xl animate-in zoom-in-95 relative">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsCustomMessageModalOpen(false)}
              className="absolute top-6 right-6 text-[#1f1f1f] hover:text-[#727272] font-medium text-lg cursor-pointer p-1 disabled:cursor-not-allowed disabled:opacity-50 transition duration-300"
            >
              ✕
            </button>

            {/* <div className="space-y-1">
              <h3 className="font-medium text-xl tracking-tight text-[#1F1F1F] mb-1">{t("host_booking_custom_message_title") || "Add a custom message"}</h3>
              <p className="text-sm text-[#727272] font-normal">
                {t("host_booking_custom_message_subtitle") || "This note appears to guests before they reserve. Do not include access codes or other private arrival information."}
              </p>
            </div> */}

            <textarea
              rows={4}
              value={customBookingMessageDraft}
              onChange={(e) => setCustomBookingMessageDraft(e.target.value)}
              disabled={isSaving}
              placeholder={t("host_booking_custom_message_placeholder") || "Write a custom message for your guests..."}
              maxLength={1000}
              className="w-full rounded-lg border border-zinc-300 bg-white p-4 text-xs text-zinc-800 font-medium outline-none focus:border-zinc-900 transition-colors shadow-2xs placeholder:text-zinc-300"
            />

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  setIsCustomMessageModalOpen(false);
                }}
                className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_booking_custom_message_cancel") || "Cancel"}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  if (await saveBookingSettings({
                    bookingMethod,
                    requireGoodTrackRecord,
                    bookingMessage: customBookingMessageDraft,
                  })) {
                    setIsCustomMessageModalOpen(false);
                  }
                }}
                className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {isSaving ? (t("host_booking_custom_message_saving") || "Saving...") : (t("host_booking_custom_message_save") || "Save Message")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* --------------------------------------------------------- */}
      {/* GLOBAL MODAL: EDIT ADDITIONAL HOUSE RULES */}
      {/* --------------------------------------------------------- */}
      {isEditingAdditionalRulesModalOpen && (
        <ModalOverlay className="fixed inset-0 z-999 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-[28px] sm:p-6 p-4 max-w-md w-full space-y-5 shadow-2xl animate-in zoom-in-95 relative dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIsEditingAdditionalRulesModalOpen(false)}
              className="absolute top-6 right-6 text-zinc-600 dark:text-[#727272] hover:text-zinc-950 dark:hover:text-white font-medium text-sm cursor-pointer p-1"
            >
              <CloseIcon className="size-5 stroke-[2.5]" />
            </button>

            <div className="space-y-1">
              <h3 className="font-medium text-2xl tracking-tight text-[#1F1F1F] dark:text-zinc-100">{t("host_additional_house_rules_modal_title")}</h3>
              <p className="text-sm text-[#727272] dark:text-[#727272] font-normal">
                {t("host_additional_house_rules_modal_desc")}
              </p>
            </div>

            <textarea
              rows={5}
              value={additionalHouseRules}
              onChange={(e) => setAdditionalHouseRules(e.target.value)}
              placeholder={t("host_additional_house_rules_placeholder")}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-4 text-sm text-[#1f1f1f] dark:text-zinc-100 font-normal outline-none focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors shadow-2xs placeholder:text-[#727272] dark:placeholder:text-[#727272]"
            />

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditingAdditionalRulesModalOpen(false)}
                className="px-6.75 py-3 rounded-full border border-[#1F1F1F] hover:bg-[#1F1F1F] text-sm font-medium text-[#1F1F1F] hover:text-white  transition-colors delay-300 duration-300 cursor-pointer"
              >
                {t("host_additional_house_rules_cancel")}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  await handleSaveSection("house-rules");
                  setIsEditingAdditionalRulesModalOpen(false);
                }}
                className="px-4 py-3 rounded-full text-sm hover:bg-[#1F1F1F] text-[#1F1F1F] hover:text-white font-medium shadow-xs transition-colors delay-300 duration-300 flex items-center justify-center gap-2 min-w-[100px] border border-transparent hover:border-[#1F1F1F] bg-[#FCDF9C] cursor-pointer"
              >
                {isSaving ? t("host_saving") : t("host_additional_house_rules_save")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Remove Listing Survey & Confirmation Modal (Airbnb Pixel Match) */}
      <RemoveListingModal
        isOpen={isRemoveListingModalOpen || activeSection === "remove-listing" || activeSection === "removelisting"}
        onClose={() => {
          setIsRemoveListingModalOpen(false);
          if (activeSection === "remove-listing" || activeSection === "removelisting") {
            setActiveSection("description");
          }
        }}
        listingId={listing.id}
        listingTitle={listing.title}
      />
    </div>
  );
}
