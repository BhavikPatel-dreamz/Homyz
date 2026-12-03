"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  Suspense,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import type {
  SuggestionLocationItem,
  SelectedLocationData,
  GuestCounts,
  DatePreferences,
  SearchFieldTab,
  RecentSearchItem,
} from "./header-types";
import {
  saveLastSearch,
  saveRecentSearchContext,
  getRecentSearchContexts,
  LEGACY_RECENT_KEY,
} from "@/lib/storage/client-history";
import { useLanguage } from "@/lib/i18n/language-context";
import { persistVisitorCountry } from "@/lib/location/visitor-country-client";

export const initialDatePreferences: DatePreferences = {
  mode: "dates",
  tolerance: 0,
  stay: "Weekend",
  months: [],
};

export function formatShortDate(dateStr?: string | null, locale = "en-US"): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString(locale, { month: "short", day: "numeric" });
    }
  }
  return dateStr;
}

interface HeaderSearchContextValue {
  // Field values (draft / editing)
  destination: string;
  setDestination: (val: string) => void;
  updateDestinationInput: (val: string) => void;
  selectedLocation: SelectedLocationData | null;
  setSelectedLocation: (loc: SelectedLocationData | null) => void;
  checkIn: string;
  setCheckIn: (val: string) => void;
  checkOut: string;
  setCheckOut: (val: string) => void;
  datePreferences: DatePreferences;
  setDatePreferences: React.Dispatch<React.SetStateAction<DatePreferences>>;
  guests: GuestCounts;
  setGuests: React.Dispatch<React.SetStateAction<GuestCounts>>;
  updateGuestCount: (category: keyof GuestCounts, delta: number) => void;

  // Active field and expanded state
  activeField: SearchFieldTab | null;
  setActiveField: (field: SearchFieldTab | null) => void;
  isExpanded: boolean;
  setIsExpanded: (expanded: boolean) => void;
  isMobileSearchOpen: boolean;
  setIsMobileSearchOpen: (open: boolean) => void;

  // Autocomplete and Suggestions
  suggestions: {
    primaryCity?: SuggestionLocationItem | null;
    places?: SuggestionLocationItem[];
    districts?: SuggestionLocationItem[];
    cities?: SuggestionLocationItem[];
    properties?: Array<{ id: string; title: string; city?: string }>;
  } | null;
  isLoadingSuggestions: boolean;
  recentSearches: RecentSearchItem[];
  isLocating: boolean;

  // Actions
  handleSelectSuggestion: (item: SuggestionLocationItem | string) => void;
  handleUseCurrentLocation: () => Promise<void>;
  clearDestination: () => void;
  executeSearch: (overrides?: {
    destination?: string;
    location?: SelectedLocationData | null;
    checkIn?: string;
    checkOut?: string;
    guests?: GuestCounts;
  }) => void;

  // Formatted compact summaries
  compactDestination: string;
  compactDates: string;
  compactGuests: string;
  totalGuests: number;
}

const defaultContextValue: HeaderSearchContextValue = {
  destination: "",
  setDestination: () => {},
  updateDestinationInput: () => {},
  selectedLocation: null,
  setSelectedLocation: () => {},
  checkIn: "",
  setCheckIn: () => {},
  checkOut: "",
  setCheckOut: () => {},
  datePreferences: initialDatePreferences,
  setDatePreferences: () => {},
  guests: { adults: 0, children: 0, infants: 0, pets: 0 },
  setGuests: () => {},
  updateGuestCount: () => {},
  activeField: null,
  setActiveField: () => {},
  isExpanded: false,
  setIsExpanded: () => {},
  isMobileSearchOpen: false,
  setIsMobileSearchOpen: () => {},
  suggestions: null,
  isLoadingSuggestions: false,
  recentSearches: [],
  isLocating: false,
  handleSelectSuggestion: () => {},
  handleUseCurrentLocation: async () => {},
  clearDestination: () => {},
  executeSearch: () => {},
  compactDestination: "Anywhere",
  compactDates: "Any week",
  compactGuests: "Add guests",
  totalGuests: 0,
};

