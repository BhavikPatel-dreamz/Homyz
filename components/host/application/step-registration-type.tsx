"use client";

import React from "react";
import type { HostingRegistrationType, OnboardingFormState } from "./types";

interface StepRegistrationTypeProps {
  formData: OnboardingFormState;
  fieldErrors: Record<string, string>;
  onChange: (patch: Partial<OnboardingFormState>) => void;
  onConfirmTypeSelected: () => void;
}

const REGISTRATION_OPTIONS: Array<{
  id: HostingRegistrationType;
  title: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    id: "INDIVIDUAL",
    title: "Individual host",
    description:
      "You own or personally manage your stay as an individual rather than under a registered company.",
    icon: (
      <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 20a7 7 0 0 1 14 0" />
      </svg>
    ),
  },
  {
    id: "BUSINESS",
    title: "Business or company",
    description:
      "You operate under a registered LLC, hospitality business, or commercial legal entity.",
    icon: (
      <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 10h2m2 0h2M9 14h2m2 0h2m-6 7v-3h4v3" />
      </svg>
    ),
  },
  {
    id: "PROPERTY_MANAGER",
    title: "Professional property manager",
    description:
      "You manage multiple homes or serviced units on behalf of property owners.",
    icon: (
      <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a6 6 0 0 1 12 0m3-10a3 3 0 1 1 0 6m3 4a5 5 0 0 0-3-4.5" />
      </svg>
    ),
  },
];

export function StepRegistrationType({
  formData,
  fieldErrors,
  onChange,
  onConfirmTypeSelected,
}: StepRegistrationTypeProps) {
  const requiresBusinessInfo =
    formData.registrationType === "BUSINESS" ||
    formData.registrationType === "PROPERTY_MANAGER";

  return (
    <section className="mx-auto w-full max-w-[680px] space-y-8" aria-labelledby="step-2-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">Step 2 of 6 · Hosting registration</p>
        <h1
          id="step-2-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          How will you be hosting?
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          Select the registration structure that reflects how you operate on Homyz. This determines applicable compliance checks.
        </p>
      </div>

      <div className="space-y-3" role="radiogroup" aria-labelledby="step-2-heading">
        {REGISTRATION_OPTIONS.map((option) => {
          const isSelected = formData.registrationType === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                onConfirmTypeSelected();
                onChange({ registrationType: option.id });
              }}
              className={`flex w-full items-start justify-between gap-4 rounded-2xl border p-5 text-left transition cursor-pointer ${
                isSelected
                  ? "border-[#1F1F1F] bg-[#fbfbfa] ring-1 ring-[#1F1F1F]"
                  : "border-zinc-200 bg-white hover:border-zinc-400"
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex size-11 shrink-0 items-center justify-center rounded-xl border transition ${
                    isSelected
                      ? "border-[#1F1F1F] bg-[#FCDF9C] text-[#1F1F1F]"
                      : "border-zinc-200 bg-[#f7f7f6] text-[#1F1F1F]"
                  }`}
                >
                  {option.icon}
                </div>
                <div>
                  <p className="text-base font-medium text-[#1F1F1F]">{option.title}</p>
                  <p className="mt-1 text-sm font-normal leading-5 text-[#727272]">
                    {option.description}
                  </p>
                </div>
              </div>

              <span
                className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border transition ${
                  isSelected
                    ? "border-[#1F1F1F] bg-[#1F1F1F] text-white"
                    : "border-zinc-300 bg-white"
                }`}
                aria-hidden="true"
              >
                {isSelected && <span className="size-2 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
      </div>

      {requiresBusinessInfo && (
        <div className="space-y-5 rounded-2xl border border-zinc-200 bg-[#fbfbfa] p-5 sm:p-6">
          <div>
            <h2 className="text-base font-medium text-[#1F1F1F]">
              {formData.registrationType === "BUSINESS"
                ? "Company information"
                : "Property management company details"}
            </h2>
            <p className="mt-1 text-xs font-normal text-[#727272]">
              Required when hosting as a registered company or professional agency.
            </p>
          </div>

          <div>
            <label htmlFor="businessName" className="text-sm font-medium text-[#1F1F1F]">
              Registered business or agency name <span className="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              id="businessName"
              name="businessName"
              type="text"
              value={formData.businessName}
              onChange={(e) => onChange({ businessName: e.target.value })}
              aria-invalid={Boolean(fieldErrors.businessName)}
              aria-describedby={fieldErrors.businessName ? "err-businessName" : undefined}
              placeholder="e.g. Oasis Stays Hospitality LLC"
              className={`mt-2 h-13 w-full rounded-xl border bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 transition focus:outline-none ${
                fieldErrors.businessName
                  ? "border-rose-500 focus:border-rose-600 focus:ring-2 focus:ring-rose-500/15"
                  : "border-zinc-300 focus:border-[#1F1F1F] focus:ring-2 focus:ring-[#1F1F1F]/10"
              }`}
            />
            {fieldErrors.businessName && (
              <p id="err-businessName" role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                {fieldErrors.businessName}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="registrationReference" className="text-sm font-medium text-[#1F1F1F]">
              Commercial or license reference <span className="text-xs font-normal text-[#727272]">(Optional)</span>
            </label>
            <input
              id="registrationReference"
              name="registrationReference"
              type="text"
              value={formData.registrationReference}
              onChange={(e) => onChange({ registrationReference: e.target.value })}
              placeholder="e.g. CR-1010482910"
              className="mt-2 h-13 w-full rounded-xl border border-zinc-300 bg-white px-4 text-sm font-normal text-[#1F1F1F] placeholder:text-zinc-400 transition focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
            />
          </div>
        </div>
      )}
    </section>
  );
}

