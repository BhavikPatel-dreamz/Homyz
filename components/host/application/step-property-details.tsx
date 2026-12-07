"use client";

import React from "react";
import { COUNTRY_CODES } from "@/lib/auth/country-codes";
import {
  HOST_ONBOARDING_PROPERTY_TYPES,
  type OnboardingFormState,
  type OnboardingPropertyDetails,
  type OwnershipRelationship,
} from "./types";

interface StepPropertyDetailsProps {
  formData: OnboardingFormState;
  fieldErrors: Record<string, string>;
  onChange: (patch: Partial<OnboardingFormState>) => void;
  onPropertyDetailsChange: (patch: Partial<OnboardingPropertyDetails>) => void;
}

const OWNERSHIP_OPTIONS: Array<{
  id: OwnershipRelationship;
  title: string;
  description: string;
}> = [
  {
    id: "OWNER",
    title: "I own the property",
    description: "You hold direct title or sole ownership of the stay.",
  },
  {
    id: "CO_OWNER",
    title: "Co-owner or family property",
    description: "You hold shared ownership or direct family hosting authority.",
  },
  {
    id: "MANAGER_OR_LEASE",
    title: "Authorized manager or leaseholder",
    description: "You manage or sub-host with written permission from the owner.",
  },
];

export function StepPropertyDetails({
  formData,
  fieldErrors,
  onChange,
  onPropertyDetailsChange,
}: StepPropertyDetailsProps) {
  const details = formData.propertyDetails;

  const adjustCount = (delta: number) => {
    const next = Math.min(500, Math.max(1, (Number(formData.propertyCount) || 1) + delta));
    onChange({ propertyCount: next });
  };

  return (
    <section className="mx-auto w-full max-w-[760px] space-y-9" aria-labelledby="step-3-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">Step 3 of 6 · Property profile</p>
        <h1
          id="step-3-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          Tell us about your property
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          Share where you plan to host and the size of your portfolio. This registers your host profile and does not create or publish a public listing yet.
        </p>
      </div>

      {/* Primary property type */}
      <div>
        <h2 className="text-sm font-medium text-[#1F1F1F]">
          Primary property type
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {HOST_ONBOARDING_PROPERTY_TYPES.map((typeOption) => {
            const isSelected = details.propertyType === typeOption.id;
            return (
              <button
                key={typeOption.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onPropertyDetailsChange({ propertyType: typeOption.id })}
                className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-[#1F1F1F] bg-[#fbfbfa] ring-1 ring-[#1F1F1F]"
                    : "border-zinc-200 bg-white hover:border-zinc-400"
                }`}
              >
                <p className="text-sm font-medium text-[#1F1F1F]">{typeOption.label}</p>
                <p className="mt-1 text-xs font-normal leading-5 text-[#727272]">
                  {typeOption.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Property name & Portfolio count */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="propertyName" className="text-sm font-medium text-[#1F1F1F]">
            Property or portfolio name <span className="text-xs font-normal text-[#727272]">(Optional)</span>
          </label>
          <input
            id="propertyName"
            type="text"
            value={details.propertyName}
            onChange={(e) => onPropertyDetailsChange({ propertyName: e.target.value })}
            placeholder="e.g. Palm Courtyard Villa"
            className="mt-2 h-13 w-full rounded-xl border border-zinc-300 bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
          />
        </div>

        <div>
          <label htmlFor="propertyCount" className="text-sm font-medium text-[#1F1F1F]">
            Number of properties to host <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <div className="mt-2 flex h-13 items-center justify-between rounded-xl border border-zinc-300 bg-white px-3">
            <button
              type="button"
              onClick={() => adjustCount(-1)}
              disabled={formData.propertyCount <= 1}
              aria-label="Decrease number of properties"
              className="flex size-8 items-center justify-center rounded-full border border-zinc-300 text-[#1F1F1F] transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" d="M5 12h14" />
              </svg>
            </button>
            <input
              id="propertyCount"
              name="propertyCount"
              type="number"
              min={1}
              max={500}
              value={formData.propertyCount}
              onChange={(e) =>
                onChange({
                  propertyCount: Math.max(1, Math.min(500, parseInt(e.target.value, 10) || 1)),
                })
              }
              className="w-20 border-0 bg-transparent text-center text-base font-medium text-[#1F1F1F] tabular-nums focus:outline-none"
            />
            <button
              type="button"
              onClick={() => adjustCount(1)}
              disabled={formData.propertyCount >= 500}
              aria-label="Increase number of properties"
              className="flex size-8 items-center justify-center rounded-full border border-zinc-300 text-[#1F1F1F] transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          {fieldErrors.propertyCount && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {fieldErrors.propertyCount}
            </p>
          )}
        </div>
      </div>

      {/* Ownership & Management relationship */}
      <div>
        <h2 className="text-sm font-medium text-[#1F1F1F]">
          Property ownership &amp; management relationship
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {OWNERSHIP_OPTIONS.map((opt) => {
            const isSelected = details.ownershipType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onPropertyDetailsChange({ ownershipType: opt.id })}
                className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-[#1F1F1F] bg-[#fbfbfa] ring-1 ring-[#1F1F1F]"
                    : "border-zinc-200 bg-white hover:border-zinc-400"
                }`}
              >
                <p className="text-sm font-medium text-[#1F1F1F]">{opt.title}</p>
                <p className="mt-1 text-xs font-normal leading-5 text-[#727272]">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Location & Operating address */}
      <div className="space-y-4 border-t border-zinc-200 pt-6">
        <div>
          <h2 className="text-base font-medium text-[#1F1F1F]">
            Country &amp; operating address
          </h2>
          <p className="mt-0.5 text-xs font-normal text-[#727272]">
            Provide the primary property or operating address for regional verification.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="propertyCountry" className="text-sm font-medium text-[#1F1F1F]">
              Country / Region <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <select
              id="propertyCountry"
              value={details.country}
              onChange={(e) => onPropertyDetailsChange({ country: e.target.value })}
              className="mt-2 h-13 w-full rounded-xl border border-zinc-300 bg-white px-4 text-sm font-normal text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
            >
              <option value="">Select country</option>
              {COUNTRY_CODES.map((c) => (
                <option key={`prop-${c.iso2}`} value={c.name}>
                  {c.name}
                </option>
              ))}
              {details.country && !COUNTRY_CODES.some((c) => c.name === details.country) && (
                <option value={details.country}>{details.country}</option>
              )}
            </select>
          </div>

          <div>
            <label htmlFor="propertyCity" className="text-sm font-medium text-[#1F1F1F]">
              City / Area <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              id="propertyCity"
              type="text"
              value={details.city}
              onChange={(e) => onPropertyDetailsChange({ city: e.target.value })}
              placeholder="e.g. Riyadh"
              className="mt-2 h-13 w-full rounded-xl border border-zinc-300 bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
            />
          </div>
        </div>

        <div>
          <label htmlFor="streetAddress" className="text-sm font-medium text-[#1F1F1F]">
            Street address / District <span className="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            id="streetAddress"
            name="location"
            type="text"
            value={details.streetAddress}
            onChange={(e) => onPropertyDetailsChange({ streetAddress: e.target.value })}
            aria-invalid={Boolean(fieldErrors.location)}
            aria-describedby={fieldErrors.location ? "err-location" : undefined}
            placeholder="e.g. 2410 King Fahd Road, Al Olaya"
            className={`mt-2 h-13 w-full rounded-xl border bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 focus:outline-none ${
              fieldErrors.location
                ? "border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/15"
                : "border-zinc-300 focus:border-[#1F1F1F] focus:ring-2 focus:ring-[#1F1F1F]/10"
            }`}
          />
          {fieldErrors.location && (
            <p id="err-location" role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              {fieldErrors.location}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

