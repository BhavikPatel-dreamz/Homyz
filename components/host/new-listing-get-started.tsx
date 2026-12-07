"use client";

import React, { useState, useEffect, useCallback, useRef, startTransition } from "react";
import Image from "next/image";
import type AOS from "aos";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "@/components/ui/toast";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { formatAddressCountry, isSaudiArabia } from "@/lib/location/address-countries";
import { getCurrencyForCountry } from "@/lib/currency";
import { useLanguage } from "@/lib/i18n/language-context";

import { PropertyCategory, PlaceTypeOption, LocationCoords, LocationDetails } from "./onboarding/types";
import { StepOverview } from "./onboarding/step-overview";
import { StepIntro } from "./onboarding/step-intro";
import { StepCategory } from "./onboarding/step-category";
import { StepPlaceType } from "./onboarding/step-place-type";
import { StepLocationSearch } from "./onboarding/step-location-search";
import { StepAddressConfirm } from "./onboarding/step-address-confirm";
import { StepPinConfirm } from "./onboarding/step-pin-confirm";
import { StepBasicsCounters } from "./onboarding/step-basics-counters";
import { StepStandoutIntro } from "./onboarding/step-standout-intro";
import { StepAmenities } from "./onboarding/step-amenities";
import { StepPhotos } from "./onboarding/step-photos";
import { StepPhotoManagement } from "./onboarding/step-photo-management";
import { StepTitle } from "./onboarding/step-title";
import { StepHighlights } from "./onboarding/step-highlights";
import { StepDescription } from "./onboarding/step-description";
import { StepFinishIntro } from "./onboarding/step-finish-intro";
import { StepBookingSettings } from "./onboarding/step-booking-settings";
import { StepPrice } from "./onboarding/step-price";
import { StepWeekendPrice } from "./onboarding/step-weekend-price";
import { StepDiscounts } from "./onboarding/step-discounts";
import { StepSafety } from "./onboarding/step-safety";
import { StepLicenseApproval } from "./onboarding/step-license-approval";
import { StepRegistrationDetails, type SaudiRegistrationDetails } from "./onboarding/step-registration-details";
import { OnboardingHeader } from "./onboarding/onboarding-header";
import { WIZARD_STEPS } from "./onboarding/wizard-steps";
import type { BookingMode } from "@/lib/booking/booking-mode";
import type { ListingDTO } from "@/services/mappers";
import type { LicenseResult } from "./onboarding/step-license-approval";
import {
  MASTER_PROPERTY_TYPES,
  getAllowedListingTypes,
  getPropertyTypeLabel,
  inferCategoryForPropertyType,
  normalizeTotalPropertyRoomsRange,
  resolveClassificationFieldRules,
  resolveKnownListingTypeCode,
  resolveKnownPropertyTypeCode,
  resolvePropertyCategoryCode,
} from "@/lib/constants/property-classification";

type HostingType = "HOME" | "EXPERIENCE" | "SERVICE";

type NominatimSuggestion = {
  lat: string;
  lon: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
};

type WizardError = {
  title: string;
  messages: string[];
  fixStep?: number;
};

function isDiscountEnabled(value: unknown): boolean {
  if (value === true) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return (value as { enabled?: unknown }).enabled !== false;
}

// Step Slugs for URL query parameter mapping derived from centralized config
const STEP_SLUGS = WIZARD_STEPS.map((s) => s.slug);
const stepIndexFromParam = (value?: string) => {
  if (value?.toLowerCase() === "license-approval") return 20;
  return value ? STEP_SLUGS.indexOf(value.toLowerCase()) : -1;
};

async function readSaveError(
  response: Response,
  fallback = "We couldn't save your listing. Please try again.",
) {
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object") return fallback;

  const envelope = body as {
    error?: unknown;
    message?: unknown;
  };
  if (typeof envelope.error === "string" && envelope.error.trim()) {
    return envelope.error;
  }
  if (envelope.error && typeof envelope.error === "object") {
    const error = envelope.error as {
      message?: unknown;
      details?: Array<{ message?: unknown }>;
    };
    if (typeof error.message === "string" && error.message.trim()) {
      return error.message;
    }
    const detail = error.details?.find(
      (item) => typeof item?.message === "string" && item.message.trim(),
    );
    if (typeof detail?.message === "string") return detail.message;
  }
  return typeof envelope.message === "string" && envelope.message.trim()
    ? envelope.message
    : fallback;
}

interface NewListingGetStartedProps {
  initialHostingType: HostingType;
  initialDraftId?: string;
  initialStepParam?: string;
  initialAddressView?: boolean;
}