const HeaderSearchContext = createContext<HeaderSearchContextValue>(defaultContextValue);

function HeaderSearchInnerProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t, language } = useLanguage();
  const locale = language === "ar" ? "ar-EG" : language === "hi" ? "hi-IN" : language || "en-US";

  // Extract initial parameters from URL
  const urlDestination =
    searchParams?.get("destination") ||
    searchParams?.get("location") ||
    searchParams?.get("city") ||
    searchParams?.get("placeName") ||
    "";
  const urlCheckIn =
    searchParams?.get("checkIn") ||
    searchParams?.get("checkin") ||
    searchParams?.get("startDate") ||
    "";
  const urlCheckOut =
    searchParams?.get("checkOut") ||
    searchParams?.get("checkout") ||
    searchParams?.get("endDate") ||
    "";
  const urlGuests = parseInt(searchParams?.get("guests") || "0", 10);
  const urlAdults = parseInt(searchParams?.get("adults") || "0", 10);
  const urlChildren = parseInt(searchParams?.get("children") || "0", 10);
  const urlInfants = parseInt(searchParams?.get("infants") || "0", 10);
  const urlPets = parseInt(searchParams?.get("pets") || "0", 10);
  const urlLat = searchParams?.get("lat") ? parseFloat(searchParams?.get("lat")!) : undefined;
  const urlLng = searchParams?.get("lng") ? parseFloat(searchParams?.get("lng")!) : undefined;
  const urlPlaceId = searchParams?.get("placeId") || undefined;
  const urlLocationType = searchParams?.get("locationType") || undefined;
  const urlCountry = searchParams?.get("country") || "";
  const urlFullAddress = searchParams?.get("fullAddress") || urlDestination;
  const urlQueryKey = searchParams?.toString() ?? "";

  // Local Draft States
  const [destination, setDestination] = useState<string>(urlDestination);
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocationData | null>(
    urlLat && urlLng
      ? {
          name: urlDestination,
          fullAddress: urlFullAddress,
          city: searchParams?.get("city") || urlDestination,
          country: urlCountry,
          latitude: urlLat,
          longitude: urlLng,
          locationType: urlLocationType || "city",
          providerPlaceId: urlPlaceId || "",
        }
      : null
  );
  const [checkIn, setCheckIn] = useState<string>(urlCheckIn);
  const [checkOut, setCheckOut] = useState<string>(urlCheckOut);
  const [datePreferences, setDatePreferences] = useState<DatePreferences>(initialDatePreferences);
  const [guests, setGuests] = useState<GuestCounts>({
    adults: urlAdults > 0 ? urlAdults : urlGuests > 0 ? urlGuests : 0,
    children: urlChildren > 0 ? urlChildren : 0,
    infants: urlInfants > 0 ? urlInfants : 0,
    pets: urlPets > 0 ? urlPets : 0,
  });

  // UI Interactive States
  const [activeField, setActiveField] = useState<SearchFieldTab | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState<boolean>(false);

  // Autocomplete Suggestions & Recent Searches
  const [suggestions, setSuggestions] = useState<{
    primaryCity?: SuggestionLocationItem | null;
    places?: SuggestionLocationItem[];
    districts?: SuggestionLocationItem[];
    cities?: SuggestionLocationItem[];
    properties?: Array<{ id: string; title: string; city?: string }>;
  } | null>(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState<boolean>(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const isLocatingRef = useRef<boolean>(false);
  const prevUrlQueryKeyRef = useRef<string | null>(null);

  // Sync state only when serialized URL search params change (e.g. navigation / back / forward),
  // never on object reference churn while typing.
  useEffect(() => {
    if (prevUrlQueryKeyRef.current === urlQueryKey) {
      return;
    }
    prevUrlQueryKeyRef.current = urlQueryKey;
    const params = new URLSearchParams(urlQueryKey);
    setDestination(urlDestination);
    setCheckIn(urlCheckIn);
    setCheckOut(urlCheckOut);
    setGuests({
      adults: urlAdults > 0 ? urlAdults : urlGuests > 0 ? urlGuests : 0,
      children: urlChildren > 0 ? urlChildren : 0,
      infants: urlInfants > 0 ? urlInfants : 0,
      pets: urlPets > 0 ? urlPets : 0,
    });
    if (urlLat && urlLng) {
      setSelectedLocation({
        name: urlDestination,
        fullAddress: params.get("fullAddress") || urlDestination,
        city: params.get("city") || urlDestination,
        country: params.get("country") || "",
        latitude: urlLat,
        longitude: urlLng,
        locationType: urlLocationType || "city",
        providerPlaceId: urlPlaceId || "",
      });
    } else if (!urlDestination) {
      setSelectedLocation(null);
    }
  }, [
    urlQueryKey,
    urlDestination,
    urlCheckIn,
    urlCheckOut,
    urlGuests,
    urlAdults,
    urlChildren,
    urlInfants,
    urlPets,
    urlLat,
    urlLng,
    urlPlaceId,
    urlLocationType,
  ]);

  // Load recent searches from client storage
  const loadRecentSearches = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const contexts = getRecentSearchContexts();
      if (contexts.length > 0) {
        const mapped: RecentSearchItem[] = contexts.map((c, idx) => ({
          id: c.placeId || `recent-${idx}-${c.query}`,
          displayName: c.displayName || c.city || c.query,
          city: c.city,
          checkIn: c.checkIn,
          checkOut: c.checkOut,
          guests: c.guests,
          latitude: c.latitude,
          longitude: c.longitude,
          placeId: c.placeId,
          locationType: c.placeType,
        }));
        setRecentSearches(mapped.slice(0, 5));
        return;
      }
      const legacyRaw = localStorage.getItem(LEGACY_RECENT_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed)) {
          setRecentSearches(
            parsed.slice(0, 5).map((term, i) => ({
              id: `legacy-${i}-${term}`,
              displayName: term,
            }))
          );
        }
      }
    } catch {
      // storage unavailable
    }
  }, []);

  useEffect(() => {
    loadRecentSearches();
  }, [loadRecentSearches]);

  // Fetch location autocomplete suggestions with debounce
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = destination.trim();
    if ((!isExpanded && !isMobileSearchOpen) || trimmed.length < 2) {
      if (trimmed.length < 2) setSuggestions(null);
      return;
    }

    if (selectedLocation && trimmed === (selectedLocation.name || "").trim()) {
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timer = setTimeout(async () => {
      setIsLoadingSuggestions(true);
      try {
        const res = await fetch(`/api/v1/listings/search-suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          setSuggestions(json.data || null);
        }
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.error("Failed to fetch autocomplete suggestions:", err);
        }
      } finally {
        setIsLoadingSuggestions(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [destination, isExpanded, isMobileSearchOpen, selectedLocation]);

  // Update guest counts with safety constraints
  const updateGuestCount = useCallback((category: keyof GuestCounts, delta: number) => {
    setGuests((prev) => {
      const nextVal = Math.max(0, (prev[category] || 0) + delta);
      // Max constraints
      if (category === "adults" && nextVal > 16) return prev;
      if (category === "children" && nextVal > 15) return prev;
      if (category === "infants" && nextVal > 5) return prev;
      if (category === "pets" && nextVal > 5) return prev;

      const next = { ...prev, [category]: nextVal };
      // If adding child or infant but adults is 0, bump adults to 1
      if ((category === "children" || category === "infants") && delta > 0 && next.adults === 0) {
        next.adults = 1;
      }
      return next;
    });
  }, []);

  // Handle user typing in destination input: always clear stale selectedLocation so free-text
  // country/city queries are never pinned to the previous coordinates.
  const updateDestinationInput = useCallback((val: string) => {
    setDestination(val);
    setSelectedLocation(null);
    if (val.trim().length < 2) {
      setSuggestions(null);
    }
  }, []);

  // Clear destination field strictly as a draft edit (do NOT fire search or geolocation)
  const clearDestination = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setDestination("");
    setSelectedLocation(null);
    setSuggestions(null);
  }, []);

  // Select suggestion item
  const handleSelectSuggestion = useCallback(
    (item: SuggestionLocationItem | string) => {
      let nextDestination = "";
      let nextLocation: SelectedLocationData | null = null;
      if (typeof item === "string") {
        nextDestination = item;
      } else {
        const displayLabel = item.name || item.city;
        nextDestination = displayLabel;
        nextLocation = {
          name: item.name || item.city,
          fullAddress: item.fullLabel || item.subtitle || item.city,
          city: item.city,
          state: item.state || item.region || "",
          country: item.country || "",
          countryCode: item.countryCode,
          locality: item.locality || undefined,
          latitude: item.latitude,
          longitude: item.longitude,
          locationType: item.locationType || item.type || "city",
          providerPlaceId: item.providerPlaceId || `place:${item.city}`,
        };
        persistVisitorCountry(nextLocation);
      }
      setDestination(nextDestination);
      setSelectedLocation(nextLocation);
      setSuggestions(null);
      setActiveField("when");
    },
    []
  );

  // Use Current Location (explicit user action from "Nearby", guarded against concurrent/loop calls)
  const handleUseCurrentLocation = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.geolocation || isLocatingRef.current) return;
    isLocatingRef.current = true;
    setIsLocating(true);

    return new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const res = await fetch(`/api/v1/listings/reverse-geocode?lat=${latitude}&lng=${longitude}`);
            if (res.ok) {
              const response = await res.json();
              const data = response.data || response;
              const locName = data.city || data.name || t("header_current_location", "Current Location");
              setDestination(locName);
              setSelectedLocation({
                name: locName,
                fullAddress: data.fullAddress || locName,
                city: data.city || locName,
                country: data.country || "",
                countryCode: data.countryCode || null,
                latitude,
                longitude,
                locationType: "current_location",
                providerPlaceId: `coords:${latitude.toFixed(4)},${longitude.toFixed(4)}`,
              });
              persistVisitorCountry({
                country: data.country || "",
                countryCode: data.countryCode || null,
                city: data.city || locName,
              });
              setSuggestions(null);
              setActiveField("when");
            }
          } catch {
            setDestination(t("header_current_location", "Current Location"));
            setActiveField("when");
          } finally {
            isLocatingRef.current = false;
            setIsLocating(false);
            resolve();
          }
        },
        () => {
          isLocatingRef.current = false;
          setIsLocating(false);
          resolve();
        },
        { timeout: 8000, maximumAge: 60000 }
      );
    });
  }, [t]);

  // Compute total guests
  const totalGuests = guests.adults + guests.children;

  // Formatted compact summaries
  const compactDestination = useMemo(() => {
    const dest = destination.trim() || urlDestination;
    if (dest) {
      return t("home_section_homes_in", { location: dest }, "Homes in {location}");
    }
    return t("header_search_anywhere") || "Anywhere";
  }, [destination, urlDestination, t]);

  const compactDates = useMemo(() => {
    const inDate = checkIn || urlCheckIn;
    const outDate = checkOut || urlCheckOut;
    if (inDate && outDate) {
      return `${formatShortDate(inDate, locale)} - ${formatShortDate(outDate, locale)}`;
    }
    if (inDate) {
      return t("header_from_date", { date: formatShortDate(inDate, locale) }, "From {date}");
    }
    return t("home_when_anytime", "Anytime");
  }, [checkIn, checkOut, urlCheckIn, urlCheckOut, locale, t]);

  const compactGuests = useMemo(() => {
    const total = (guests.adults || urlAdults || 0) + (guests.children || urlChildren || 0);
    const count = total > 0 ? total : urlGuests > 0 ? urlGuests : 0;
    if (count > 0) {
      const parts: string[] = [
        `${count} ${count === 1 ? t("header_search_who_single", "guest") : t("header_search_who_plural", "guests")}`,
      ];
      if (guests.infants > 0) parts.push(`${guests.infants} ${t("header_guest_inf_short", "inf")}`);
      if (guests.pets > 0) parts.push(`${guests.pets} ${t("header_guest_pet_short", "pet")}`);
      return parts.join(", ");
    }
    return t("home_search_add_guests", "Add guests");
  }, [guests, urlAdults, urlChildren, urlGuests, t]);

  // Execute Search Navigation
  const executeSearch = useCallback(
    (overrides?: {
      destination?: string;
      location?: SelectedLocationData | null;
      checkIn?: string;
      checkOut?: string;
      guests?: GuestCounts;
    }) => {
      const currentQuery =
        typeof window !== "undefined" && pathname === "/listings"
          ? window.location.search
          : searchParams
            ? searchParams.toString()
            : "";
      const currentParams = new URLSearchParams(currentQuery);
      const activeDest = overrides?.destination !== undefined
        ? overrides.destination.trim()
        : destination.trim();
      const loc = overrides?.location !== undefined ? overrides.location : selectedLocation;

      const finalIn = overrides?.checkIn !== undefined ? overrides.checkIn : checkIn;
      const finalOut = overrides?.checkOut !== undefined ? overrides.checkOut : checkOut;
      const finalGuests = overrides?.guests !== undefined ? overrides.guests : guests;

      // Always purge stale location & country query parameters before applying the new search
      for (const staleKey of [
        "destination",
        "location",
        "placeName",
        "fullAddress",
        "city",
        "country",
        "countryCode",
        "state",
        "locality",
        "lat",
        "lng",
        "placeId",
        "locationType",
        "radius",
      ]) {
        currentParams.delete(staleKey);
      }

      // Destination, City & Country
      const isCountrySelection = loc?.locationType === "country";
      if (activeDest) {
        currentParams.set("destination", activeDest);
        currentParams.set("location", activeDest);
        currentParams.set("placeName", loc?.name || activeDest);
        if (loc?.fullAddress) currentParams.set("fullAddress", loc.fullAddress);
        if (loc?.country) currentParams.set("country", loc.country);
        if (loc?.countryCode) currentParams.set("countryCode", loc.countryCode);
        if (loc?.state) currentParams.set("state", loc.state);
        if (loc?.locality) currentParams.set("locality", loc.locality);
        if (!isCountrySelection && loc?.city) {
          currentParams.set("city", loc.city);
        } else if (!isCountrySelection && !loc?.country) {
          currentParams.set("city", activeDest);
        }
      }

      // Coordinates & Location metadata
      if (activeDest && !isCountrySelection && loc?.latitude && loc?.longitude) {
        currentParams.set("lat", String(loc.latitude));
        currentParams.set("lng", String(loc.longitude));
        if (loc.providerPlaceId) currentParams.set("placeId", loc.providerPlaceId);
        currentParams.set("locationType", loc.locationType || "city");
        currentParams.set("radius", "25");
      } else if (activeDest && isCountrySelection) {
        if (loc?.providerPlaceId) currentParams.set("placeId", loc.providerPlaceId);
        currentParams.set("locationType", "country");
      }

      // Dates
      if (finalIn) {
        currentParams.set("checkIn", finalIn);
        currentParams.delete("checkin");
      } else {
        currentParams.delete("checkin");
        currentParams.delete("checkIn");
      }

      if (finalOut) {
        currentParams.set("checkOut", finalOut);
        currentParams.delete("checkout");
      } else {
        currentParams.delete("checkout");
        currentParams.delete("checkOut");
      }

      // Flexible Dates (if active)
      if (datePreferences.mode === "flexible") {
        currentParams.set("dateMode", "flexible");
        currentParams.set("stay", datePreferences.stay);
        if (datePreferences.tolerance > 0) {
          currentParams.set("dateFlexibility", String(datePreferences.tolerance));
        }
        if (datePreferences.months.length > 0) {
          currentParams.set("months", datePreferences.months.join(","));
        }
      } else {
        currentParams.delete("dateMode");
        currentParams.delete("stay");
        currentParams.delete("dateFlexibility");
        currentParams.delete("months");
      }

      // Guests
      const totalCount = finalGuests.adults + finalGuests.children;
      if (totalCount > 0 || finalGuests.infants > 0 || finalGuests.pets > 0) {
        currentParams.set("guests", String(Math.max(1, totalCount)));
        if (finalGuests.adults > 0) currentParams.set("adults", String(finalGuests.adults));
        else currentParams.delete("adults");
        if (finalGuests.children > 0) currentParams.set("children", String(finalGuests.children));
        else currentParams.delete("children");
        if (finalGuests.infants > 0) currentParams.set("infants", String(finalGuests.infants));
        else currentParams.delete("infants");
        if (finalGuests.pets > 0) currentParams.set("pets", String(finalGuests.pets));
        else currentParams.delete("pets");
      } else {
        currentParams.delete("guests");
        currentParams.delete("adults");
        currentParams.delete("children");
        currentParams.delete("infants");
        currentParams.delete("pets");
      }

      // Reset map bounding box and pagination on new search
      currentParams.delete("neLat");
      currentParams.delete("neLng");
      currentParams.delete("swLat");
      currentParams.delete("swLng");
      currentParams.delete("page");

      // Mark source
      currentParams.set("source", "header-search");

      // Persist search context in history & analytics
      const searchContext = {
        query: activeDest || "Stays",
        displayName: activeDest || "Stays",
        placeId: loc?.providerPlaceId || null,
        placeType: (loc?.locationType as any) || "general",
        latitude: loc?.latitude ?? null,
        longitude: loc?.longitude ?? null,
        city: loc?.city || null,
        checkIn: finalIn || null,
        checkOut: finalOut || null,
        guests: Math.max(1, totalCount),
        adults: finalGuests.adults || Math.max(1, totalCount),
        children: finalGuests.children || 0,
        infants: finalGuests.infants || 0,
        pets: finalGuests.pets || 0,
        radiusKm: 25,
        searchedAt: new Date().toISOString(),
      };
      saveLastSearch(searchContext);
      saveRecentSearchContext(searchContext);
      loadRecentSearches();

      // Track search in background
      fetch("/api/v1/search/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: activeDest || null,
          destinationType: loc?.locationType || null,
          city: loc?.city || null,
          lat: loc?.latitude ?? null,
          lng: loc?.longitude ?? null,
          checkIn: finalIn || null,
          checkOut: finalOut || null,
          guestCount: Math.max(1, totalCount),
          timestamp: new Date().toISOString(),
        }),
      }).catch(() => {});

      // Close overlays
      setIsExpanded(false);
      setActiveField(null);
      setIsMobileSearchOpen(false);

      // Navigate to /listings
      router.push(`/listings?${currentParams.toString()}`);
    },
    [
      destination,
      selectedLocation,
      checkIn,
      checkOut,
      guests,
      datePreferences,
      pathname,
      searchParams,
      router,
      loadRecentSearches,
    ]
  );

  return (
    <HeaderSearchContext.Provider
      value={{
        destination,
        setDestination,
        updateDestinationInput,
        selectedLocation,
        setSelectedLocation,
        checkIn,
        setCheckIn,
        checkOut,
        setCheckOut,
        datePreferences,
        setDatePreferences,
        guests,
        setGuests,
        updateGuestCount,

        activeField,
        setActiveField,
        isExpanded,
        setIsExpanded,
        isMobileSearchOpen,
        setIsMobileSearchOpen,

        suggestions,
        isLoadingSuggestions,
        recentSearches,
        isLocating,

        handleSelectSuggestion,
        handleUseCurrentLocation,
        clearDestination,
        executeSearch,

        compactDestination,
        compactDates,
        compactGuests,
        totalGuests,
      }}
    >
      {children}
    </HeaderSearchContext.Provider>
  );
}

export function HeaderSearchProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<>{children}</>}>
      <HeaderSearchInnerProvider>{children}</HeaderSearchInnerProvider>
    </Suspense>
  );
}

export function useHeaderSearch() {
  return useContext(HeaderSearchContext);
}
