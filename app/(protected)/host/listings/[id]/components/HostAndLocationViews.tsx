"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import React, { useEffect, useId, useState } from "react";
import Image from "next/image";
import { BackButton } from "@/components/ui/back-button";
import { useLanguage } from "@/lib/i18n/language-context";
import Link from "next/link";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { RealMap, type LocationDetails } from "@/components/ui/real-map";
import { AddressAutocomplete } from "@/components/ui/address-autocomplete";
import type { StructuredAddress } from "@/lib/location/geocoding";
import {
  inviteListingCoHostAction,
  revokeListingCoHostAction,
  resendListingCoHostAction,
} from "@/actions/host/cohosts";
import { COUNTRY_CODES, getCountryByCallingCode } from "@/lib/auth/country-codes";
import {
  LocationSkeleton,
  CoHostSkeleton,
} from "./YourSpaceSkeletons";
import { AdminAboutHostView } from "@/app/(protected)/admin/listings/[id]/components/AdminAboutHostView";
import { HostAboutHostView, type HostAboutData } from "./HostAboutHostView";
import { CloseIcon } from "@/components/ui/close-icon";
import { getHostAboutForListingAction } from "@/actions/host/listings";

type CoHost = {
  id: string;
  email: string | null;
  phone: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "REVOKED";
  permissionLevel: "FULL_ACCESS" | "CALENDAR_AND_MESSAGING" | "CALENDAR_ONLY";
  invitedAt: Date | string;
  expiresAt: Date | string | null;
  acceptedAt: Date | string | null;
  user: { id: string; name: string | null; image: string | null } | null;
};
export type HostProfile = {
  name: string | null;
  image: string | null;
  createdAt: Date | string;
  publicProfile: Record<string, unknown> | null;
  email?: string | null;
  rating?: number | null;
  isSuperhost?: boolean;
};
interface Props {
  activeSection: string;
  onBack: () => void;
  isSaving: boolean;
  isLoading?: boolean;
  handleSaveSection: (sectionKey: "location") => void;
  editAddress: string;
  setEditAddress: (value: string) => void;
  editApartment?: string;
  setEditApartment?: (value: string) => void;
  neighborhoodDescription: string;
  setNeighborhoodDescription: (value: string) => void;
  gettingAround: string;
  setGettingAround: (value: string) => void;
  scenicViews: Record<string, boolean>;
  setScenicViews: (value: Record<string, boolean>) => void;
  locationFeatures: string[];
  setLocationFeatures: (value: string[]) => void;
  editCity: string;
  setEditCity: (value: string) => void;
  editDistrict: string;
  setEditDistrict: (value: string) => void;
  editPostalCode: string;
  setEditPostalCode: (value: string) => void;
  editCountry: string;
  setEditCountry: (value: string) => void;
  latitude: number | null;
  longitude: number | null;
  setLatitude: (value: number | null) => void;
  setLongitude: (value: number | null) => void;
  locationResolutionError: string | null;
  setLocationResolutionError: (value: string | null) => void;
  locationIsResolving: boolean;
  setLocationIsResolving: (value: boolean) => void;
  showExactLocation: boolean;
  setShowExactLocation: (value: boolean) => void;
  addressPrivacyForCancellation: boolean;
  setAddressPrivacyForCancellation: (value: boolean) => void;
  openLocationAccordion?: string | null;
  setOpenLocationAccordion?: (val: string | null) => void;
  listingId: string;
  coHosts: CoHost[];
  setCoHosts: React.Dispatch<React.SetStateAction<CoHost[]>>;
  hostProfile: HostProfile;
  hostAbout?: HostAboutData;
  onHostProfileSaved: (
    profile: Record<string, unknown>,
    hostUpdate?: Pick<HostProfile, "image">,
  ) => void;
  presentation?: "host" | "admin";
  canEdit?: boolean;
}
const LOCATION_FEATURES = [
  ["near_public_transport", "Near public transport"],
  ["near_landmarks", "Near landmarks"],
  ["resort_access", "Resort access"],
  ["beach_access", "Beach access"],
  ["lake_access", "Lake access"],
  ["quiet_neighborhood", "Quiet neighborhood"],
] as const;

