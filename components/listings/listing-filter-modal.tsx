"use client";

import { useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { AmenityIcon } from "@/components/ui/amenity-icon";
import { CANONICAL_AMENITIES, getAmenityTranslationKey } from "@/lib/constants/amenities";
import { LANGUAGE_OPTIONS } from "@/lib/utils/language-options";
import { useLanguage } from "@/lib/i18n/language-context";
import { LISTING_CURRENCY } from "@/lib/currency";
import {
  formatDisplayFilterPrice,
  getDisplayPriceBounds,
  toPriceQueryParams,
} from "@/lib/listings/price-filter";
import {
  LISTING_TYPE_DEFINITIONS,
  PROPERTY_CATEGORIES,
  getListingTypeLabel,
  getPropertyCategoryLabel,
  getPropertyTypeLabel,
  resolvePropertyCategoryCode,
  type PropertyCategoryCode,
} from "@/lib/constants/property-classification";

export type ListingFilterValues = {
  minPrice?: number;
  maxPrice?: number;
  propertyTypes: string[];
  listingType: "" | "ROOM" | "ENTIRE_PLACE" | "SHARED_ROOM";
  amenities: string[];
  accessibility: string[];
  languages: string[];
  bedrooms: number;
  beds: number;
  bathrooms: number;
  instantBook: boolean;
  featured: boolean;
  pets: boolean;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onApply: (filters: ListingFilterValues) => void;
  initialFilters: ListingFilterValues;
  availablePriceRange?: { min: number; max: number };
  currencyCode?: string;
  currencySymbol: string;
  baseSearchParams: string;
  currentTotal: number;
  isApplying?: boolean;
};

const ADVANCED_FILTER_KEYS = [
  "minPrice", "maxPrice", "propertyType", "propertyTypes", "listingType", "amenities",
  "accessibility", "languages", "bedrooms", "beds", "bathrooms", "instantBook", "featured", "pets",
];

const amenityGroups = [
  { title: "Popular", ids: ["wifi", "tv", "washer", "kitchen", "pool", "hair_dryer"] },
  { title: "Essentials", ids: ["dryer", "air_conditioning", "heating", "workspace", "iron"] },
  { title: "Features", ids: ["hot_tub", "free_parking", "ev_charger", "gym", "bbq_grill", "indoor_fireplace"] },
];

const CATEGORY_ICON_BY_CODE: Record<PropertyCategoryCode, string> = {
  APARTMENT: "flat",
  HOUSE: "house",
  SECONDARY_UNIT: "guestHouse",
  UNIQUE_SPACE: "unique",
  BED_AND_BREAKFAST: "bnb",
  BOUTIQUE_HOTEL: "hotel",
};

const PRIMARY_PROPERTY_TYPES = PROPERTY_CATEGORIES.filter((cat) => cat.active).map((cat) => ({
  id: cat.code,
  label: cat.label,
  icon: CATEGORY_ICON_BY_CODE[cat.code],
}));

const FILTER_LANGUAGE_OPTIONS = LANGUAGE_OPTIONS;

function copyFilters(filters: ListingFilterValues): ListingFilterValues {
  return { ...filters, propertyTypes: [...filters.propertyTypes], amenities: [...filters.amenities], accessibility: [...filters.accessibility], languages: [...filters.languages] };
}

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function filterSignature(filters: ListingFilterValues) {
  return JSON.stringify({
    ...filters,
    propertyTypes: [...filters.propertyTypes].sort(),
    amenities: [...filters.amenities].sort(),
    accessibility: [...filters.accessibility].sort(),
    languages: [...filters.languages].sort(),
  });
}

function FilterPill({ active, children, ...props }: ComponentPropsWithoutRef<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 py-2 text-left text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${active ? "border-[#1f1f1f] bg-[#1f1f1f] text-white [&_svg]:brightness-0 [&_svg]:invert" : "border-[#727272] bg-white text-[#1f1f1f] hover:border-[#1f1f1f]"} ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

function CounterRow({ label, value, onChange, anyLabel = "Any" }: { label: string; value: number; onChange: (value: number) => void; anyLabel?: string }) {
  const { t } = useLanguage();
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <span className="text-sm text-[#1f1f1f] font-normal">{label}</span>
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value === 0} aria-label={t("header_search_decrease_aria", { label }, "Decrease {label}")} className="flex size-7 items-center justify-center rounded-full bg-zinc-100 text-lg font-light text-zinc-700 transition hover:bg-zinc-200 disabled:text-zinc-300">−</button>
        <span className="min-w-7 text-center text-sm text-[#1f1f1f] font-normal">{value === 0 ? anyLabel : value >= 8 ? "8+" : value}</span>
        <button type="button" onClick={() => onChange(Math.min(8, value + 1))} disabled={value >= 8} aria-label={t("header_search_increase_aria", { label }, "Increase {label}")} className="flex size-7 items-center justify-center rounded-full bg-zinc-100 text-lg font-light text-zinc-700 transition hover:bg-zinc-200 disabled:text-zinc-300">+</button>
      </div>
    </div>
  );
}