export function NewListingGetStarted({
  initialHostingType,
  initialDraftId,
  initialStepParam,
  initialAddressView = false,
}: NewListingGetStartedProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const aosRef = useRef<typeof AOS | null>(null);
  const { data: session, update: updateSession } = useSession();
  const hostingType = initialHostingType;

  // Determine initial step based on URL query parameter (?step=category or ?step=2)
  const getInitialStep = (): number => {
    if (!initialStepParam) return 0;
    const slugIdx = stepIndexFromParam(initialStepParam);
    if (slugIdx !== -1) return slugIdx;
    const num = parseInt(initialStepParam, 10);
    if (!isNaN(num) && num >= 0 && num < STEP_SLUGS.length) return num;
    return 0;
  };

  const [step, setStep] = useState<number>(getInitialStep);
  const [draftId, setDraftId] = useState<string | null>(initialDraftId || null);
  const [listingStatus, setListingStatus] = useState<string>("DRAFT");
  const draftIdRef = useRef<string | null>(draftId);
  const [isSavingStep, setIsSavingStep] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isSavingAndExiting, setIsSavingAndExiting] = useState<boolean>(false);
  const [isHydratingDraft, setIsHydratingDraft] = useState(Boolean(initialDraftId));
  const [isSavingRegistration, setIsSavingRegistration] = useState(false);
  const [registrationDetails, setRegistrationDetails] = useState<SaudiRegistrationDetails | null>(null);
  const [wizardError, setWizardError] = useState<WizardError | null>(null);
  const hydratedDraftRef = useRef(false);
  // A double-click or a slow network response must never create two listing
  // rows for the same wizard session.
  const draftCreationRef = useRef<Promise<string> | null>(null);
  // PATCH operations are serialized so an older debounced save can never
  // overwrite a newer explicit Next/Finish save.
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  // Prevent a delayed autosave from reverting a just-published listing.
  const isFinalizingRef = useRef(false);

  // Selections & States
  const [selectedPrimaryCategory, setSelectedPrimaryCategory] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [selectedPlaceType, setSelectedPlaceType] = useState<string>("");
  const [totalPropertyRoomsRange, setTotalPropertyRoomsRange] = useState<string>("");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState<string>("");
  const [selectedHighlights, setSelectedHighlights] = useState<string[]>(["Peaceful", "Unique"]);
  const [description, setDescription] = useState<string>("");
  const [price, setPrice] = useState<number>(0);
  const [weekendPrice, setWeekendPrice] = useState<number>(0);
  const [bookingMode, setBookingMode] = useState<BookingMode>("REQUEST_TO_BOOK");
  const [selectedDiscounts, setSelectedDiscounts] = useState<string[]>(["new_listing"]);
  const [selectedSafety, setSelectedSafety] = useState<string[]>([]);

  // Location & Address States
  const [country, setCountry] = useState<string>("");
  const [shortAddress, setShortAddress] = useState<string>("");
  const [aptFloorBldg, setAptFloorBldg] = useState<string>("");
  const [streetAddress, setStreetAddress] = useState<string>("");
  const [district, setDistrict] = useState<string>("");
  const [postalCode, setPostalCode] = useState<string>("");
  const [city, setCity] = useState<string>("");
  const [showSpecificLocation, setShowSpecificLocation] = useState<boolean>(false);
  const [coords, setCoords] = useState<LocationCoords>({ lat: 24.7136, lng: 46.6753 });
  const [hasConfirmedLocation, setHasConfirmedLocation] = useState(false);
  const [addressView, setAddressView] = useState<"form" | "pin">(
    initialAddressView ? "pin" : "form"
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isAosReady, setIsAosReady] = useState(false);

  useEffect(() => {
    draftIdRef.current = draftId;
  }, [draftId]);

  // This wizard is already a Client Component, making it the single safe place
  // to initialise AOS after hydration. Individual step components own their
  // `data-aos-*` attributes, so each element can be managed independently.
  useEffect(() => {
    let isActive = true;

    void import("aos").then(({ default: AOS }) => {
      if (!isActive) return;

      aosRef.current = AOS;
      AOS.init({
        duration: 700,
        easing: "ease-out-cubic",
        once: true,
        offset: 120,
        anchorPlacement: "top-bottom",
        // React updates selected/toggled/uploaded content frequently. Let the
        // wizard refresh AOS only when the active step changes so those updates
        // cannot reset an already visible element to AOS's hidden state.
        disableMutationObserver: true,
        disable: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
      setIsAosReady(true);
    });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    const aos = aosRef.current;
    if (!aos || !isAosReady) return;
    aos.refreshHard();
  }, [isAosReady, step]);

  // Property Basics Counters (Step 6)
  const [guests, setGuests] = useState<number>(4);
  const [bedrooms, setBedrooms] = useState<number>(1);
  const [beds, setBeds] = useState<number>(1);
  const [bathrooms, setBathrooms] = useState<number>(1);

  // Price input stays in the listing's source currency; traveller displays use
  // the header preference through the shared currency provider.
  const currencySymbol = getCurrencyForCountry(country);

  // Sync state step with URL search parameters
  const updateUrlForStep = useCallback((stepIdx: number, activeDraftId?: string | null, view?: "form" | "pin") => {
    const currentDraft = activeDraftId !== undefined ? activeDraftId : draftId;
    const slug = STEP_SLUGS[stepIdx] || "overview";
    const params = new URLSearchParams();
    params.set("type", hostingType);
    params.set("step", slug);
    if (currentDraft) {
      params.set("draftId", currentDraft);
    }
    const currentView = view !== undefined ? view : addressView;
    if (stepIdx === 5 && currentView === "pin") {
      params.set("view", "pin");
    }
    const newUrl = `/host/listings/new?${params.toString()}`;
    window.history.pushState(null, "", newUrl);
  }, [addressView, draftId, hostingType]);

  // Handle URL changes when browser back/forward buttons are clicked
  useEffect(() => {
    const handlePopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const st = sp.get("step");
      if (st) {
        const idx = stepIndexFromParam(st);
        if (idx !== -1) setStep(idx);
      }
      const vw = sp.get("view");
      if (vw === "pin") {
        setAddressView("pin");
      } else {
        setAddressView("form");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Direct step navigation without saving
  const goToStep = (targetStep: number, view: "form" | "pin" = "form") => {
    setStep(targetStep);
    setAddressView(view);
    updateUrlForStep(targetStep, undefined, view);
  };

  const resolvedPrimaryCategory = React.useMemo(
    () =>
      selectedCategory
        ? inferCategoryForPropertyType(selectedCategory, selectedPrimaryCategory || null)
        : resolvePropertyCategoryCode(selectedPrimaryCategory) ?? "HOUSE",
    [selectedCategory, selectedPrimaryCategory],
  );

  const onboardingFieldRules = React.useMemo(
    () =>
      resolveClassificationFieldRules({
        placeCategory: resolvedPrimaryCategory,
        propertyType: selectedCategory || null,
        listingType: selectedPlaceType || null,
      }),
    [resolvedPrimaryCategory, selectedCategory, selectedPlaceType],
  );

  const buildDraftPayload = useCallback((currentStep: number, overrides?: { photos?: string[] }) => ({
    title: title.trim() || "Draft Listing",
    description: description.trim(),
    // The wizard displays whole currency units; the API persists minor units.
    price: Math.round(price * 100),
    weekendPrice: weekendPrice > 0 ? Math.round(weekendPrice * 100) : null,
    bookingApprovalMode: bookingMode === "INSTANT_BOOK" ? "INSTANT" : "MANUAL",
    instantBook: bookingMode === "INSTANT_BOOK",
    hostingType,
    placeCategory: selectedCategory ? resolvedPrimaryCategory : null,
    propertyType: selectedCategory || null,
    listingType: selectedPlaceType || null,
    totalPropertyRoomsRange: onboardingFieldRules.showsTotalPropertyRooms
      ? (totalPropertyRoomsRange || null)
      : null,
    locationSearch: searchQuery.trim() || null,
    shortAddress: shortAddress.trim() || null,
    address: streetAddress.trim() || null,
    apartment: aptFloorBldg.trim() || null,
    city: city || null,
    district: district || null,
    postalCode: postalCode || null,
    country: country || null,
    latitude: hasConfirmedLocation && Number.isFinite(coords.lat) ? coords.lat : null,
    longitude: hasConfirmedLocation && Number.isFinite(coords.lng) ? coords.lng : null,
    showExactLocation: showSpecificLocation,
    guests,
    bedrooms,
    beds,
    bathrooms,
    amenities: selectedAmenities,
    photos: overrides?.photos ?? photos,
    highlights: selectedHighlights,
    discounts: {
      new_listing: {
        enabled: selectedDiscounts.includes("new_listing"),
        percentage: 20,
      },
      last_minute: {
        enabled: selectedDiscounts.includes("last_minute"),
        percentage: 15,
      },
      weekly: {
        enabled: selectedDiscounts.includes("weekly"),
        percentage: 10,
      },
      monthly: {
        enabled: selectedDiscounts.includes("monthly"),
        percentage: 25,
      },
    },
    safetyDisclosures: selectedSafety,
    published: false,
    currentStep: currentStep + 1,
  }), [
    aptFloorBldg,
    bathrooms,
    bookingMode,
    bedrooms,
    beds,
    city,
    coords.lat,
    coords.lng,
    country,
    description,
    district,
    guests,
    hasConfirmedLocation,
    hostingType,
    photos,
    postalCode,
    price,
    resolvedPrimaryCategory,
    selectedAmenities,
    selectedCategory,
    selectedDiscounts,
    selectedHighlights,
    selectedPlaceType,
    totalPropertyRoomsRange,
    onboardingFieldRules.showsTotalPropertyRooms,
    selectedSafety,
    searchQuery,
    showSpecificLocation,
    shortAddress,
    streetAddress,
    title,
    weekendPrice,
  ]);

  const validateCurrentStep = (photosForValidation = photos): string[] | null => {
    switch (step) {
      case 2:
        return selectedCategory ? null : [t("wizard_req_property_type", "Choose the type of place you are hosting.")];
      case 3: {
        const missing: string[] = [];
        if (!selectedPlaceType) {
          missing.push(t("wizard_req_listing_type", "Choose what guests will have."));
        }
        if (onboardingFieldRules.requiresTotalPropertyRooms && !totalPropertyRoomsRange) {
          missing.push("Select how many rooms your property has in total.");
        }
        return missing.length > 0 ? missing : null;
      }
      case 4:
        return null;
      case 5: {
        const missing: string[] = [];
        if (!streetAddress.trim() || !city.trim() || !country.trim()) {
          missing.push(t("wizard_req_address", "Add your street address, city, and country."));
        }
        return missing.length > 0 ? missing : null;
      }
      case 6:
        return guests >= 1 && bedrooms >= 0 && beds >= 1 && bathrooms >= 0
          ? null
          : [t("wizard_req_capacity", "Add valid guest and bed capacity details.")];
      case 7:
      case 8:
        return null;
      case 9:
      case 10:
        return photosForValidation.length >= 5 ? null : [t("wizard_req_photos", "Upload at least five property photos.")];
      case 11:
        return title.trim().length >= 3 && title.trim().length <= 50
          ? null
          : [t("wizard_req_title", "Use a listing title between 3 and 50 characters.")];
      case 12:
        return selectedHighlights.length <= 3 ? null : [t("wizard_req_highlights", "Choose no more than three highlights.")];
      case 13:
        return description.trim().length >= 10 && description.trim().length <= 5000
          ? null
          : [t("wizard_req_description", "Write a description of at least 10 characters.")];
      case 14:
        return null;
      case 15:
        return null;
      case 16:
        return price > 0 ? null : [t("wizard_req_weekday_price", "Set a weekday price greater than zero.")];
      case 17:
        return weekendPrice > 0 ? null : [t("wizard_req_weekend_price", "Set a weekend price greater than zero.")];
      case 18:
        return null;
      case 19:
        // Safety disclosures are optional - no validation required
        return null;
      default:
        return null;
    }
  };

  const queueDraftPatch = useCallback((id: string, payload: object) => {
    const next = saveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        await fetch(`/api/v1/listings/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => undefined);
      });
    saveQueueRef.current = next;
    return next;
  }, []);

  // Persists a draft before navigation; the wizard advances cleanly upon success.
  const saveDraftAndGoToStep = async (
    nextStepIndex: number,
    overrides?: { photos?: string[] },
  ): Promise<string | null> => {
    const validationErrors = validateCurrentStep(overrides?.photos);
    if (validationErrors) {
      setWizardError({ title: t("wizard_error_complete_step", "Complete this step"), messages: validationErrors });
      return null;
    }

    setIsSavingStep(true);
    try {
      const payload = buildDraftPayload(nextStepIndex, overrides);
      let activeDraftId = draftIdRef.current || draftId;

      if (activeDraftId) {
        const res = await fetch(`/api/v1/listings/${activeDraftId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(await readSaveError(res));
      } else {
        let creation = draftCreationRef.current;
        if (!creation) {
          creation = (async () => {
            const res = await fetch("/api/v1/listings", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error(await readSaveError(res));
            const data: unknown = await res.json().catch(() => null);
            const createdId =
              data && typeof data === "object" && "data" in data
                ? ((data as { data?: { id?: string } }).data?.id ?? null)
                : null;
            if (!createdId) {
              throw new Error("The draft was saved, but no listing ID was returned.");
            }
            return createdId;
          })();
          draftCreationRef.current = creation;
        }

        try {
          activeDraftId = await creation;
        } finally {
          if (draftCreationRef.current === creation) {
            draftCreationRef.current = null;
          }
        }
        draftIdRef.current = activeDraftId;
        setDraftId(activeDraftId);
        hydratedDraftRef.current = true;
      }

      // Non-blocking session refresh for host role
      if (session?.user?.role !== "HOST" && session?.user?.role !== "ADMIN") {
        void updateSession?.({ role: "HOST" }).catch(() => undefined);
      }

      setStep(nextStepIndex);
      updateUrlForStep(nextStepIndex, activeDraftId);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return activeDraftId;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t("wizard_error_save_failed", "We couldn't save your listing. Please try again.");
      setWizardError({ title: t("wizard_error_changes_not_saved", "Your changes weren't saved"), messages: [message] });
      return null;
    } finally {
      setIsSavingStep(false);
    }
  };

  // Keep category selection local. The explicit Next action creates the one
  // persisted draft only after this required step is confirmed.
  const handleSelectCategory = (catId: string) => {
    const resolvedProp = resolveKnownPropertyTypeCode(catId) ?? catId;
    const nextPrimaryCat = inferCategoryForPropertyType(resolvedProp, selectedPrimaryCategory || null);
    setSelectedCategory(resolvedProp);
    setSelectedPrimaryCategory(nextPrimaryCat);
    const allowed = getAllowedListingTypes(nextPrimaryCat, resolvedProp);
    if (selectedPlaceType && !allowed.some((lt) => lt.code === selectedPlaceType)) {
      setSelectedPlaceType("");
    }
    const nextRules = resolveClassificationFieldRules({
      placeCategory: nextPrimaryCat,
      propertyType: resolvedProp,
      listingType: selectedPlaceType,
    });
    if (!nextRules.showsTotalPropertyRooms) {
      setTotalPropertyRoomsRange("");
    }
    setWizardError(null);
  };

  const handleVerifySaudiLicense = async (): Promise<LicenseResult> => {
    const activeDraftId = draftIdRef.current || draftId;
    if (!activeDraftId) throw new Error("Save your listing before verifying a license.");
    const res = await fetch("/api/v1/host/licenses/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId: activeDraftId }),
    });
    if (!res.ok) {
      throw new Error(await readSaveError(res, "We couldn't verify this license."));
    }
    const json = await res.json();
    if (!json?.data) {
      throw new Error(json?.error || "No verification result returned.");
    }
    return json.data as LicenseResult;
  };

  const handleSaveRegistrationAndContinue = async (details: SaudiRegistrationDetails) => {
    const activeDraftId = draftIdRef.current || draftId;
    if (!activeDraftId) throw new Error("Save your listing before adding registration details.");
    setIsSavingRegistration(true);
    try {
      const res = await fetch(`/api/v1/host/licenses/${activeDraftId}/registration`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(details),
      });
      if (!res.ok) {
        throw new Error(await readSaveError(res, "We couldn't save your registration details."));
      }
      const json = await res.json();
      const savedData = json?.data || {};
      setRegistrationDetails({ ...details, ...savedData, complete: true });
      const saved = await saveDraftAndGoToStep(21);
      if (!saved) throw new Error("We couldn't save your listing progress.");
    } finally {
      setIsSavingRegistration(false);
    }
  };

  const handleFinalLicenseSubmission = async (method: "automatic" | "manual") => {
    const activeDraftId = draftIdRef.current || draftId;
    if (!activeDraftId) {
      setWizardError({
        title: t("wizard_error_save_first_title", "Save your listing first"),
        messages: [t("wizard_error_save_first_desc", "Your listing draft is not available yet. Please try again.")],
      });
      return;
    }
    isFinalizingRef.current = true;
    setIsPublishing(true);
    try {
      await saveQueueRef.current.catch(() => undefined);
      const res = await fetch(`/api/v1/host/licenses/${activeDraftId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method }),
      });
      if (!res.ok) {
        throw new Error(await readSaveError(res, t("wizard_error_submit_title", "We couldn't submit your listing.")));
      }
      const data = await res.json().catch(() => null);
      const newStatus = method === "automatic" ? "APPROVED" : "PENDING_REVIEW";
      setListingStatus(newStatus);
      toast.success(
        method === "automatic"
          ? t("wizard_toast_approved_published", "Listing approved and published.")
          : t("wizard_toast_submitted_review", "Listing submitted for review.")
      );
    } catch (error: unknown) {
      setWizardError({
        title: t("wizard_error_submit_title", "We couldn't submit your listing"),
        messages: [error instanceof Error ? error.message : t("wizard_error_retry", "Please try again.")],
      });
    } finally {
      isFinalizingRef.current = false;
      setIsPublishing(false);
    }
  };

  // Unlike Next, saving and exiting intentionally allows incomplete drafts.
  // This lets a host leave the wizard at any point and resume later.
  const handleSaveAndExit = async (redirectPath: string = "/host/listings") => {
    if (isSavingStep || isSavingAndExiting) return;

    const activeDraftId = draftIdRef.current || draftId;
    // Before a category is picked the wizard has no meaningful draft data to
    // persist, so leave without creating an empty listing.
    if (!activeDraftId && !selectedCategory) {
      router.push(redirectPath);
      return;
    }

    setIsSavingAndExiting(true);
    try {
      // Complete a pending autosave before the explicit save so it cannot
      // overwrite the final state after the host leaves the wizard.
      await saveQueueRef.current.catch(() => undefined);
      const payload = buildDraftPayload(step);
      let savedDraftId = activeDraftId;

      if (savedDraftId) {
        const response = await fetch(`/api/v1/listings/${savedDraftId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error(await readSaveError(response));
      } else {
        const response = await fetch("/api/v1/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error(await readSaveError(response));
        const body: unknown = await response.json().catch(() => null);
        savedDraftId = body && typeof body === "object" && "data" in body
          ? ((body as { data?: { id?: string } }).data?.id ?? null)
          : null;
        if (!savedDraftId) throw new Error("The draft was saved, but no listing ID was returned.");
        draftIdRef.current = savedDraftId;
        setDraftId(savedDraftId);
      }

      if (session?.user?.role !== "HOST" && session?.user?.role !== "ADMIN") {
        void updateSession?.({ role: "HOST" }).catch(() => undefined);
      }

      toast.success(t("wizard_toast_draft_saved", "Draft listing saved successfully!"));
      router.push(redirectPath);
    } catch (error: unknown) {
      const message = error instanceof Error
        ? error.message
        : t("wizard_error_save_failed", "We couldn't save your listing. Please try again.");
      setWizardError({
        title: t("wizard_error_changes_not_saved", "Your changes weren't saved"),
        messages: [message],
      });
    } finally {
      setIsSavingAndExiting(false);
    }
  };

  useEffect(() => {
    if (!initialDraftId) {
      hydratedDraftRef.current = true;
      return;
    }

    const controller = new AbortController();
    const loadDraft = async () => {
      try {
        const response = await fetch(`/api/v1/listings/${initialDraftId}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(await readSaveError(response));
        const body: unknown = await response.json();
        const listing =
          body && typeof body === "object" && "data" in body
            ? (body as { data?: ListingDTO }).data
            : undefined;
        if (!listing) throw new Error("Listing draft was not found.");
        if (listing.hostingType !== hostingType) {
          throw new Error("This draft belongs to a different hosting flow.");
        }

        const resolvedProp = listing.propertyType
          ? resolveKnownPropertyTypeCode(listing.propertyType) ?? listing.propertyType
          : "";
        const resolvedCat = resolvedProp
          ? inferCategoryForPropertyType(resolvedProp, listing.placeCategory)
          : resolvePropertyCategoryCode(listing.placeCategory) ?? "";
        const resolvedList = listing.listingType
          ? resolveKnownListingTypeCode(listing.listingType) ?? ""
          : "";
        const discountValues = listing.discounts;
        const restoredDiscounts =
          discountValues && typeof discountValues === "object" && !Array.isArray(discountValues)
            ? Object.entries(discountValues)
                .filter(([, value]) => isDiscountEnabled(value))
                .map(([discount]) => {
                  if (discount === "newListing") return "new_listing";
                  if (discount === "lastMinute") return "last_minute";
                  return discount;
                })
            : ["new_listing"];

        setDraftId(listing.id);
        if (listing.status) setListingStatus(listing.status);
        setSelectedPrimaryCategory(resolvedCat);
        setSelectedCategory(resolvedProp);
        setSelectedPlaceType(resolvedList);
        setTotalPropertyRoomsRange(
          normalizeTotalPropertyRoomsRange(listing.totalPropertyRoomsRange) ?? "",
        );
        setSelectedAmenities(listing.amenities ?? []);
        setPhotos(listing.photos ?? []);
        setTitle(listing.title === "Draft Listing" ? "" : listing.title);
        setSelectedHighlights(listing.highlights ?? []);
        setDescription(listing.description ?? "");
        setPrice((listing.price ?? 0) / 100);
        setWeekendPrice((listing.weekendPrice ?? 0) / 100);
        setBookingMode(listing.instantBook ? "INSTANT_BOOK" : "REQUEST_TO_BOOK");
        setSelectedDiscounts(restoredDiscounts);
        setSelectedSafety((listing.safetyDisclosures ?? []).filter((value) => value.includes(":")));
        setCountry(listing.country ?? "");
        setShortAddress(listing.shortAddress ?? "");
        setStreetAddress(listing.address ?? "");
        setAptFloorBldg(listing.apartment ?? "");
        setDistrict(listing.district ?? "");
        setPostalCode(listing.postalCode ?? "");
        setCity(listing.city ?? "");
        setShowSpecificLocation(listing.showExactLocation ?? false);
        setCoords({ lat: listing.latitude ?? 24.7136, lng: listing.longitude ?? 46.6753 });
        setHasConfirmedLocation(listing.latitude !== null && listing.longitude !== null);
        setSearchQuery(listing.locationSearch ?? listing.address ?? "");
        setGuests(listing.guests ?? 1);
        setBedrooms(listing.bedrooms ?? 0);
        setBeds(listing.beds ?? 1);
        setBathrooms(listing.bathrooms ?? 0);

        let loadedRegistration: SaudiRegistrationDetails | null = null;
        const draftIsSaudi = isSaudiArabia(listing.country);
        if (draftIsSaudi) {
          try {
            const regRes = await fetch(`/api/v1/host/licenses/${listing.id}/registration`);
            if (regRes.ok) {
              const regJson = await regRes.json();
              if (regJson?.data) {
                loadedRegistration = regJson.data;
                setRegistrationDetails(loadedRegistration);
              }
            }
          } catch {
            // Non-blocking: host can input or update registration details on Step 20
          }
        }
        const savedStep = Math.max(0, Math.min(STEP_SLUGS.length - 1, (listing.currentStep || 1) - 1));
        const requestedStep = initialStepParam?.toLowerCase();
        const requestedStepIndex = requestedStep ? STEP_SLUGS.indexOf(requestedStep) : -1;
        const requestedRegistration = requestedStep === "registration-details" || requestedStep === "license-approval";
        const requestedPublish = requestedStep === "publish";
        const resolvedSavedOrRequestedStep =
          requestedStepIndex >= 0 && requestedStepIndex < 20 ? requestedStepIndex : savedStep;
        const resumeStep = draftIsSaudi
          ? (requestedPublish && loadedRegistration?.complete
              ? 21
              : requestedRegistration
                ? 20
                : savedStep >= 21 && loadedRegistration?.complete
                  ? 21
                  : savedStep >= 20 && requestedStepIndex < 0
                    ? 20
                    : resolvedSavedOrRequestedStep)
          : (resolvedSavedOrRequestedStep === 20 ? 21 : resolvedSavedOrRequestedStep);
        setStep(resumeStep);
        if (initialAddressView) {
          setAddressView("pin");
        }
        draftIdRef.current = listing.id;
        setDraftId(listing.id);
        const viewQuery = (resumeStep === 5 && initialAddressView) ? "&view=pin" : "";
        window.history.replaceState(
          null,
          "",
          `/host/listings/new?type=${hostingType}&step=${STEP_SLUGS[resumeStep]}${viewQuery}&draftId=${listing.id}`,
        );
        hydratedDraftRef.current = true;
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setWizardError({
          title: t("wizard_error_load_draft_title", "We couldn't load your draft"),
          messages: [error instanceof Error ? error.message : t("wizard_error_retry", "Please try again.")],
        });
      } finally {
        setIsHydratingDraft(false);
      }
    };

    void loadDraft();
    return () => controller.abort();
  }, [hostingType, initialAddressView, initialDraftId, initialStepParam, t]);

  // Every editable value on an existing draft is write-through autosaved. The
  // first POST is deliberately reserved for the explicit Next action above so
  // abandoned category selections never create empty listings.
  useEffect(() => {
    if (!hydratedDraftRef.current || isSavingStep || isFinalizingRef.current || step >= 20) return;

    // Do not auto-create draft on steps before category selection (step < 2 or no category chosen yet)
    if (!draftIdRef.current && (step < 2 || !selectedCategory)) return;

    const timer = window.setTimeout(async () => {
      try {
        const activeId = draftIdRef.current || draftId;
        if (activeId && !isFinalizingRef.current) {
          const payload = buildDraftPayload(step);
          await queueDraftPatch(activeId, payload);
          return;
        }

        // No listing exists until the host confirms the category step.
        return;
      } catch (err) {
        setWizardError({
          title: t("wizard_error_changes_not_saved", "Your changes weren't saved"),
          messages: [err instanceof Error ? err.message : t("wizard_error_check_connection", "Please check your connection and try again.")],
        });
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [buildDraftPayload, draftId, isSavingStep, queueDraftPatch, selectedCategory, step, t]);

  const categories: PropertyCategory[] = React.useMemo(
    () =>
      MASTER_PROPERTY_TYPES.filter((pt) => pt.active && !pt.isLegacyPreserved).map((pt) => ({
        id: pt.code,
        label: getPropertyTypeLabel(pt.code, t),
        icon: (
          <Image
            src={pt.onboardingIcon || "/images/icons/house.svg"}
            alt=""
            width={20}
            height={20}
          />
        ),
      })),
    [t],
  );

  const placeTypes: PlaceTypeOption[] = React.useMemo(() => {
    const allowed = selectedCategory
      ? getAllowedListingTypes(resolvedPrimaryCategory, selectedCategory)
      : getAllowedListingTypes("HOUSE", "HOME");
    return allowed.map((lt) => {
      const iconSrc =
        lt.code === "ENTIRE_PLACE"
          ? "/images/icons/house.svg"
          : lt.code === "ROOM"
            ? "/images/icons/room.svg"
            : "/images/icons/shared-room.svg";
      const iconSize = lt.code === "ENTIRE_PLACE" ? 20 : 24;
      return {
        id: lt.code,
        title: lt.onboardingTitle,
        description: lt.description,
        icon: <Image src={iconSrc} alt="" width={iconSize} height={iconSize} />,
      };
    });
  }, [resolvedPrimaryCategory, selectedCategory]);

  // Map position change handler
  const handleLocationChange = useCallback((lat: number, lng: number, details?: LocationDetails) => {
    setCoords({ lat, lng });
    setHasConfirmedLocation(true);
    if (details) {
      const fullDisplay = details.formattedAddress || details.address || "";
      if (fullDisplay) {
        setStreetAddress(details.address || fullDisplay);
        setSearchQuery(fullDisplay);
      }
      if (details.city) setCity(details.city);
      if (details.district) setDistrict(details.district);
      if (details.postalCode) setPostalCode(details.postalCode);
      if (details.country) {
        setCountry(formatAddressCountry(details.country, details.countryCode));
      }
    }
  }, []);

  // Pin drag handler for "Is the pin in the right spot?"
  // Keep the address fields aligned with the reverse-geocoded pin position.
  const handlePinChange = (lat: number, lng: number, details?: LocationDetails) => {
    handleLocationChange(lat, lng, details);
  };

  // Location Autocomplete Selection
  const handleSelectSuggestion = (item: NominatimSuggestion) => {
    const a = item.address || {};
    const newLat = parseFloat(item.lat);
    const newLng = parseFloat(item.lon);

    const fullAddrStr = item.display_name || "";
    const street = a.road || a.pedestrian || a.suburb || a.neighbourhood || a.amenity || fullAddrStr;
    const cityName = a.city || a.town || a.municipality || a.county || a.state || "";
    const districtName = a.suburb || a.neighbourhood || a.city_district || "";
    const postalCodeStr = a.postcode || "";
    const countryName = a.country || "";
    const countryCode = a.country_code || "";

    setStreetAddress(fullAddrStr || street);
    setCity(cityName);
    setDistrict(districtName);
    setPostalCode(postalCodeStr);
    setCoords({ lat: newLat, lng: newLng });
    setHasConfirmedLocation(Number.isFinite(newLat) && Number.isFinite(newLng));
    setSearchQuery(fullAddrStr || street);

    if (countryName) {
      setCountry(formatAddressCountry(countryName, countryCode));
    }
  };

  const handleToggleAmenity = (id: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleHighlight = (id: string) => {
    if (!selectedHighlights.includes(id) && selectedHighlights.length >= 3) {
      setWizardError({
        title: t("wizard_error_max_highlights_title", "Maximum highlights selected"),
        messages: [t("wizard_error_max_highlights_desc", "Choose up to three highlights. Remove one before adding another.")],
      });
      return;
    }
    setSelectedHighlights((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleToggleDiscount = (id: string) => {
    setSelectedDiscounts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAnswerSafety = (id: string, answer: "YES" | "NO") => {
    setSelectedSafety((prev) => [
      ...prev.filter((value) => !value.startsWith(`${id}:`)),
      `${id}:${answer}`,
    ]);
  };

  const errorFixStep = wizardError?.fixStep;

  return (
    <div className="flex min-h-screen flex-col bg-white pb-[calc(5.5rem+env(safe-area-inset-bottom))] [&>main]:!pt-0">
      <OnboardingHeader
        onSaveAndExit={handleSaveAndExit}
        onLogoClick={() => handleSaveAndExit("/host/today")}
        isSaving={isSavingAndExiting}
        disabled={isSavingStep || isPublishing}
      />

      {/* Step 0: Overview */}
      {step === 0 && (
        <StepOverview
          onGetStarted={() => goToStep(1)}
          onBack={() => {
            router.push("/host/listings?create=open");
          }}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 1: Intro */}
      {step === 1 && (
        <StepIntro onBack={() => goToStep(0)} onNext={() => goToStep(2)} isLoading={isSavingStep} />
      )}

      {/* Step 2: Category Selector */}
      {step === 2 && (
        <StepCategory
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          onBack={() => goToStep(1)}
          onNext={() => saveDraftAndGoToStep(3)}
          isLoading={isSavingStep || isHydratingDraft}
        />
      )}

      {/* Step 3: Space Type Selector */}
      {step === 3 && (
        <StepPlaceType
          placeTypes={placeTypes}
          selectedPlaceType={selectedPlaceType}
          onSelectPlaceType={setSelectedPlaceType}
          showTotalRooms={onboardingFieldRules.showsTotalPropertyRooms}
          requireTotalRooms={onboardingFieldRules.requiresTotalPropertyRooms}
          totalPropertyRoomsRange={totalPropertyRoomsRange}
          onChangeTotalPropertyRoomsRange={setTotalPropertyRoomsRange}
          onBack={() => goToStep(2)}
          onNext={() => saveDraftAndGoToStep(4)}
          isLoading={isSavingStep || isHydratingDraft}
        />
      )}

      {/* Step 4: Map Location Search */}
      {step === 4 && (
        <StepLocationSearch
          streetAddress={streetAddress}
          city={city}
          country={country}
          coords={coords}
          searchQuery={searchQuery}
          onSearchInputChange={(val) => {
            setSearchQuery(val);
            setStreetAddress(val);
          }}
          onSelectSuggestion={handleSelectSuggestion}
          onLocationChange={handleLocationChange}
          onBack={() => goToStep(3)}
          onNext={() => saveDraftAndGoToStep(5)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 5: Address Form & Interactive Map */}
      {/* Step 5: Address Form & Pin Confirmation ("Is the pin in the right spot?") */}
      {step === 5 && addressView === "form" && (
        <StepAddressConfirm
          country={country}
          setCountry={setCountry}
          shortAddress={shortAddress}
          setShortAddress={setShortAddress}
          aptFloorBldg={aptFloorBldg}
          setAptFloorBldg={setAptFloorBldg}
          streetAddress={streetAddress}
          setStreetAddress={setStreetAddress}
          district={district}
          setDistrict={setDistrict}
          postalCode={postalCode}
          setPostalCode={setPostalCode}
          city={city}
          setCity={setCity}
          showSpecificLocation={showSpecificLocation}
          setShowSpecificLocation={setShowSpecificLocation}
          coords={coords}
          onLocationChange={handleLocationChange}
          showMapPreview={true}
          onBack={() => goToStep(4)}
          onNext={() => {
            const missing: string[] = [];
            if (!streetAddress.trim()) missing.push(t("wizard_req_street_address", "Enter a street address."));
            if (!city.trim()) missing.push(t("wizard_req_city", "Enter a city or town."));
            if (!country.trim()) missing.push(t("wizard_req_country", "Choose a country or region."));
            if (missing.length > 0) {
              setWizardError({ title: t("wizard_error_complete_address", "Complete your address"), messages: missing });
              return;
            }
            setWizardError(null);
            setHasConfirmedLocation(true);
            setAddressView("pin");
            updateUrlForStep(5, undefined, "pin");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          isLoading={isSavingStep}
        />
      )}

      {step === 5 && addressView === "pin" && (
        <StepPinConfirm
          streetAddress={streetAddress}
          aptFloorBldg={aptFloorBldg}
          district={district}
          city={city}
          postalCode={postalCode}
          country={country}
          coords={coords}
          onPinChange={handlePinChange}
          showSpecificLocation={showSpecificLocation}
          setShowSpecificLocation={setShowSpecificLocation}
          onEditAddress={() => {
            setAddressView("form");
            updateUrlForStep(5, undefined, "form");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onBack={() => {
            setAddressView("form");
            updateUrlForStep(5, undefined, "form");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onConfirm={async () => {
            setHasConfirmedLocation(true);
            await saveDraftAndGoToStep(6);
          }}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 6: Property Basics Counters */}
      {step === 6 && (
        <StepBasicsCounters
          guests={guests}
          setGuests={setGuests}
          bedrooms={bedrooms}
          setBedrooms={setBedrooms}
          beds={beds}
          setBeds={setBeds}
          bathrooms={bathrooms}
          setBathrooms={setBathrooms}
          onBack={() => goToStep(5, "pin")}
          onNext={() => saveDraftAndGoToStep(7)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 7: "Make your place to stand out" Intro Screen (Step 2 section badge) */}
      {step === 7 && (
        <StepStandoutIntro
          onBack={() => goToStep(6)}
          onNext={() => saveDraftAndGoToStep(8)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 8: Amenities */}
      {step === 8 && (
        <StepAmenities
          selectedAmenities={selectedAmenities}
          onToggleAmenity={handleToggleAmenity}
          onBack={() => goToStep(7)}
          onNext={() => saveDraftAndGoToStep(9)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 9: Photos Upload */}
      {step === 9 && (
        <StepPhotos
          photos={photos}
          onUpdatePhotos={setPhotos}
          onUploadComplete={async (uploadedPhotos) => {
            // Photo Review is only available after the existing five-photo
            // requirement is met. Pass the freshly uploaded list through so
            // the save cannot use stale React state.
            if (uploadedPhotos.length >= 5) {
              await saveDraftAndGoToStep(10, { photos: uploadedPhotos });
            }
          }}
          onBack={() => goToStep(8)}
          onNext={() => saveDraftAndGoToStep(10)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 10: Photos Review & Management */}
      {step === 10 && (
        <StepPhotoManagement
          photos={photos}
          onUpdatePhotos={setPhotos}
          onBack={() => goToStep(9)}
          onNext={() => saveDraftAndGoToStep(11)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 11: Listing Title */}
      {step === 11 && (
        <StepTitle
          title={title}
          onChangeTitle={setTitle}
          onBack={() => goToStep(10)}
          onNext={() => saveDraftAndGoToStep(12)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 12: House Highlights */}
      {step === 12 && (
        <StepHighlights
          selectedHighlights={selectedHighlights}
          onToggleHighlight={handleToggleHighlight}
          onBack={() => goToStep(11)}
          onNext={() => saveDraftAndGoToStep(13)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 13: Description */}
      {step === 13 && (
        <StepDescription
          description={description}
          onChangeDescription={setDescription}
          onBack={() => goToStep(12)}
          onNext={() => saveDraftAndGoToStep(14)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 14: Finish and publish introduction (Part 3) */}
      {step === 14 && (
        <StepFinishIntro
          onBack={() => goToStep(13)}
          onNext={() => saveDraftAndGoToStep(15)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 15: Booking settings */}
      {step === 15 && (
        <StepBookingSettings
          mode={bookingMode}
          onChange={setBookingMode}
          onBack={() => goToStep(14)}
          onNext={() => saveDraftAndGoToStep(16)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 16: Weekday base price */}
      {step === 16 && (
        <StepPrice
          price={price}
          onChangePrice={setPrice}
          currencySymbol={currencySymbol}
          onBack={() => goToStep(15)}
          onNext={() => saveDraftAndGoToStep(17)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 17: Weekend price & premium */}
      {step === 17 && (
        <StepWeekendPrice
          weekdayPrice={price}
          weekendPrice={weekendPrice}
          onChangeWeekendPrice={setWeekendPrice}
          currencySymbol={currencySymbol}
          onBack={() => goToStep(16)}
          onNext={() => saveDraftAndGoToStep(18)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 18: Discounts */}
      {step === 18 && (
        <StepDiscounts
          selectedDiscounts={selectedDiscounts}
          onToggleDiscount={handleToggleDiscount}
          onBack={() => goToStep(17)}
          onNext={() => saveDraftAndGoToStep(19)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 19: Safety disclosures */}
      {step === 19 && (
        <StepSafety
          selectedSafety={selectedSafety}
          onAnswerSafety={handleAnswerSafety}
          onBack={() => goToStep(18)}
          onNext={() => saveDraftAndGoToStep(isSaudiArabia(country) ? 20 : 21)}
          isLoading={isSavingStep}
        />
      )}

      {/* Step 20: Saudi registration details */}
      {step === 20 && isSaudiArabia(country) && (
        <StepRegistrationDetails
          draftId={draftId}
          initialDetails={registrationDetails}
          onBack={() => goToStep(19)}
          onContinue={handleSaveRegistrationAndContinue}
          isSaving={isSavingRegistration || isSavingStep}
        />
      )}

      {/* Step 21: Final preview, automatic verification and submission */}
      {step === 21 && !isHydratingDraft && (
        <StepLicenseApproval
          draftId={draftId}
          country={country}
          title={title}
          city={city}
          price={price}
          photos={photos}
          category={selectedCategory}
          placeType={selectedPlaceType}
          guests={guests}
          bedrooms={bedrooms}
          beds={beds}
          bathrooms={bathrooms}
          currency={currencySymbol}
          listingStatus={listingStatus}
          onBack={() => goToStep(isSaudiArabia(country) ? 20 : 19)}
          onVerify={handleVerifySaudiLicense}
          onEditRegistration={() => goToStep(20)}
          onSubmit={handleFinalLicenseSubmission}
          onSaveDraft={handleSaveAndExit}
          isPublishing={isPublishing}
          isSavingDraft={isSavingAndExiting}
        />
      )}

      {wizardError && (
        <ModalOverlay className="fixed inset-0 z-99999 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="wizard-error-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
          >
            <div className="mb-5 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-lg text-rose-700">!</div>
              <div className="min-w-0 flex-1">
                <h2 id="wizard-error-title" className="text-lg font-medium text-[#1F1F1F]">
                  {wizardError.title}
                </h2>
                <div className="mt-2 space-y-1.5 text-sm leading-6 text-zinc-600">
                  {wizardError.messages.length === 1 ? (
                    <p>{wizardError.messages[0]}</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-5">
                      {wizardError.messages.map((message) => <li key={message}>{message}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setWizardError(null)}
                className="px-6.75 py-3 rounded-full border border-[#1F1F1F] hover:bg-[#1F1F1F] text-sm font-medium text-[#1F1F1F] hover:text-white  transition-colors delay-300 duration-300 cursor-pointer"
              >
                {t("wizard_btn_close", "Close")}
              </button>
              {errorFixStep !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    setWizardError(null);
                    goToStep(errorFixStep);
                  }}
                  className="rounded-full bg-[#FCDF9C] px-5 py-2.5 text-sm font-medium text-[#1f1f1f] hover:bg-[#1f1f1f] hover:text-white duration-300"
                >
                  {t("wizard_btn_fix_now", "Fix now")}
                </button>
              )}
            </div>
          </section>
        </ModalOverlay>
      )}

    </div>
  );
}