const SCENIC_VIEWS = [
  ["bay_view", "Bay view"],
  ["marina_view", "Marina view"],
  ["beach_view", "Beach view"],
  ["mountain_view", "Mountain view"],
  ["canal_view", "Canal view"],
  ["ocean_view", "Ocean view"],
  ["city_skyline_view", "City skyline view"],
  ["park_view", "Park view"],
  ["courtyard_view", "Courtyard view"],
  ["pool_view", "Pool view"],
  ["desert_view", "Desert view"],
  ["resort_view", "Resort view"],
  ["garden_view", "Garden view"],
  ["river_view", "River view"],
  ["golf_course_view", "Golf course view"],
  ["sea_view", "Sea view"],
  ["harbor_view", "Harbor view"],
  ["valley_view", "Valley view"],
  ["lake_view", "Lake view"],
  ["vineyard_view", "Vineyard view"],
] as const;
function Toggle({
  checked,
  onChange,
  tone = "amber",
}: {
  checked: boolean;
  onChange: () => void;
  tone?: "amber" | "rose";
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? tone === "rose" ? "bg-[#EF4662]" : "bg-[#DF4557]" : "bg-[#DDDDDE] dark:bg-zinc-700"}`}
    >
      <span
        className={`block h-5 w-5 rounded-full bg-white dark:bg-zinc-100 shadow-sm ring-1 ring-zinc-200 dark:ring-zinc-600 transition-transform ${checked ? "translate-x-5.5" : "translate-x-0.5"}`}
      />
    </button>
  );
}
export function HostAndLocationViews(props: Props) {
  const [hostAboutByListing, setHostAboutByListing] = React.useState<Record<string, HostAboutData>>(() =>
    props.hostAbout ? { [props.listingId]: props.hostAbout } : {},
  );
  const [loadingListingId, setLoadingListingId] = React.useState<string | null>(null);
  const inFlightRef = React.useRef<{ listingId: string; promise: Promise<HostAboutData | null> } | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const currentHostAbout = props.hostAbout ?? hostAboutByListing[props.listingId];
  const isHostAboutLoading =
    props.activeSection === "about-host" &&
    props.presentation !== "admin" &&
    !currentHostAbout &&
    loadingListingId === props.listingId;

  React.useEffect(() => {
    if (
      props.activeSection !== "about-host" ||
      props.presentation === "admin" ||
      currentHostAbout
    ) {
      return;
    }

    const targetListingId = props.listingId;
    setLoadingListingId(targetListingId);

    // Reuse an already in-flight request across React Strict Mode double-mounts
    // so we never cancel/drop the response or send duplicate server actions.
    let promise: Promise<HostAboutData | null>;
    if (inFlightRef.current && inFlightRef.current.listingId === targetListingId) {
      promise = inFlightRef.current.promise;
    } else {
      promise = getHostAboutForListingAction(targetListingId)
        .then((result) => (result.ok && result.data ? (result.data as HostAboutData) : null))
        .catch(() => null);
      inFlightRef.current = { listingId: targetListingId, promise };
    }

    void promise.then((data) => {
      if (inFlightRef.current?.promise === promise) {
        inFlightRef.current = null;
      }
      if (!mountedRef.current) return;
      if (data) {
        setHostAboutByListing((prev) => ({ ...prev, [targetListingId]: data }));
      }
      setLoadingListingId((prev) => (prev === targetListingId ? null : prev));
    });
  }, [currentHostAbout, props.activeSection, props.listingId, props.presentation]);

  if (props.activeSection === "location") return <LocationView {...props} />;
  if (props.activeSection === "about-host") {
    if (props.presentation === "admin") {
      return (
        <AdminAboutHostView
          listingId={props.listingId}
          hostProfile={props.hostProfile}
          onHostProfileSaved={props.onHostProfileSaved}
          canEdit={props.canEdit ?? true}
        />
      );
    }
    return <AboutHostView {...props} hostAbout={currentHostAbout} isLoading={props.isLoading || isHostAboutLoading} />;
  }
  if (props.activeSection === "co-host") return <CoHostView {...props} />;
  return null;
}
function LocationContextEditor(props: Props) {
  const { t } = useLanguage();
  const toggleFeature = (id: string) =>
    props.setLocationFeatures(
      props.locationFeatures.includes(id)
        ? props.locationFeatures.filter((value) => value !== id)
        : [...props.locationFeatures, id],
    );
  const toggleView = (id: string) =>
    props.setScenicViews({
      ...props.scenicViews,
      [id]: !props.scenicViews[id],
    });
  return (
    <section className="max-w-xl space-y-5 pb-10">
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-medium">{t("host_location_features_card_title") || "Location features"}</h2>
        <p className="text-xs text-[#727272]">
          {t("host_location_features_card_desc") || "Choose up to three location advantages. Beach access is managed as an amenity."}
        </p>
        {LOCATION_FEATURES.map(([id, label]) => (
          <FeatureToggle
            key={id}
            label={t(`host_loc_feature_${id}`) || label}
            checked={props.locationFeatures.includes(id)}
            onChange={() => toggleFeature(id)}
          />
        ))}
        <SaveButton
          saving={props.isSaving}
          onSave={() => props.handleSaveSection("location")}
        />
      </section>
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-medium">{t("host_location_neighborhood_card_title") || "Neighborhood"}</h2>
        <p className="text-xs text-[#727272]">
          {t("host_location_neighborhood_desc") || "Tell guests what they can expect from the neighborhood and what is nearby."}
        </p>
        <textarea
          value={props.neighborhoodDescription}
          maxLength={2000}
          onChange={(event) =>
            props.setNeighborhoodDescription(event.target.value)
          }
          placeholder={t("host_location_neighborhood_placeholder") || "Describe the area, attractions, and local conveniences."}
          className="input min-h-28"
        />
        <SaveButton
          saving={props.isSaving}
          onSave={() => props.handleSaveSection("location")}
        />
      </section>
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-medium">{t("host_location_getting_around_card_title") || "Getting around"}</h2>
        <textarea
          value={props.gettingAround}
          maxLength={2000}
          onChange={(event) => props.setGettingAround(event.target.value)}
          placeholder={t("host_location_getting_around_placeholder") || "Share transit, parking, walking, rideshare, or nearby stations."}
          className="input min-h-28"
        />
        <SaveButton
          saving={props.isSaving}
          onSave={() => props.handleSaveSection("location")}
        />
      </section>
      <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-5">
        <h2 className="text-sm font-medium">{t("host_location_scenic_card_title") || "Scenic views"}</h2>
        <div className="grid grid-cols-2 gap-3">
          {SCENIC_VIEWS.map(([id, label]) => (
            <FeatureToggle
              key={id}
              label={t(`host_scenic_${id}`) || label}
              checked={Boolean(props.scenicViews[id])}
              onChange={() => toggleView(id)}
            />
          ))}
        </div>
        <SaveButton
          saving={props.isSaving}
          onSave={() => props.handleSaveSection("location")}
        />
      </section>
    </section>
  );
}
function LocationView(props: Props) {
  const { t } = useLanguage();
  const {
    editAddress,
    setEditAddress,
    editApartment = "",
    setEditApartment,
    editDistrict,
    setEditDistrict,
    editCity,
    setEditCity,
    editPostalCode,
    setEditPostalCode,
    editCountry,
    setEditCountry,
    latitude,
    longitude,
    setLatitude,
    setLongitude,
    locationResolutionError,
    setLocationResolutionError,
    locationIsResolving,
    setLocationIsResolving,
    neighborhoodDescription,
    setNeighborhoodDescription,
    gettingAround,
    setGettingAround,
    scenicViews,
    setScenicViews,
    locationFeatures,
    setLocationFeatures,
    showExactLocation,
    setShowExactLocation,
    addressPrivacyForCancellation,
    setAddressPrivacyForCancellation,
    isSaving,
    handleSaveSection,
    isLoading,
    openLocationAccordion,
    setOpenLocationAccordion,
    onBack,
  } = props;

  const [internalOpen, setInternalOpen] = useState<string | null>("sharing");
  const open = openLocationAccordion !== undefined ? openLocationAccordion : internalOpen;
  const setOpen = setOpenLocationAccordion ?? setInternalOpen;

  // Search query input initialized from available address fields
  const [searchQuery, setSearchQuery] = useState(() =>
    [editAddress, editDistrict, editCity, editCountry].filter(Boolean).join(", ")
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  // Sync search input if address is externally updated
  useEffect(() => {
    if (!searchQuery && (editAddress || editCity)) {
      setSearchQuery([editAddress, editDistrict, editCity, editCountry].filter(Boolean).join(", "));
    }
  }, [editAddress, editDistrict, editCity, editCountry]);

  const handleAutocompleteSelect = (selected: StructuredAddress) => {
    setSearchQuery(selected.formattedAddress);
    setLatitude(selected.latitude);
    setLongitude(selected.longitude);
    setLocationResolutionError(null);
    setLocationIsResolving(false);
    setValidationError(null);

    const street = selected.streetAddress || selected.formattedAddress.split(",")[0].trim();
    setEditAddress(street);
    if (selected.district) setEditDistrict(selected.district);
    if (selected.city) setEditCity(selected.city);
    if (selected.postalCode) setEditPostalCode(selected.postalCode);
    if (selected.country) setEditCountry(selected.country);
  };

  const handleMapLocationChange = (lat: number, lng: number, details?: LocationDetails) => {
    setLatitude(lat);
    setLongitude(lng);
    setLocationResolutionError(null);
    setLocationIsResolving(false);
    setValidationError(null);

    if (details) {
      if (details.address) setEditAddress(details.address);
      if (details.apartment && setEditApartment) setEditApartment(details.apartment);
      if (details.district) setEditDistrict(details.district);
      if (details.city) setEditCity(details.city);
      if (details.postalCode) setEditPostalCode(details.postalCode);
      if (details.country) setEditCountry(details.country);

      if (details.formattedAddress) {
        setSearchQuery(details.formattedAddress);
      } else {
        const fullStr = [
          details.address || editAddress,
          details.district || editDistrict,
          details.city || editCity,
          details.country || editCountry,
        ]
          .filter(Boolean)
          .join(", ");
        if (fullStr) setSearchQuery(fullStr);
      }
    }
  };

  const handleClearSearch = () => {
    setSearchQuery("");
  };

  const handleSave = () => {
    if (!editAddress.trim() && !editCity.trim()) {
      setValidationError(t("host_location_error_address_or_city") || "Please enter an address or city for this listing.");
      return;
    }
    if (latitude === null || longitude === null || isNaN(latitude) || isNaN(longitude)) {
      setValidationError(t("host_location_error_choose_map") || "Please choose a location on the map or search an address.");
      return;
    }
    setValidationError(null);
    handleSaveSection("location");
  };

  return (
    <div className="w-full max-w-3xl space-y-3 pb-10 sm:space-y-5">
      <div className="relative flex items-start gap-6 pt-1 sm:pt-0">
        <BackButton onClick={onBack} className="mt-1" />
        <h1>{t("host_location_title") || "Location"}</h1>
        <button
          type="button"
          onClick={onBack}
          aria-label={t("host_location_close_aria", "Close location editor")}
          className="absolute right-0 top-1 flex size-10 items-center justify-center text-4xl font-normal leading-none text-[#1F1F1F] dark:text-zinc-100 sm:hidden"
        >
          <CloseIcon className="size-5" />
        </button>
      </div>



      {isLoading ? (
        <LocationSkeleton />
      ) : (
        <>
          {/* Interactive map with draggable pin */}
          <div className="space-y-2 pt-3 sm:pt-8">
            <div className="overflow-hidden rounded-[20px] border border-[#1F1F1F] dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 shadow-[0_2px_4px_rgba(0,0,0,0.15)]">
              <RealMap
                address={editAddress}
                city={editCity}
                country={editCountry}
                lat={latitude ?? undefined}
                lng={longitude ?? undefined}
                preferInitialCoordinates={true}
                showExactLocation={showExactLocation}
                onLocationChange={handleMapLocationChange}
                onLocationError={(message) => {
                  setLocationIsResolving(false);
                  setLocationResolutionError(message);
                }}
                className="relative z-0 h-[256px] w-full sm:h-[482px]"
              />
            </div>

            {locationIsResolving && (
              <p className="text-xs text-amber-700 dark:text-amber-400 animate-pulse">{t("host_location_finding_address") || "Finding this address on the map…"}</p>
            )}

            {(locationResolutionError || validationError) && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 font-medium"
              >
                {validationError || locationResolutionError}
              </p>
            )}
          </div>

          {/* 3. Address Details Accordion */}
          <Card
            title={t("host_location_address_card_title") || "Address"}
            summary={[editAddress, editCity, editPostalCode, editCountry].filter(Boolean).join(", ") || (t("host_location_add_location_placeholder") || "Add location, Post Code, Country")}
            open={open === "address"}
            onToggle={() => setOpen(open === "address" ? "" : "address")}
          >
            <div className="space-y-3">
              <AddressAutocomplete
                value={searchQuery}
                onChange={setSearchQuery}
                onSelect={handleAutocompleteSelect}
                onClear={handleClearSearch}
                placeholder={t("host_location_search_placeholder") || "Search by street, building, city, or postal code..."}
              />
              <div>
                <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                  {t("host_location_street_address_label") || "Street address"}
                </label>
                <input
                  value={editAddress}
                  onChange={(e) => {
                    setEditAddress(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder={t("host_location_street_address_placeholder") || "Street and house or building number"}
                  className="input"
                />
              </div>

              <div>
                <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                  {t("host_location_apt_label") || "Apt, suite, unit (optional)"}
                </label>
                <input
                  value={editApartment}
                  onChange={(e) => setEditApartment?.(e.target.value)}
                  placeholder={t("host_location_apt_placeholder") || "Apartment, unit, or suite number"}
                  className="input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                    {t("host_location_district_label") || "District / Neighborhood"}
                  </label>
                  <input
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    placeholder={t("host_location_district_placeholder") || "District or neighborhood"}
                    className="input"
                  />
                </div>
                <div>
                  <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                    {t("host_location_city_label") || "City"}
                  </label>
                  <input
                    value={editCity}
                    onChange={(e) => {
                      setEditCity(e.target.value);
                      setValidationError(null);
                    }}
                    placeholder={t("host_location_city_placeholder") || "City"}
                    className="input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                    {t("host_location_postal_code_label") || "Postal code"}
                  </label>
                  <input
                    value={editPostalCode}
                    onChange={(e) => setEditPostalCode(e.target.value)}
                    placeholder={t("host_location_postal_code_placeholder") || "Postal code"}
                    className="input"
                  />
                </div>
                <div>
                  <label className="text-base font-normal text-[#1f1f1f] dark:text-zinc-200 block mb-1">
                    {t("host_location_country_label") || "Country"}
                  </label>
                  <input
                    value={editCountry}
                    onChange={(e) => setEditCountry(e.target.value)}
                    placeholder={t("host_location_country_placeholder") || "Country"}
                    className="input"
                  />
                </div>
              </div>

              <div className="pt-2">
                <SaveButton saving={isSaving} onSave={handleSave} />
              </div>
            </div>
          </Card>

          {/* 4. Location Sharing */}
          <Card
            title={t("host_location_sharing_card_title") || "Location sharing"}
            summary={t("host_location_sharing_summary") || "Show listing’s specific location"}
            open={open === "sharing"}
            onToggle={() => setOpen(open === "sharing" ? "" : "sharing")}
            mutedWhenOpen
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-base font-medium text-[#1F1F1F] dark:text-zinc-100">{t("host_location_show_specific_title") || "Show you specific location"}</p>
                <p className="mt-1 text-sm leading-5 text-[#727272] dark:text-[#727272]">
                  {t("host_location_show_specific_desc") || "Guests can see your exact pinpoint location before booking. When disabled, they only see an approximate general area until a reservation is confirmed."}
                </p>
              </div>
              <Toggle
                checked={showExactLocation}
                onChange={() => setShowExactLocation(!showExactLocation)}
                tone="rose"
              />
            </div>
            <div className="flex items-start justify-between gap-4 border-t border-[#DDDDDE] dark:border-zinc-700 pt-4">
              <div>
                <p className="text-base font-medium text-[#1F1F1F] dark:text-zinc-100">{t("host_location_address_privacy_title") || "Address privacy for cancellation"}</p>
                <p className="mt-1 text-sm leading-5 text-[#727272] dark:text-[#727272]">
                  {t("host_location_address_privacy_desc") || "Keep your full address private until a reservation is confirmed, even when a guest cancels."}
                </p>
              </div>
              <Toggle
                checked={addressPrivacyForCancellation}
                onChange={() => setAddressPrivacyForCancellation(!addressPrivacyForCancellation)}
              />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {isSaving ? (t("host_location_saving_button") || "Saving…") : (t("host_location_save_button") || "Save")}
              </button>
              <button
                type="button"
                onClick={() => setOpen("")}
                className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_location_cancel_button") || "Cancel"}
              </button>
            </div>
          </Card>

          {/* 5. Location Features */}
          <Card
            title={t("host_location_features_card_title") || "Location features"}
            summary={locationFeatures.length > 0 ? `${locationFeatures.length} ${t("host_location_features_selected") || "selected"}` : (t("host_location_features_add_details") || "Add details")}
            open={open === "features"}
            onToggle={() => setOpen(open === "features" ? "" : "features")}
            mutedWhenOpen
          >
            <div className="grid grid-cols-1 gap-x-12 sm:grid-cols-2 sm:gap-x-16">
              {LOCATION_FEATURES.map(([id, label]) => (
                <div key={id} className="py-2.5 sm:py-3">
                  <div className="flex items-start justify-between gap-4 border-b border-[#D7D7D7] dark:border-zinc-700 pb-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-normal leading-6 text-[#1F1F1F] dark:text-zinc-100">{t(`host_loc_feature_${id}`) || label}</div>
                      <div className="mt-1 text-[14px] font-normal leading-5 text-[#727272] dark:text-[#727272]">{t("host_location_features_item_hint") || "Highlight this feature for prospective guests"}</div>
                    </div>
                    <Toggle
                      checked={locationFeatures.includes(id)}
                      onChange={() =>
                        setLocationFeatures(
                          locationFeatures.includes(id)
                            ? locationFeatures.filter((value) => value !== id)
                            : [...locationFeatures, id],
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-3 pt-4">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {isSaving ? (t("host_location_saving_button") || "Saving…") : (t("host_location_save_button") || "Save")}
              </button>
              <button
                type="button"
                onClick={() => setOpen("")}
                className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_location_cancel_button") || "Cancel"}
              </button>
            </div>
          </Card>

          {/* 6. Neighborhood Description */}
          <Card
            title={t("host_location_neighborhood_desc_title") || "Neighborhood description"}
            summary={t("host_location_features_add_details") || "Add details"}
            open={open === "neighborhood"}
            onToggle={() => setOpen(open === "neighborhood" ? "" : "neighborhood")}
          >
            <textarea
              value={neighborhoodDescription}
              maxLength={2000}
              onChange={(e) => setNeighborhoodDescription(e.target.value)}
              placeholder={t("host_location_neighborhood_placeholder") || "Describe the area, attractions, and local conveniences."}
              className="input min-h-28"
            />
            <p className="text-right text-xs text-[#727272]">
              {neighborhoodDescription.length}/2000
            </p>
            <SaveButton saving={isSaving} onSave={handleSave} />
          </Card>

          {/* 7. Getting Around */}
          <Card
            title={t("host_location_getting_around_card_title") || "Getting around"}
            summary={t("host_location_features_add_details") || "Add details"}
            open={open === "getting-around"}
            onToggle={() => setOpen(open === "getting-around" ? "" : "getting-around")}
          >
            <textarea
              value={gettingAround}
              maxLength={2000}
              onChange={(e) => setGettingAround(e.target.value)}
              placeholder={t("host_location_getting_around_placeholder") || "Share transit, parking, walking, rideshare, or nearby stations."}
              className="input min-h-28"
            />
            <p className="text-right text-xs text-[#727272]">
              {gettingAround.length}/2000
            </p>
            <SaveButton saving={isSaving} onSave={handleSave} />
          </Card>

          {/* 8. Scenic Views */}
          <Card
            title={t("host_location_scenic_card_title") || "Scenic views"}
            summary={t("host_location_features_add_details") || "Add details"}
            open={open === "views"}
            onToggle={() => setOpen(open === "views" ? "" : "views")}
          >
            <div className="grid grid-cols-1 gap-0 sm:grid-cols-2 sm:gap-x-6">
              {SCENIC_VIEWS.map(([id, label]) => (
                <FeatureToggle
                  key={id}
                  label={t(`host_scenic_${id}`) || label}
                  checked={Boolean(scenicViews[id])}
                  onChange={() =>
                    setScenicViews({ ...scenicViews, [id]: !scenicViews[id] })
                  }
                />
              ))}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {isSaving ? (t("host_location_saving_button") || "Saving…") : (t("host_location_save_button") || "Save")}
              </button>
              <button
                type="button"
                onClick={() => setOpen("")}
                className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
              >
                {t("host_location_cancel_button") || "Cancel"}
              </button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
function Card({
  title,
  summary,
  open,
  onToggle,
  mutedWhenOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  mutedWhenOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-white dark:border-zinc-700 shadow-[0_2px_4px_rgba(0,0,0,0.2)] ${open && mutedWhenOpen ? "bg-[#F3F4F5] dark:bg-zinc-800/90" : "bg-white dark:bg-zinc-800"}`}>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left"
      >
        <span className="min-w-0">
          <span className="block text-base font-medium text-[#1F1F1F] dark:text-zinc-100">{title}</span>
          {summary && !open && <span className="mt-0.5 block truncate text-[14px] font-normal text-[#727272] dark:text-[#727272]">{summary}</span>}
        </span>
        <span className={`flex size-6 shrink-0 items-center justify-center transition-transform duration-200 ease-out ${open ? "rotate-180" : "rotate-[270deg]"}`}>
          <Image src="/images/icons/chevron-down-dark.svg" alt={open ? "Collapse" : "Expand"} width={16} height={16} className="size-4 object-contain dark:invert" />
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-[#DDDDDE] dark:border-zinc-700 px-4 pb-4 pt-3.5">{children}</div>
      )}
    </section>
  );
}
function FeatureToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-700 py-3.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <span className="block text-sm text-zinc-700 dark:text-zinc-200">{label}</span>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}
function SaveButton({
  saving,
  onSave,
}: {
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      disabled={saving}
      onClick={onSave}
      className="cursor-pointer rounded-full border border-[#FCDF9C] bg-[#FCDF9C] dark:bg-amber-400 dark:border-amber-400 dark:text-zinc-950 px-5 py-2 text-sm font-medium text-[#1F1F1F] transition-colors duration-300 hover:border-[#1f1f1f] hover:bg-[#1f1f1f] hover:text-white dark:hover:bg-zinc-700 dark:hover:text-white dark:hover:border-zinc-600 disabled:opacity-60"
    >
      {saving ? (t("host_location_saving_button") || "Saving…") : (t("host_location_save_button") || "Save")}
    </button>
  );
}
function AboutHostView(props: Props) {
  return (
    <HostAboutHostView
      listingId={props.listingId}
      hostProfile={props.hostProfile}
      hostAbout={props.hostAbout}
      onHostProfileSaved={props.onHostProfileSaved}
      isLoading={props.isLoading}
    />
  );
}
function CoHostView(props: Props) {
  const { listingId, coHosts, setCoHosts, onBack } = props;
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+39");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [permissionLevel, setPermissionLevel] = useState<CoHost["permissionLevel"]>("CALENDAR_ONLY");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const selectedCountry = getCountryByCallingCode(countryCode);
  const phone = phoneNumber.trim()
    ? `${countryCode}${phoneNumber.replace(/\D/g, "")}`
    : "";
  const hasEmail = email.trim().length > 0;
  const hasPhone = phone.length > countryCode.length;

  const closeModal = () => {
    if (saving) return;
    setOpen(false);
    setInviteError(null);
  };
  const openModal = () => {
    setInviteError(null);
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        setOpen(false);
        setInviteError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, saving]);
  const invite = async () => {
    if (!hasEmail && !hasPhone) {
      setInviteError(t("host_cohost_error_enter_contact") || "Enter a phone number or an email address.");
      return;
    }
    if (hasEmail && hasPhone) {
      setInviteError(t("host_cohost_error_both_contact") || "Use either a phone number or an email address, not both.");
      return;
    }
    setSaving(true);
    setInviteError(null);
    const result = await inviteListingCoHostAction(listingId, hasEmail ? { email: email.trim(), permissionLevel } : { phone, permissionLevel });
    setSaving(false);
    if (result.ok) {
      setCoHosts((items) => [result.data as CoHost, ...items]);
      setOpen(false);
      setEmail("");
      setPhoneNumber("");
      setMessage(
        hasEmail
          ? (t("host_cohost_invite_queued_email") || "Invitation email queued. Ask your co-host to check their inbox and spam folder.")
          : (t("host_cohost_invite_sent_text") || "Text invitation sent."),
      );
    } else setInviteError(result.fieldErrors?.email || result.fieldErrors?.phone || result.error);
  };
  const revoke = async (id: string) => {
    if (!window.confirm(t("host_cohost_confirm_revoke") || "Remove this co-host or cancel this invitation?"))
      return;
    const result = await revokeListingCoHostAction(listingId, id);
    if (result.ok)
      setCoHosts((items) =>
        items.map((item) => (item.id === id ? (result.data as CoHost) : item)),
      );
    else setMessage(result.error);
  };
  const resend = async (id: string) => {
    const result = await resendListingCoHostAction(listingId, id);
    if (result.ok) {
      setCoHosts((items) => items.map((item) => item.id === id ? (result.data as CoHost) : item));
      setMessage("Invitation resent.");
    } else setMessage(result.error);
  };
  const active = coHosts.filter(
    (item) => item.status === "PENDING" || item.status === "ACCEPTED",
  );
  const hasCoHosts = active.length > 0;
  return (
    <div className="w-full max-w-3xl space-y-5 pb-10">
      {hasCoHosts && (
        <div className="flex items-start gap-6">
          <BackButton onClick={onBack} className="mt-2" />
          <div className="flex w-full justify-between">
            <div className="flex flex-col items-start">
              <h1>{t("host_cohost_title") || "Co-hosts"}</h1>
              <p className="mt-1 text-sm font-normal text-[#727272]">
                {t("host_cohost_subtitle") || "Accepted co-hosts are active, pending invitations are not."}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={openModal}
                className="rounded-full bg-[#FCDF9C] px-5 py-2.5 text-sm font-medium transition-colors text-[#1f1f1f] hover:text-white hover:bg-[#1f1f1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 duration-300"
              >
                {t("host_cohost_invite_button") || "Invite co-host"}
              </button>
            </div>
          </div>
        </div>
      )}

      {props.isLoading ? (
        <CoHostSkeleton />
      ) : (
        <>
          {message && <p aria-live="polite" className="text-sm text-zinc-600">{message}</p>}
          {!hasCoHosts ? (
            <section className="flex min-h-[500px] flex-col items-center justify-center px-4 py-12 text-center sm:min-h-[580px]" aria-labelledby="co-host-empty-title">
              <Image
                src="/images/illustrations/no-co-host-icon.svg"
                alt=""
                width={252}
                height={210}
                className="h-auto w-[190px] sm:w-[220px]"
                priority
              />
              <h1 id="co-host-empty-title" className="mt-8 text-3xl font-medium tracking-tight text-[#1F1F1F] sm:text-4xl">
                {t("host_cohost_empty_title") || "Invite a co-host"}
              </h1>
              <p className="mt-3 max-w-[440px] text-base leading-6 text-[#727272] sm:text-lg">
                {t("host_cohost_empty_description") || "A co-host can help you with everything from managing your calendar to welcoming guests."}
              </p>
              <Link href="/help" className="mt-3 text-sm font-medium underline underline-offset-2 transition-colors hover:text-[#727272]">
                {t("host_cohost_learn_more") || "Learn more about"}
              </Link>
              <button
                type="button"
                onClick={openModal}
                  className="mt-12 rounded-full border border-[#FCDF9C] hover:border-[#1f1f1f] bg-[#FCDF9C] px-7 py-3 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#1F1F1F] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                {t("host_cohost_get_started") || "Get started"}
              </button>
            </section>
          ) : (
            <div className="space-y-3">
              {active.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#727272] p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {item.user?.name || item.email || item.phone}
                    </p>
                    <p className="mt-0.5 text-sm text-[#727272]">
                      {item.status === "PENDING"
                        ? (item.email
                          ? (t("host_cohost_status_pending_email") || "Invitation pending · sent by email")
                          : (t("host_cohost_status_pending_text") || "Invitation pending · sent by text"))
                        : (t("host_cohost_status_accepted") || "Accepted co-host")}
                    </p>
                    <p className="mt-1 text-xs text-[#727272]">{item.permissionLevel === "FULL_ACCESS" ? "Full access" : item.permissionLevel === "CALENDAR_AND_MESSAGING" ? "Calendar and messaging" : "Calendar only"}</p>
                  </div>
                  <div className="flex shrink-0 gap-3"><button type="button" onClick={() => revoke(item.id)} className="text-base font-medium underline hover:text-[#727272] transition-all duration-300">{item.status === "PENDING" ? (t("host_cohost_cancel_button") || "Cancel") : (t("host_cohost_remove_button") || "Remove")}</button>{item.status === "PENDING" && <button type="button" onClick={() => resend(item.id)} className="text-sm font-medium underline">Resend</button>}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {open && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center bg-black/25 p-4 sm:p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-[340px] overflow-y-auto rounded-2xl bg-white px-6 py-7 text-[#222222] shadow-[0_18px_55px_rgba(0,0,0,0.16)] sm:max-w-[390px] sm:px-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-medium" id={titleId}>{t("host_cohost_modal_title") || "Add your co-host's info"}</h3>
                <p id={descriptionId} className="mt-1.5 text-[14px] leading-5 text-[#717171]">
                  {t("host_cohost_modal_subtitle") || "We'll text or email them the invite"}
                </p>
              </div>
              <button
                type="button"
                aria-label={t("host_cohost_modal_close_aria") || "Close invite co-host dialog"}
                onClick={closeModal}
                disabled={saving}
                className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-[26px] font-light leading-none transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:opacity-40"
              >
                <CloseIcon className="size-5" />
              </button>
            </div>

            <form
              className="mt-6"
              onSubmit={(event) => {
                event.preventDefault();
                void invite();
              }}
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,0.92fr)_minmax(0,1.28fr)]">
                <label className="block min-w-0 text-sm font-medium leading-5">
                  {t("host_cohost_label_country_code") || "Country code"} <span aria-hidden="true">*</span>
                  <span className="relative mt-1.5 block">
                    <select
                      value={countryCode}
                      onChange={(event) => setCountryCode(event.target.value)}
                      aria-label={t("host_cohost_label_country_code") || "Country code"}
                      className="h-11 w-full appearance-none rounded-lg border border-[#b0b0b0] bg-white px-2.5 pr-7 text-sm text-[#1f1f1f] outline-none transition focus:border-zinc-900 font-normal"
                    >
                      {COUNTRY_CODES.map((country, index) => (
                        <option key={`${country.iso2}-${country.code}-${index}`} value={country.code}>
                          {country.name} ({country.code})
                        </option>
                      ))}
                    </select>
                    <svg aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                  </span>
                </label>
                <label className="block min-w-0 text-sm font-medium leading-5">
                  {t("host_cohost_label_phone_number") || "Phone number"} <span aria-hidden="true">*</span>
                  <input
                    autoFocus
                    type="tel"
                    inputMode="tel"
                    value={phoneNumber}
                    onChange={(event) => {
                      setPhoneNumber(event.target.value);
                      setInviteError(null);
                    }}
                    placeholder={selectedCountry?.placeholder || "5XX XXX XXXX"}
                    aria-describedby={inviteError ? "co-host-invite-error" : undefined}
                    className="mt-1.5 h-11 w-full rounded-lg border border-[#b0b0b0] px-3 text-sm text-[#1f1f1f] outline-none transition placeholder:text-[#9a9a9a] font-normal"
                  />
                </label>
              </div>

              <div className="my-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-[#dedede]" />
                <span className="text-[13px] text-[#555]">{t("host_cohost_or_divider") || "or"}</span>
                <span className="h-px flex-1 bg-[#dedede]" />
              </div>

              <label className="block text-sm font-medium leading-5">
                {t("host_cohost_label_email") || "Email"}
                <input
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setInviteError(null);
                  }}
                  placeholder={t("profile_completion_email_placeholder", "name@example.com")}
                  aria-describedby={inviteError ? "co-host-invite-error" : undefined}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[#b0b0b0] px-3 text-sm text-[#1f1f1f] outline-none transition placeholder:text-[#9a9a9a] font-normal"
                />
              </label>

              <label className="mt-4 block text-sm font-medium leading-5">Permission level
                <select value={permissionLevel} onChange={(event) => setPermissionLevel(event.target.value as CoHost["permissionLevel"])} className="mt-1.5 h-11 w-full rounded-lg border border-[#b0b0b0] bg-white px-3 text-sm font-normal">
                  <option value="CALENDAR_ONLY">Calendar only</option>
                  <option value="CALENDAR_AND_MESSAGING">Calendar and messaging</option>
                  <option value="FULL_ACCESS">Full access</option>
                </select>
                <span className="mt-1 block text-xs font-normal text-[#717171]">Only full access can edit listing, pricing, and reservations. Account and payout settings stay private.</span>
              </label>

              {inviteError && <p id="co-host-invite-error" role="alert" className="mt-3 text-xs text-rose-700">{inviteError}</p>}

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-full border border-[#1f1f1f] hover:border-[#1f1f1f] bg-white hover:bg-[#1f1f1f] text-[#1f1f1f] font-medium hover:text-white text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
                >
                  {t("host_cohost_modal_cancel_button") || "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={saving || (!hasEmail && !hasPhone) || (hasEmail && hasPhone)}
                  className="rounded-full bg-[#FCDF9C] border border-[#FCDF9C] hover:border-[#1f1f1f] text-[#1F1F1F]  hover:bg-[#1f1f1f] hover:text-white font-medium text-sm px-7 py-2.5 transition-all duration-300 cursor-pointer disabled:cursor-wait disabled:opacity-60"
                >
                  {saving ? (t("host_cohost_modal_sending_button") || "Sending…") : (t("host_cohost_modal_next_button") || "Next")}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