function PropertyTypeIcon({ type }: { type: string }) {
  const shared = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, className: "size-5" };
  if (type === "flat") return <svg {...shared}><path d="M4 21V5h11v16M15 10h5v11M7 8h2m-2 4h2m-2 4h2m4-8h1m-1 4h1m-7 9v-3h4v3" /></svg>;
  if (type === "guestHouse") return <svg {...shared}><path d="M3 21h18M5 21V6h14v15M3 6h18M8 3v6m8-6v6M8 12h3m2 0h3m-8 4h3m2 0h3" /></svg>;
  if (type === "hotel") return <svg {...shared}><path d="M4 21V5h16v16M7 8h2m3 0h2m3 0h0M7 12h2m3 0h2m3 0h0M10 21v-4h4v4" /></svg>;
  if (type === "unique") return <svg {...shared}><path d="m12 3 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L12 3Z" /></svg>;
  if (type === "bnb") return <svg {...shared}><path d="M4 11h14a3 3 0 0 1 0 6H4v-6Zm0 0V7h14v4M6 21h12M8 3v2m4-2v2" /></svg>;
  return <svg {...shared}><path d="m3 11 9-8 9 8v10H3zM9 21v-6h6v6M8 10h.01M16 10h.01" /></svg>;
}

function ChevronIcon({ open, className = "" }: { open: boolean; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`size-5 text-[#1f1f1f] transition-transform duration-200 ${open ? "rotate-180" : ""} ${className}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function normaliseFilters(
  filters: ListingFilterValues,
  availableMin: number,
  availableMax: number,
  hasPriceRange: boolean,
): ListingFilterValues {
  if (!hasPriceRange) {
    return copyFilters(filters);
  }
  const minPrice = Math.min(Math.max(filters.minPrice ?? availableMin, availableMin), availableMax);
  const maxPrice = Math.max(Math.min(filters.maxPrice ?? availableMax, availableMax), minPrice);
  return {
    ...copyFilters(filters),
    minPrice,
    maxPrice,
  };
}

export function ListingFilterModal({ open, onClose, onApply, initialFilters, availablePriceRange, currencyCode = LISTING_CURRENCY, currencySymbol, baseSearchParams, currentTotal, isApplying = false }: Props) {
  const { availableMin, availableMax, hasPriceRange } = getDisplayPriceBounds(availablePriceRange, currencyCode);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const sliderTrackRef = useRef<HTMLDivElement>(null);
  const accessibilitySectionRef = useRef<HTMLDivElement>(null);
  const languagesSectionRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(open);
  const [draft, setDraft] = useState(() => copyFilters(initialFilters));
  const [minInput, setMinInput] = useState(() => {
    const init = normaliseFilters(initialFilters, availableMin, availableMax, hasPriceRange);
    return hasPriceRange ? String(init.minPrice ?? availableMin) : "";
  });
  const [maxInput, setMaxInput] = useState(() => {
    const init = normaliseFilters(initialFilters, availableMin, availableMax, hasPriceRange);
    return hasPriceRange ? String(init.maxPrice ?? availableMax) : "";
  });
  const [isDraggingRange, setIsDraggingRange] = useState(false);
  const [activeThumb, setActiveThumb] = useState<"min" | "max" | null>(null);
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [showAccessibility, setShowAccessibility] = useState(false);
  const [showLanguages, setShowLanguages] = useState(false);
  const [countState, setCountState] = useState<{ signature: string; count: number | null; error?: boolean } | null>(null);

  // Sync draft state from applied initialFilters whenever the modal opens
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const nextDraft = copyFilters(initialFilters);
      const nextNormalised = normaliseFilters(nextDraft, availableMin, availableMax, hasPriceRange);
      setDraft(nextDraft);
      setMinInput(hasPriceRange ? String(nextNormalised.minPrice ?? availableMin) : "");
      setMaxInput(hasPriceRange ? String(nextNormalised.maxPrice ?? availableMax) : "");
      setCountState(null);
      setIsDraggingRange(false);
      setActiveThumb(null);
    }
    wasOpenRef.current = open;
  }, [open, initialFilters, availableMin, availableMax, hasPriceRange]);

  useEffect(() => {
    if (!isDraggingRange) return;
    const stopDragging = () => setIsDraggingRange(false);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    return () => {
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
    };
  }, [isDraggingRange]);

  const scrollAccordionToTop = (sectionRef: RefObject<HTMLDivElement | null>) => {
    window.requestAnimationFrame(() => {
      const scrollArea = scrollAreaRef.current;
      const section = sectionRef.current;
      if (!scrollArea || !section) return;

      const top = section.getBoundingClientRect().top - scrollArea.getBoundingClientRect().top + scrollArea.scrollTop;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scrollArea.scrollTo({ top: Math.max(0, top - 12), behavior: reducedMotion ? "auto" : "smooth" });
    });
  };

  const toggleAccessibility = () => {
    const willOpen = !showAccessibility;
    setShowAccessibility(willOpen);
    if (willOpen) scrollAccordionToTop(accessibilitySectionRef);
  };

  const toggleLanguages = () => {
    const willOpen = !showLanguages;
    setShowLanguages(willOpen);
    if (willOpen) scrollAccordionToTop(languagesSectionRef);
  };

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      restoreFocusRef.current?.focus();
    };
  }, [open, onClose]);

  const normalisedDraft = useMemo(
    () => normaliseFilters(draft, availableMin, availableMax, hasPriceRange),
    [draft, availableMin, availableMax, hasPriceRange],
  );
  const normalisedInitialFilters = useMemo(
    () => normaliseFilters(initialFilters, availableMin, availableMax, hasPriceRange),
    [initialFilters, availableMin, availableMax, hasPriceRange],
  );
  const draftSignature = useMemo(() => filterSignature(normalisedDraft), [normalisedDraft]);
  const hasDraftChanges = draftSignature !== filterSignature(normalisedInitialFilters);
  const isCounting = hasDraftChanges && !isDraggingRange && countState?.signature !== draftSignature;
  const draftCount = countState?.signature === draftSignature ? countState.count : null;

  const resetPriceToDefault = () => {
    setDraft((previous) => ({
      ...previous,
      minPrice: hasPriceRange ? availableMin : undefined,
      maxPrice: hasPriceRange ? availableMax : undefined,
    }));
    setMinInput(hasPriceRange ? String(availableMin) : "");
    setMaxInput(hasPriceRange ? String(availableMax) : "");
  };

  const clearAll = () => {
    setDraft({
      minPrice: hasPriceRange ? availableMin : undefined,
      maxPrice: hasPriceRange ? availableMax : undefined,
      propertyTypes: [],
      listingType: "",
      amenities: [],
      accessibility: [],
      languages: [],
      bedrooms: 0,
      beds: 0,
      bathrooms: 0,
      instantBook: false,
      featured: false,
      pets: false,
    });
    setMinInput(hasPriceRange ? String(availableMin) : "");
    setMaxInput(hasPriceRange ? String(availableMax) : "");
  };

  useEffect(() => {
    if (!open || !hasDraftChanges || isDraggingRange) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams(baseSearchParams);
      ADVANCED_FILTER_KEYS.forEach((key) => params.delete(key));
      params.delete("page");
      params.set("page", "1");
      params.set("limit", "1");
      params.set("countOnly", "true");
      const { minPrice: queryMinPrice, maxPrice: queryMaxPrice } = toPriceQueryParams({
        minPrice: normalisedDraft.minPrice,
        maxPrice: normalisedDraft.maxPrice,
        availableMin,
        availableMax,
        hasPriceRange,
        displayCurrency: currencyCode,
      });
      if (queryMinPrice !== null) params.set("minPrice", String(queryMinPrice));
      if (queryMaxPrice !== null) params.set("maxPrice", String(queryMaxPrice));
      if (normalisedDraft.propertyTypes.length) params.set("propertyTypes", normalisedDraft.propertyTypes.join(","));
      if (normalisedDraft.listingType) params.set("listingType", normalisedDraft.listingType);
      if (normalisedDraft.amenities.length) params.set("amenities", normalisedDraft.amenities.join(","));
      if (normalisedDraft.accessibility.length) params.set("accessibility", normalisedDraft.accessibility.join(","));
      if (normalisedDraft.languages.length) params.set("languages", normalisedDraft.languages.join(","));
      (["bedrooms", "beds", "bathrooms"] as const).forEach((key) => { if (normalisedDraft[key] > 0) params.set(key, String(normalisedDraft[key])); });
      if (normalisedDraft.instantBook) params.set("instantBook", "true");
      if (normalisedDraft.featured) params.set("featured", "true");
      if (normalisedDraft.pets) params.set("pets", "1");
      try {
        const response = await fetch(`/api/v1/listings?${params}`, { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) {
          if (!controller.signal.aborted) {
            setCountState({ signature: draftSignature, count: null, error: true });
          }
          return;
        }
        const payload = await response.json();
        if (!controller.signal.aborted) {
          setCountState({ signature: draftSignature, count: payload.pagination?.total ?? payload.total ?? 0 });
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setCountState({ signature: draftSignature, count: null, error: true });
        }
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, hasDraftChanges, isDraggingRange, baseSearchParams, normalisedDraft, draftSignature, availableMin, availableMax, hasPriceRange, currencyCode]);

  const { t } = useLanguage();
  if (!open) return null;
  const amenityById = new Map(CANONICAL_AMENITIES.map((amenity) => [amenity.id, amenity]));
  const extraAmenities = CANONICAL_AMENITIES.filter((amenity) => !amenityGroups.flatMap((group) => group.ids).includes(amenity.id) && amenity.category !== "accessibility");
  const accessibilityAmenities = CANONICAL_AMENITIES.filter((amenity) => amenity.category === "accessibility");
  const shownCount = hasDraftChanges ? (draftCount ?? currentTotal) : currentTotal;

  const updateSliderPrice = (key: "minPrice" | "maxPrice", rawValue: string) => {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) return;
    const bounded = Math.min(availableMax, Math.max(availableMin, Math.round(value)));
    if (key === "minPrice") {
      const nextMin = Math.min(bounded, normalisedDraft.maxPrice ?? availableMax);
      setDraft((previous) => ({ ...previous, minPrice: nextMin }));
      setMinInput(String(nextMin));
    } else {
      const nextMax = Math.max(bounded, normalisedDraft.minPrice ?? availableMin);
      setDraft((previous) => ({ ...previous, maxPrice: nextMax }));
      setMaxInput(String(nextMax));
    }
  };

  const handleTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasPriceRange || !sliderTrackRef.current) return;
    const target = event.target as HTMLElement | null;
    if (target?.tagName === "INPUT") return;
    const rect = sliderTrackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const clickedValue = Math.round(availableMin + ratio * (availableMax - availableMin));
    const currentMin = normalisedDraft.minPrice ?? availableMin;
    const currentMax = normalisedDraft.maxPrice ?? availableMax;
    const distToMin = Math.abs(clickedValue - currentMin);
    const distToMax = Math.abs(clickedValue - currentMax);
    if (distToMin <= distToMax && clickedValue <= currentMax) {
      setActiveThumb("min");
      updateSliderPrice("minPrice", String(clickedValue));
    } else {
      setActiveThumb("max");
      updateSliderPrice("maxPrice", String(clickedValue));
    }
  };

  const handleManualInputChange = (key: "minPrice" | "maxPrice", rawValue: string) => {
    const digits = rawValue.replace(/[^0-9]/g, "");
    if (key === "minPrice") {
      setMinInput(digits);
      if (digits !== "") {
        const parsed = Number(digits);
        const currentMax = normalisedDraft.maxPrice ?? availableMax;
        if (Number.isFinite(parsed) && parsed >= availableMin && parsed <= currentMax) {
          setDraft((previous) => ({ ...previous, minPrice: parsed }));
        }
      }
    } else {
      setMaxInput(digits);
      if (digits !== "") {
        const parsed = Number(digits);
        const currentMin = normalisedDraft.minPrice ?? availableMin;
        if (Number.isFinite(parsed) && parsed <= availableMax && parsed >= currentMin) {
          setDraft((previous) => ({ ...previous, maxPrice: parsed }));
        }
      }
    }
  };

  const commitPriceInput = (key: "minPrice" | "maxPrice") => {
    if (!hasPriceRange) return;
    if (key === "minPrice") {
      const currentMax = normalisedDraft.maxPrice ?? availableMax;
      if (minInput.trim() === "") {
        setDraft((previous) => ({ ...previous, minPrice: availableMin }));
        setMinInput(String(availableMin));
        return;
      }
      const parsed = Number(minInput);
      const clamped = Number.isFinite(parsed)
        ? Math.min(Math.max(Math.round(parsed), availableMin), currentMax)
        : availableMin;
      setDraft((previous) => ({ ...previous, minPrice: clamped }));
      setMinInput(String(clamped));
    } else {
      const currentMin = normalisedDraft.minPrice ?? availableMin;
      if (maxInput.trim() === "") {
        setDraft((previous) => ({ ...previous, maxPrice: availableMax }));
        setMaxInput(String(availableMax));
        return;
      }
      const parsed = Number(maxInput);
      const clamped = Number.isFinite(parsed)
        ? Math.max(Math.min(Math.round(parsed), availableMax), currentMin)
        : availableMax;
      setDraft((previous) => ({ ...previous, maxPrice: clamped }));
      setMaxInput(String(clamped));
    }
  };

  const handleManualInputKeyDown = (key: "minPrice" | "maxPrice", event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      commitPriceInput(key);
    }
  };

  const handleApplyClick = () => {
    if (!hasPriceRange) {
      onApply(normalisedDraft);
      return;
    }
    const rawMin = minInput.trim() === "" ? availableMin : Number(minInput);
    const rawMax = maxInput.trim() === "" ? availableMax : Number(maxInput);
    const clampedMin = Number.isFinite(rawMin)
      ? Math.min(Math.max(Math.round(rawMin), availableMin), availableMax)
      : (normalisedDraft.minPrice ?? availableMin);
    const clampedMax = Number.isFinite(rawMax)
      ? Math.max(Math.min(Math.round(rawMax), availableMax), clampedMin)
      : Math.max(normalisedDraft.maxPrice ?? availableMax, clampedMin);
    onApply({
      ...normalisedDraft,
      minPrice: clampedMin,
      maxPrice: clampedMax,
    });
  };

  const getFilterTypeDisplayLabel = (rawType: string) => {
    const catCode = resolvePropertyCategoryCode(rawType);
    if (catCode) return getPropertyCategoryLabel(catCode, t);
    return getPropertyTypeLabel(rawType, t);
  };
  const languageLabels = new Map(FILTER_LANGUAGE_OPTIONS.map((language) => [language.id, language.name]));
  const selectedFilters: Array<{ id: string; label: string; clear: () => void }> = [];
  const priceChanged = hasPriceRange
    ? (normalisedDraft.minPrice ?? availableMin) > availableMin || (normalisedDraft.maxPrice ?? availableMax) < availableMax
    : normalisedDraft.minPrice !== undefined || normalisedDraft.maxPrice !== undefined;
  if (priceChanged) {
    const draftMin = normalisedDraft.minPrice ?? availableMin;
    const draftMax = normalisedDraft.maxPrice ?? availableMax;
    const hasMinFilter = hasPriceRange ? draftMin > availableMin : normalisedDraft.minPrice !== undefined;
    const hasMaxFilter = hasPriceRange ? draftMax < availableMax : normalisedDraft.maxPrice !== undefined;
    const label = hasMinFilter && hasMaxFilter
      ? `${formatDisplayFilterPrice(draftMin, currencyCode)} – ${formatDisplayFilterPrice(draftMax, currencyCode)}`
      : hasMinFilter
        ? t("listings_from_price", { price: formatDisplayFilterPrice(draftMin, currencyCode) }, `From ${formatDisplayFilterPrice(draftMin, currencyCode)}`)
        : t("listings_up_to_price", { price: formatDisplayFilterPrice(draftMax, currencyCode) }, `Up to ${formatDisplayFilterPrice(draftMax, currencyCode)}`);
    selectedFilters.push({ id: "price", label, clear: resetPriceToDefault });
  }
  if (normalisedDraft.listingType) selectedFilters.push({ id: "listingType", label: getListingTypeLabel(normalisedDraft.listingType, t), clear: () => setDraft((previous) => ({ ...previous, listingType: "" })) });
  normalisedDraft.propertyTypes.forEach((type) => selectedFilters.push({ id: `type-${type}`, label: getFilterTypeDisplayLabel(type), clear: () => setDraft((previous) => ({ ...previous, propertyTypes: previous.propertyTypes.filter((item) => item !== type) })) }));
  const getAccessibilityLabel = (amenityId: string, fallback: string) => {
    switch (amenityId) {
      case "elevator": return t("listings_elevator", "Elevator");
      case "step_free_entrance": return t("listings_step_free_entrance", "Step-free guest entrance");
      case "step_free_path": return t("listings_step_free_path", "Step-free path to entrance");
      case "accessible_parking": return t("listings_accessible_parking", "Accessible parking spot");
      case "wide_entrance": return t("listings_wide_entrance", "Guest entrance wider than 32 inches");
      case "wide_hallways": return t("listings_wide_hallways", "Wide hallways");
      case "step_free_bedroom": return t("listings_step_free_bedroom", "Step-free bedroom access");
      case "step_free_bathroom": return t("listings_step_free_bathroom", "Step-free bathroom access");
      case "grab_rails": return t("listings_grab_rails", "Grab rails in bathroom");
      case "roll_in_shower": return t("listings_roll_in_shower", "Roll-in shower");
      case "shower_chair": return t("listings_shower_chair", "Shower chair");
      default: return fallback;
    }
  };

  (["bedrooms", "beds", "bathrooms"] as const).forEach((key) => {
    const value = normalisedDraft[key];
    const roomLabel = key === "bedrooms"
      ? t("listings_bedrooms", "Bedrooms")
      : key === "beds"
        ? t("listings_beds", "Beds")
        : t("listings_bathrooms", "Bathrooms");
    if (value > 0) selectedFilters.push({ id: key, label: `${value >= 8 ? "8" : value}+ ${roomLabel.toLowerCase()}`, clear: () => setDraft((previous) => ({ ...previous, [key]: 0 })) });
  });
  const getAmenityLabel = (amenityId: string, fallback: string) => {
    const key = getAmenityTranslationKey(amenityId) as keyof typeof import("@/messages/en.json");
    const translated = t(key);
    return translated && translated !== key ? translated : fallback;
  };

  normalisedDraft.amenities.forEach((amenityId) => selectedFilters.push({ id: `amenity-${amenityId}`, label: getAmenityLabel(amenityId, amenityById.get(amenityId)?.label ?? amenityId), clear: () => setDraft((previous) => ({ ...previous, amenities: previous.amenities.filter((item) => item !== amenityId) })) }));
  normalisedDraft.accessibility.forEach((featureId) => selectedFilters.push({ id: `accessibility-${featureId}`, label: getAccessibilityLabel(featureId, amenityById.get(featureId)?.label ?? featureId), clear: () => setDraft((previous) => ({ ...previous, accessibility: previous.accessibility.filter((item) => item !== featureId) })) }));
  normalisedDraft.languages.forEach((languageId) => selectedFilters.push({ id: `language-${languageId}`, label: languageLabels.get(languageId) ?? languageId, clear: () => setDraft((previous) => ({ ...previous, languages: previous.languages.filter((item) => item !== languageId) })) }));
  if (normalisedDraft.instantBook) selectedFilters.push({ id: "instantBook", label: t("listings_instant_book", "Instant Book"), clear: () => setDraft((previous) => ({ ...previous, instantBook: false })) });
  if (normalisedDraft.pets) selectedFilters.push({ id: "pets", label: t("listings_allows_pets", "Allows pets"), clear: () => setDraft((previous) => ({ ...previous, pets: false })) });
  if (normalisedDraft.featured) selectedFilters.push({ id: "featured", label: t("listings_guest_favourite", "Guest favourite"), clear: () => setDraft((previous) => ({ ...previous, featured: false })) });

  return (
    <ModalOverlay className="fixed inset-0 z-9999 flex items-end justify-center bg-black/45 sm:items-center sm:px-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="listing-filter-title" className="flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-[28px]">
        <header className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-5 py-4 sm:px-6">
          <h2 id="listing-filter-title" className="md:text-2xl text-xl font-medium text-[#1f1f1f]">{t("listings_filters", "Filters")}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("listings_close_filters_aria", "Close filters")} className="cursor-pointer p-1 text-lg font-medium text-[#1f1f1f] hover:text-[#727272] focus-visible:outline-none focus-visible:outline-[#1f1f1f]">✕</button>
        </header>
        {selectedFilters.length > 0 && (
          <section aria-label={t("listings_selected_filters_aria", "Selected filters")} className="shrink-0 border-b border-zinc-200 px-5 py-4 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h3 className="text-base font-medium text-[#1F1F1F]">{t("listings_selected", "Selected")}</h3>
              <button type="button" onClick={clearAll} className="text-sm font-medium underline underline-offset-2 hover:text-[#727272] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-none">{t("listings_clear_all", "Clear all")}</button>
            </div>
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto pr-1">
              {selectedFilters.map((filter) => <button key={filter.id} type="button" onClick={filter.clear} aria-label={t("listings_remove_filter_aria", { label: filter.label }, "Remove {label} filter")} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#727272] px-3 text-sm font-medium text-[#1F1F1F] transition hover:bg-zinc-50 focus-visible:outline-none"><span>{filter.label}</span><span aria-hidden="true">×</span></button>)}
            </div>
          </section>
        )}

        <div ref={scrollAreaRef} className="min-h-0 flex-1 overflow-y-auto scroll-smooth px-5 pb-8 sm:px-6">
          <div className="border-b border-zinc-200 py-7">
            <h3 className="mb-4 text-lg font-medium text-[#1F1F1F]">{t("listings_type_of_place", "Type of place")}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 rounded-xl border border-zinc-300 p-1 gap-1" role="radiogroup" aria-label={t("listings_type_of_place", "Type of place")}>
              {([
                ["", t("listings_any_type", "Any type")],
                ...LISTING_TYPE_DEFINITIONS.map((lt) => [lt.code, getListingTypeLabel(lt.code, t)] as const),
              ] as const).map(([value, label]) => <button key={value || "any"} type="button" role="radio" aria-checked={draft.listingType === value} onClick={() => setDraft((previous) => ({ ...previous, listingType: value }))} className={`min-h-10 rounded-lg px-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${draft.listingType === value ? "border border-zinc-950 bg-white shadow-sm" : "border border-transparent hover:bg-zinc-50"}`}>{label}</button>)}
            </div>
          </div>

          <div className="border-b border-zinc-200 py-7">
            <h3 className="text-lg font-medium text-[#1F1F1F]">{t("listings_price_range", "Price range")}</h3>
            <p className="mt-1 text-sm text-[#727272]">{t("listings_price_subtitle", "Nightly price, before taxes and fees")}</p>
            {hasPriceRange ? (() => {
              const sliderMinVal = normalisedDraft.minPrice ?? availableMin;
              const sliderMaxVal = normalisedDraft.maxPrice ?? availableMax;
              const rangeSpan = availableMax - availableMin;
              const minZIndex =
                sliderMinVal >= availableMax
                  ? "z-30"
                  : sliderMaxVal <= availableMin
                    ? "z-20"
                    : sliderMinVal === sliderMaxVal
                      ? sliderMinVal > (availableMin + availableMax) / 2
                        ? "z-30"
                        : "z-20"
                      : activeThumb === "min"
                        ? "z-30"
                        : "z-20";
              const maxZIndex = minZIndex === "z-30" ? "z-20" : "z-30";

              return <>
              <div className="mt-7 h-14 border-b border-zinc-300" aria-hidden="true"><div className="flex h-full items-end gap-1">{Array.from({ length: 32 }, (_, index) => <span key={index} className="flex-1 rounded-t bg-zinc-300" style={{ height: `${18 + Math.round(70 * Math.sin((index / 31) * Math.PI))}%` }} />)}</div></div>
              <div ref={sliderTrackRef} onPointerDown={handleTrackPointerDown} className="relative mt-1 h-9 touch-none cursor-pointer">
                <div className="pointer-events-none absolute top-4 h-1 rounded bg-zinc-200" style={{ left: 0, right: 0 }} />
                <div className="pointer-events-none absolute top-4 h-1 rounded bg-zinc-950" style={{ left: `${((sliderMinVal - availableMin) / rangeSpan) * 100}%`, right: `${100 - ((sliderMaxVal - availableMin) / rangeSpan) * 100}%` }} />
                <input
                  type="range"
                  min={availableMin}
                  max={availableMax}
                  step={1}
                  value={sliderMinVal}
                  onPointerDown={() => { setActiveThumb("min"); setIsDraggingRange(true); }}
                  onChange={(event) => updateSliderPrice("minPrice", event.target.value)}
                  aria-label={t("listings_min_price_aria", "Minimum price")}
                  className={`pointer-events-none absolute inset-0 ${minZIndex} h-9 w-full appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:mt-[-6px] [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-300 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-track]:h-1 [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-zinc-300 [&::-moz-range-thumb]:bg-white`}
                />
                <input
                  type="range"
                  min={availableMin}
                  max={availableMax}
                  step={1}
                  value={sliderMaxVal}
                  onPointerDown={() => { setActiveThumb("max"); setIsDraggingRange(true); }}
                  onChange={(event) => updateSliderPrice("maxPrice", event.target.value)}
                  aria-label={t("listings_max_price_aria", "Maximum price")}
                  className={`pointer-events-none absolute inset-0 ${maxZIndex} h-9 w-full appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:mt-[-6px] [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-300 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-track]:h-1 [&::-moz-range-track]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-zinc-300 [&::-moz-range-thumb]:bg-white`}
                />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {([
                  ["minPrice", t("listings_minimum", "Minimum"), minInput],
                  ["maxPrice", t("listings_maximum", "Maximum"), maxInput],
                ] as const).map(([key, label, inputValue]) => (
                  <label key={key} className="rounded-xl border border-zinc-300 px-3 py-2 focus-within:border-zinc-950 focus-within:ring-1 focus-within:ring-zinc-950">
                    <span className="block text-[11px] font-medium text-[#727272]">{label}</span>
                    <span className="mt-0.5 flex items-center gap-1">
                      <span className="text-sm text-[#727272]">{currencySymbol}</span>
                      <input
                        inputMode="numeric"
                        aria-label={label}
                        value={inputValue}
                        onChange={(event) => handleManualInputChange(key, event.target.value)}
                        onBlur={() => commitPriceInput(key)}
                        onKeyDown={(event) => handleManualInputKeyDown(key, event)}
                        className="min-w-0 w-full bg-transparent text-sm font-medium outline-none"
                      />
                    </span>
                  </label>
                ))}
              </div>
            </>;
            })() : <p className="mt-5 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-600">{t("listings_price_controls_unavailable", "Price controls become available when matching homes have prices.")}</p>}
          </div>

          <div className="space-y-4 border-b border-zinc-200 py-7">
            <h2 className="text-lg font-medium text-[#1f1f1f]">{t("listings_rooms_and_beds", "Rooms and beds")}</h2>
            <CounterRow label={t("listings_bedrooms", "Bedrooms")} value={draft.bedrooms} anyLabel={t("listings_any", "Any")} onChange={(bedrooms) => setDraft((previous) => ({ ...previous, bedrooms }))} />
            <CounterRow label={t("listings_beds", "Beds")} value={draft.beds} anyLabel={t("listings_any", "Any")} onChange={(beds) => setDraft((previous) => ({ ...previous, beds }))} />
            <CounterRow label={t("listings_bathrooms", "Bathrooms")} value={draft.bathrooms} anyLabel={t("listings_any", "Any")} onChange={(bathrooms) => setDraft((previous) => ({ ...previous, bathrooms }))} />
          </div>

          <div className="border-b border-zinc-200 py-7">
            <h2 className="mb-4 text-lg font-medium text-[#1f1f1f]">{t("listings_property_type", "Property type")}</h2>
            <div className="flex flex-wrap gap-2">
              {PRIMARY_PROPERTY_TYPES.map((propertyType) => {
                const label = getPropertyCategoryLabel(propertyType.id, t);
                return (
                  <button key={propertyType.id} type="button" aria-pressed={draft.propertyTypes.includes(propertyType.id)} onClick={() => setDraft((previous) => ({ ...previous, propertyTypes: toggle(previous.propertyTypes, propertyType.id) }))} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${draft.propertyTypes.includes(propertyType.id) ? "border-zinc-950 bg-zinc-950 text-white [&_svg]:brightness-0 [&_svg]:invert" : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-700"}`}><PropertyTypeIcon type={propertyType.icon} />{label}</button>
                );
              })}
            </div>
          </div>

          <div className="border-b border-zinc-200 py-7">
            <h2 className="mb-5 text-lg font-medium text-[#1f1f1f]">{t("listings_amenities", "Amenities")}</h2>
            <div className="space-y-5">{amenityGroups.map((group) => <div key={group.title}><h3 className="mb-2.5 text-base font-medium text-[#727272]">{group.title === "Popular" ? t("listings_popular", "Popular") : group.title === "Essentials" ? t("listings_essentials", "Essentials") : group.title === "Features" ? t("listings_features", "Features") : group.title}</h3><div className="flex flex-wrap gap-2">{group.ids.map((id) => amenityById.get(id)).filter(Boolean).map((amenity) => <FilterPill key={amenity!.id} active={draft.amenities.includes(amenity!.id)} onClick={() => setDraft((previous) => ({ ...previous, amenities: toggle(previous.amenities, amenity!.id) }))}><AmenityIcon id={amenity!.id} className="size-4" />{getAmenityLabel(amenity!.id, amenity!.label)}</FilterPill>)}</div></div>)}</div>
            {showAllAmenities && <div className="mt-5 flex flex-wrap gap-2">{extraAmenities.map((amenity) => <FilterPill key={amenity.id} active={draft.amenities.includes(amenity.id)} onClick={() => setDraft((previous) => ({ ...previous, amenities: toggle(previous.amenities, amenity.id) }))}><AmenityIcon id={amenity.id} className="size-4" />{getAmenityLabel(amenity.id, amenity.label)}</FilterPill>)}</div>}
            <button type="button" onClick={() => setShowAllAmenities((value) => !value)} className="mt-5 text-sm font-medium underline underline-offset-2 hover:text-zinc-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{showAllAmenities ? t("listings_show_less", "Show less") : t("listings_show_more", "Show more")}</button>
          </div>

          <div className="border-b border-zinc-200 py-7">
            <h2 className="mb-4 text-lg font-medium text-[#1f1f1f]">{t("listings_booking_options", "Booking options")}</h2>
            <div className="flex flex-wrap gap-2">
              <FilterPill active={draft.instantBook} onClick={() => setDraft((previous) => ({ ...previous, instantBook: !previous.instantBook }))}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="m13 2-9 12h7l-1 8 9-12h-7z" /></svg>{t("listings_instant_book", "Instant Book")}</FilterPill>
              <FilterPill active={draft.amenities.includes("self_check_in")} onClick={() => setDraft((previous) => ({ ...previous, amenities: toggle(previous.amenities, "self_check_in") }))}><AmenityIcon id="self_check_in" className="size-4" />{t("listings_self_check_in", "Self check-in")}</FilterPill>
              <FilterPill active={draft.pets} onClick={() => setDraft((previous) => ({ ...previous, pets: !previous.pets }))}><AmenityIcon id="pet_friendly" className="size-4" />{t("listings_allows_pets", "Allows pets")}</FilterPill>
              <FilterPill active={draft.featured} onClick={() => setDraft((previous) => ({ ...previous, featured: !previous.featured }))}>★ {t("listings_guest_favourite", "Guest favourite")}</FilterPill>
            </div>
          </div>

          <div ref={accessibilitySectionRef} className="border-b border-zinc-200 py-7">
            <button type="button" onClick={toggleAccessibility} aria-expanded={showAccessibility} aria-controls="filter-accessibility-content" className="flex w-full cursor-pointer items-center justify-between text-left text-lg font-medium text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{t("listings_accessibility_features", "Accessibility features")} <ChevronIcon open={showAccessibility} /></button>
            {showAccessibility && <div id="filter-accessibility-content" className="mt-3 grid animate-in fade-in slide-in-from-top-1 duration-200 gap-0 sm:grid-cols-2">{accessibilityAmenities.map((amenity) => <label key={amenity.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[#1f1f1f] font-normal"><input type="checkbox" checked={draft.accessibility.includes(amenity.id)} onChange={() => setDraft((previous) => ({ ...previous, accessibility: toggle(previous.accessibility, amenity.id) }))} className="size-5 rounded border-zinc-400 text-zinc-950 focus:ring-zinc-950 accent-[#1f1f1f]" />{getAccessibilityLabel(amenity.id, amenity.label)}</label>)}</div>}
          </div>

          <div ref={languagesSectionRef} className="border-b border-zinc-200 py-7">
            <button type="button" onClick={toggleLanguages} aria-expanded={showLanguages} aria-controls="filter-languages-content" className="flex w-full cursor-pointer items-center justify-between text-left text-lg font-medium text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{t("listings_host_languages", "Host languages")} <ChevronIcon open={showLanguages} /></button>
            {showLanguages && <div id="filter-languages-content" className="mt-3 grid max-h-72 animate-in fade-in slide-in-from-top-1 duration-200 overflow-y-auto pr-1 sm:grid-cols-2">{FILTER_LANGUAGE_OPTIONS.map((language) => <label key={language.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[#1f1f1f] font-normal"><input type="checkbox" checked={draft.languages.includes(language.id)} onChange={() => setDraft((previous) => ({ ...previous, languages: toggle(previous.languages, language.id) }))} className="size-5 rounded border-zinc-400 text-zinc-950 focus:ring-zinc-950 accent-[#1f1f1f]" />{language.nativeName && language.nativeName !== language.name ? `${language.name} (${language.nativeName})` : language.name}</label>)}</div>}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-zinc-200 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <button type="button" onClick={clearAll} className="text-sm font-medium underline underline-offset-2 hover:text-zinc-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{t("listings_clear_all", "Clear all")}</button>
          <button type="button" disabled={isApplying || (hasDraftChanges && isCounting)} onClick={handleApplyClick} className="min-h-12 rounded-full bg-[#FCDF9C] px-5 text-sm font-medium text-[#1f1f1f] hover:text-white transition hover:bg-[#1f1f1f] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:outline-offset-2 focus-visible:outline-zinc-950">{hasDraftChanges && isCounting ? t("listings_finding_places", "Finding places…") : shownCount === 1 ? t("listings_show_place", { count: shownCount }, "Show 1 place") : t("listings_show_places", { count: shownCount.toLocaleString() }, `Show ${shownCount.toLocaleString()} places`)}</button>
        </footer>
      </section>
    </ModalOverlay>
  );
}
