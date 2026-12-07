"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { RealMap, type LocationDetails } from "@/components/ui/real-map";
import {
  ADDRESS_COUNTRIES,
  formatAddressCountry,
  isSaudiArabia,
} from "@/lib/location/address-countries";
import {
  forwardGeocodeAddress,
  reverseGeocodeLocation,
  searchAddressAutocomplete,
  type StructuredAddress,
} from "@/lib/location/geocoding";
import type { OnboardingAddressSelection } from "./types";

interface AddressSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAndContinue: (address: OnboardingAddressSelection) => Promise<void> | void;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  initialAddress?: Partial<OnboardingAddressSelection>;
}

const DEFAULT_COORDS = { lat: 24.7136, lng: 46.6753 };
const DEFAULT_COUNTRY = formatAddressCountry("Saudi Arabia", "SA");

function hasFiniteCoords(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function AddressSelectionModal({
  isOpen,
  onClose,
  onSaveAndContinue,
  isSubmitting = false,
  errorMessage = null,
  initialAddress,
}: AddressSelectionModalProps) {
  if (!isOpen) {
    return null;
  }
  return (
    <AddressSelectionModalContent
      onClose={onClose}
      onSaveAndContinue={onSaveAndContinue}
      isSubmitting={isSubmitting}
      errorMessage={errorMessage}
      initialAddress={initialAddress}
    />
  );
}

function AddressSelectionModalContent({
  onClose,
  onSaveAndContinue,
  isSubmitting = false,
  errorMessage = null,
  initialAddress,
}: Omit<AddressSelectionModalProps, "isOpen">) {
  const titleId = useId();
  const hasInitialStructured = Boolean(
    initialAddress?.streetAddress?.trim() && initialAddress?.city?.trim(),
  );

  const [mode, setMode] = useState<"search" | "details">(
    hasInitialStructured ? "details" : "search",
  );

  const [country, setCountry] = useState<string>(() =>
    formatAddressCountry(initialAddress?.country || DEFAULT_COUNTRY) || DEFAULT_COUNTRY,
  );
  const [shortAddress, setShortAddress] = useState(initialAddress?.shortAddress ?? "");
  const [aptFloorBldg, setAptFloorBldg] = useState(initialAddress?.aptFloorBldg ?? "");
  const [streetAddress, setStreetAddress] = useState(initialAddress?.streetAddress ?? "");
  const [district, setDistrict] = useState(initialAddress?.district ?? "");
  const [postalCode, setPostalCode] = useState(initialAddress?.postalCode ?? "");
  const [city, setCity] = useState(initialAddress?.city ?? "");
  const [showExactLocation, setShowExactLocation] = useState<boolean>(
    initialAddress?.showExactLocation ?? true,
  );
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number }>(() =>
    hasFiniteCoords(initialAddress?.latitude, initialAddress?.longitude)
      ? { lat: initialAddress!.latitude!, lng: initialAddress!.longitude! }
      : DEFAULT_COORDS,
  );
  const [hasPickedLocation, setHasPickedLocation] = useState<boolean>(
    Boolean(
      hasInitialStructured ||
        hasFiniteCoords(initialAddress?.latitude, initialAddress?.longitude),
    ),
  );

  const [searchQuery, setSearchQuery] = useState(
    initialAddress?.locationSearch ||
      [initialAddress?.streetAddress, initialAddress?.city, initialAddress?.country]
        .filter(Boolean)
        .join(", "),
  );
  const [suggestions, setSuggestions] = useState<StructuredAddress[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [isLocating, setIsLocating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [didEditManuallySincePin, setDidEditManuallySincePin] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchAbortRef = useRef(0);

  // Escape key closes modal unless saving
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        if (showSuggestions) {
          setShowSuggestions(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose, showSuggestions]);

  // Debounced address search using shared Homyz geocoding provider
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;

    const requestId = ++searchAbortRef.current;
    const timer = window.setTimeout(async () => {
      if (searchAbortRef.current !== requestId) return;
      setIsSearching(true);
      try {
        const results = await searchAddressAutocomplete(clean, 5);
        if (searchAbortRef.current === requestId) {
          setSuggestions(results);
          setActiveSuggestionIdx(-1);
        }
      } catch {
        if (searchAbortRef.current === requestId) {
          setSuggestions([]);
        }
      } finally {
        if (searchAbortRef.current === requestId) {
          setIsSearching(false);
        }
      }
    }, 280);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const showShortAddressField = useMemo(() => isSaudiArabia(country), [country]);

  const applyStructuredAddress = (item: StructuredAddress) => {
    const resolvedCountry =
      formatAddressCountry(item.country, item.countryCode) || DEFAULT_COUNTRY;
    setCountry(resolvedCountry);
    setStreetAddress(item.streetAddress || item.formattedAddress.split(",")[0]?.trim() || "");
    setCity(item.city || item.state || "");
    setDistrict(item.district || item.state || "");
    setPostalCode(item.postalCode || "");
    setCoordinates({ lat: item.latitude, lng: item.longitude });
    setSearchQuery(item.formattedAddress);
    setHasPickedLocation(true);
    setShowSuggestions(false);
    setValidationError(null);
    setDidEditManuallySincePin(false);
    setMode("details");
  };

  const handleUseCurrentLocation = async () => {
    setValidationError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setValidationError("Browser location is unavailable. Please search or enter your address manually.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setCoordinates({ lat: latitude, lng: longitude });
        setHasPickedLocation(true);
        try {
          const resolved = await reverseGeocodeLocation(latitude, longitude);
          if (resolved) {
            applyStructuredAddress(resolved);
          } else {
            setMode("details");
          }
        } catch {
          setMode("details");
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setIsLocating(false);
        setValidationError("Unable to access your current location. Search for an address or enter it manually.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleMapLocationChange = (
    lat: number,
    lng: number,
    details?: LocationDetails,
  ) => {
    setCoordinates({ lat, lng });
    setHasPickedLocation(true);
    setValidationError(null);
    setDidEditManuallySincePin(false);

    if (details) {
      const nextCountry = formatAddressCountry(details.country, details.countryCode);
      if (nextCountry) setCountry(nextCountry);
      if (details.address && (!didEditManuallySincePin || mode === "search")) {
        setStreetAddress(details.address);
      }
      if (details.city && (!didEditManuallySincePin || mode === "search")) {
        setCity(details.city);
      }
      if ((details.district || details.state) && (!didEditManuallySincePin || mode === "search")) {
        setDistrict(details.district || details.state || "");
      }
      if (details.postalCode && (!didEditManuallySincePin || mode === "search")) {
        setPostalCode(details.postalCode);
      }
      if (details.formattedAddress && mode === "search") {
        setSearchQuery(details.formattedAddress);
      }
    }
  };

  const handleSubmitAddress = async () => {
    setValidationError(null);

    const trimmedCountry = country.trim();
    const trimmedStreet = streetAddress.trim();
    const trimmedCity = city.trim();

    if (mode === "search" && !hasPickedLocation && searchQuery.trim().length > 0 && suggestions.length > 0) {
      applyStructuredAddress(suggestions[0]);
      return;
    }

    if (!trimmedCountry) {
      setMode("details");
      setValidationError("Please select your country or region.");
      return;
    }
    if (!trimmedStreet) {
      setMode("details");
      setValidationError("Please enter a street address for your property.");
      return;
    }
    if (!trimmedCity) {
      setMode("details");
      setValidationError("Please enter the city or town for your property.");
      return;
    }

    let finalCoords = coordinates;
    // If the user typed an address manually without picking a map pin yet, resolve coordinates best-effort
    if (didEditManuallySincePin || !hasPickedLocation) {
      try {
        const cleanCountryName = trimmedCountry.replace(/\s-\s[A-Za-z]{2}$/, "");
        const lookup = await forwardGeocodeAddress(
          [trimmedStreet, district.trim(), trimmedCity, cleanCountryName]
            .filter(Boolean)
            .join(", "),
        );
        if (lookup && hasFiniteCoords(lookup.latitude, lookup.longitude)) {
          finalCoords = { lat: lookup.latitude, lng: lookup.longitude };
          setCoordinates(finalCoords);
        }
      } catch {
        // Retain current valid coordinates if geocoding network call fails
      }
    }

    const formattedLocationSearch =
      searchQuery.trim() ||
      [trimmedStreet, trimmedCity, trimmedCountry.replace(/\s-\s[A-Za-z]{2}$/, "")]
        .filter(Boolean)
        .join(", ");

    await onSaveAndContinue({
      country: trimmedCountry,
      shortAddress: shortAddress.trim(),
      aptFloorBldg: aptFloorBldg.trim(),
      streetAddress: trimmedStreet,
      district: district.trim(),
      postalCode: postalCode.trim(),
      city: trimmedCity,
      latitude: finalCoords.lat,
      longitude: finalCoords.lng,
      locationSearch: formattedLocationSearch,
      showExactLocation,
    });
  };

  const handleBackAction = () => {
    if (isSubmitting) return;
    if (mode === "details") {
      setMode("search");
      setValidationError(null);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="relative flex w-full max-w-[780px] max-h-[94dvh] sm:max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-[#EBEBEB]">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EBEBEB] px-6 py-4 sm:px-7">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBackAction}
              disabled={isSubmitting}
              aria-label={mode === "details" ? "Back to address search" : "Close modal"}
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#222222] transition hover:bg-[#F7F7F7] disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <div>
              <h2
                id={titleId}
                className="text-[20px] sm:text-[22px] font-medium tracking-tight text-[#222222]"
              >
                Where is your place located?
              </h2>
              <p className="mt-0.5 text-[13px] font-normal text-[#717171]">
                Your address is only shared with guests after they have made a reservation.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close address selection"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#222222] transition hover:bg-[#F7F7F7] disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7 space-y-5">
          {mode === "search" ? (
            <>
              {/* Address Search Input & Suggestions */}
              <div className="relative z-20">
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[#222222]">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  </div>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setShowSuggestions(true);
                      if (val.trim().length < 2) {
                        searchAbortRef.current++;
                        setSuggestions([]);
                        setIsSearching(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (!showSuggestions || suggestions.length === 0) return;
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        setActiveSuggestionIdx((prev) =>
                          prev < suggestions.length - 1 ? prev + 1 : 0,
                        );
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        setActiveSuggestionIdx((prev) =>
                          prev > 0 ? prev - 1 : suggestions.length - 1,
                        );
                      } else if (e.key === "Enter" && activeSuggestionIdx >= 0) {
                        e.preventDefault();
                        applyStructuredAddress(suggestions[activeSuggestionIdx]);
                      }
                    }}
                    placeholder="Enter your address"
                    className="h-[52px] w-full rounded-full border border-[#B0B0B0] bg-white pl-11 pr-24 text-[15px] font-normal text-[#222222] placeholder:text-[#717171] transition focus:border-[#222222] focus:outline-none focus:ring-2 focus:ring-[#222222]/10"
                  />
                  <div className="absolute inset-y-0 right-3 flex items-center gap-1.5">
                    {isSearching && (
                      <span
                        className="h-4 w-4 animate-spin rounded-full border-2 border-[#DDDDDD] border-t-[#222222]"
                        aria-hidden="true"
                      />
                    )}
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          searchAbortRef.current++;
                          setSearchQuery("");
                          setSuggestions([]);
                          setIsSearching(false);
                          setShowSuggestions(false);
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Clear search query"
                        className="rounded-full p-1 text-[#717171] transition hover:bg-[#F7F7F7] hover:text-[#222222]"
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>

                {/* Autocomplete Suggestions Dropdown */}
                {showSuggestions && (searchQuery.trim().length >= 2 || suggestions.length > 0) && (
                  <div className="mt-2 overflow-hidden rounded-2xl border border-[#DDDDDD] bg-white shadow-xl">
                    {suggestions.length > 0 ? (
                      <ul role="listbox" className="divide-y divide-[#F2F2F2]">
                        {suggestions.map((item, idx) => (
                          <li key={`${item.formattedAddress}-${idx}`}>
                            <button
                              type="button"
                              onClick={() => applyStructuredAddress(item)}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                                idx === activeSuggestionIdx ? "bg-[#F7F7F7]" : "hover:bg-[#FAFAFA]"
                              }`}
                            >
                              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F7F7] text-[#222222]">
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                                  <circle cx="12" cy="10" r="3" />
                                </svg>
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[14px] font-medium text-[#222222]">
                                  {item.streetAddress || item.city || item.formattedAddress}
                                </span>
                                <span className="block truncate text-[12px] font-normal text-[#717171]">
                                  {item.formattedAddress}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : !isSearching ? (
                      <div className="px-4 py-3 text-[13px] font-normal text-[#717171]">
                        No matching address found. You can click on the map or enter your address manually below.
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={isLocating}
                    className="inline-flex items-center gap-2 rounded-full border border-[#DDDDDD] bg-white px-3.5 py-2 text-[13px] font-medium text-[#222222] transition hover:border-[#222222] hover:bg-[#F7F7F7] disabled:opacity-50"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v3m0 14v3m10-10h-3M5 12H2m16.07-6.07l-2.12 2.12M8.05 15.95l-2.12 2.12m12.14 0l-2.12-2.12M8.05 8.05L5.93 5.93" />
                      <circle cx="12" cy="12" r="4" />
                    </svg>
                    {isLocating ? "Detecting location..." : "Use my current location"}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode("details");
                      setValidationError(null);
                    }}
                    className="text-[13px] font-medium text-[#222222] underline underline-offset-4 hover:text-[#717171]"
                  >
                    Enter address manually
                  </button>
                </div>
              </div>

              {/* Interactive Map */}
              <div className="relative h-[300px] sm:h-[340px] w-full overflow-hidden rounded-2xl border border-[#DDDDDD]">
                <RealMap
                  lat={coordinates.lat}
                  lng={coordinates.lng}
                  address={streetAddress}
                  city={city || "Riyadh"}
                  country={country}
                  preferInitialCoordinates={true}
                  showExactLocation={showExactLocation}
                  allowLocationEditing={true}
                  zoomControlsPlacement="top-right"
                  ariaLabel="Select property location on map"
                  className="relative h-full w-full"
                  onLocationChange={handleMapLocationChange}
                />
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex justify-center">
                  <div className="rounded-full bg-white/95 px-4 py-1.5 text-[12px] font-medium text-[#222222] shadow-md border border-[#EBEBEB]">
                    Click or drag the pin on the map to adjust your property location
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Structured Address Form */}
              <div className="space-y-4 lg:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-[#222222]">
                    Confirm your address
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("search");
                      setValidationError(null);
                    }}
                    className="text-[13px] font-medium text-[#222222] underline underline-offset-4 hover:text-[#717171]"
                  >
                    Search another address
                  </button>
                </div>

                {/* Country / Region */}
                <div>
                  <label
                    htmlFor="onboarding-addr-country"
                    className="block text-[12px] font-medium text-[#717171] mb-1"
                  >
                    Country / region
                  </label>
                  <select
                    id="onboarding-addr-country"
                    value={country}
                    onChange={(e) => {
                      setCountry(e.target.value);
                      setDidEditManuallySincePin(true);
                    }}
                    className="h-12 w-full rounded-xl border border-[#B0B0B0] bg-white px-3.5 text-[14px] font-normal text-[#222222] transition focus:border-[#222222] focus:outline-none focus:ring-2 focus:ring-[#222222]/10"
                  >
                    {ADDRESS_COUNTRIES.map((c) => (
                      <option key={c.iso2} value={c.value}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Grouped Stacked Inputs (Airbnb pattern) */}
                <div className="overflow-hidden rounded-xl border border-[#B0B0B0] divide-y divide-[#DDDDDD] bg-white">
                  {showShortAddressField && (
                    <div className="px-3.5 py-2.5">
                      <label
                        htmlFor="onboarding-addr-short"
                        className="block text-[11px] font-medium text-[#717171]"
                      >
                        National short address (optional)
                      </label>
                      <input
                        id="onboarding-addr-short"
                        type="text"
                        value={shortAddress}
                        onChange={(e) => setShortAddress(e.target.value)}
                        placeholder="e.g. RRRD2929"
                        className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="px-3.5 py-2.5">
                    <label
                      htmlFor="onboarding-addr-street"
                      className="block text-[11px] font-medium text-[#717171]"
                    >
                      Street address *
                    </label>
                    <input
                      id="onboarding-addr-street"
                      type="text"
                      value={streetAddress}
                      onChange={(e) => {
                        setStreetAddress(e.target.value);
                        setDidEditManuallySincePin(true);
                      }}
                      placeholder="House number and street name"
                      className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                    />
                  </div>

                  <div className="px-3.5 py-2.5">
                    <label
                      htmlFor="onboarding-addr-apt"
                      className="block text-[11px] font-medium text-[#717171]"
                    >
                      Apt, floor, bldg (optional)
                    </label>
                    <input
                      id="onboarding-addr-apt"
                      type="text"
                      value={aptFloorBldg}
                      onChange={(e) => setAptFloorBldg(e.target.value)}
                      placeholder="Apartment, suite, unit, or building"
                      className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#DDDDDD]">
                    <div className="px-3.5 py-2.5">
                      <label
                        htmlFor="onboarding-addr-city"
                        className="block text-[11px] font-medium text-[#717171]"
                      >
                        City / town *
                      </label>
                      <input
                        id="onboarding-addr-city"
                        type="text"
                        value={city}
                        onChange={(e) => {
                          setCity(e.target.value);
                          setDidEditManuallySincePin(true);
                        }}
                        placeholder="e.g. Riyadh"
                        className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                      />
                    </div>
                    <div className="px-3.5 py-2.5">
                      <label
                        htmlFor="onboarding-addr-district"
                        className="block text-[11px] font-medium text-[#717171]"
                      >
                        State / district (if applicable)
                      </label>
                      <input
                        id="onboarding-addr-district"
                        type="text"
                        value={district}
                        onChange={(e) => {
                          setDistrict(e.target.value);
                          setDidEditManuallySincePin(true);
                        }}
                        placeholder="District, province, or state"
                        className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5">
                    <label
                      htmlFor="onboarding-addr-postal"
                      className="block text-[11px] font-medium text-[#717171]"
                    >
                      Postal code (optional)
                    </label>
                    <input
                      id="onboarding-addr-postal"
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="Postal / ZIP code"
                      className="mt-0.5 w-full bg-transparent text-[14px] font-normal text-[#222222] placeholder:text-[#999999] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Specific Location Privacy Toggle */}
                <div className="flex items-start justify-between gap-4 rounded-xl border border-[#EBEBEB] bg-[#FAFAFA] p-3.5">
                  <div>
                    <div className="text-[13px] font-medium text-[#222222]">
                      Show your specific location
                    </div>
                    <p className="mt-0.5 text-[12px] font-normal text-[#717171]">
                      Make it clear to guests where your place is located. We will only share the exact address after they book.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showExactLocation}
                    aria-label="Toggle specific location display"
                    onClick={() => setShowExactLocation((prev) => !prev)}
                    className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      showExactLocation ? "bg-[#222222]" : "bg-[#DDDDDD]"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        showExactLocation ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Live Pin Adjustment Map */}
              <div className="space-y-2 lg:col-span-5">
                <div className="text-[14px] font-medium text-[#222222]">
                  Adjust location pin
                </div>
                <div className="relative h-[260px] lg:h-[330px] w-full overflow-hidden rounded-2xl border border-[#DDDDDD]">
                  <RealMap
                    lat={coordinates.lat}
                    lng={coordinates.lng}
                    address={streetAddress}
                    city={city || "Riyadh"}
                    country={country}
                    preferInitialCoordinates={true}
                    showExactLocation={showExactLocation}
                    allowLocationEditing={true}
                    zoomControlsPlacement="top-right"
                    ariaLabel="Fine-tune property location pin"
                    className="relative h-full w-full"
                    onLocationChange={handleMapLocationChange}
                  />
                </div>
                <p className="text-[12px] font-normal text-[#717171]">
                  Drag the map pin or click anywhere on the map if the marker needs fine-tuning.
                </p>
              </div>
            </div>
          )}

          {(validationError || errorMessage) && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
            >
              {validationError || errorMessage}
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#EBEBEB] bg-white px-6 py-4 sm:px-7">
          <button
            type="button"
            onClick={handleBackAction}
            disabled={isSubmitting}
            className="rounded-xl px-4 py-2.5 text-[14px] font-medium text-[#222222] underline underline-offset-4 transition hover:bg-[#F7F7F7] disabled:opacity-50"
          >
            {mode === "details" ? "Back" : "Cancel"}
          </button>

          <button
            type="button"
            onClick={() => void handleSubmitAddress()}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#007F6D] px-6 py-3 text-[14px] font-medium text-white shadow-sm transition hover:bg-[#006A5B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                Saving & continuing...
              </>
            ) : (
              "Save & continue"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
