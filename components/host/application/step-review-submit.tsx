"use client";

import React from "react";
import {
  DOCUMENT_TYPE_METADATA,
  combinePhoneNumber,
  composeLocationString,
  type DraftStepNumber,
  type HostDocItem,
  type OnboardingFormState,
} from "./types";

interface StepReviewSubmitProps {
  formData: OnboardingFormState;
  documents: HostDocItem[];
  fieldErrors: Record<string, string>;
  onEditStep: (step: DraftStepNumber) => void;
  onToggleDeclaration: (checked: boolean) => void;
}

function registrationLabel(type: string) {
  switch (type) {
    case "BUSINESS":
      return "Business or company";
    case "PROPERTY_MANAGER":
      return "Professional property manager";
    default:
      return "Individual host";
  }
}

function ownershipLabel(type: string) {
  switch (type) {
    case "CO_OWNER":
      return "Co-owner or family property";
    case "MANAGER_OR_LEASE":
      return "Authorized manager or leaseholder";
    default:
      return "Direct property owner";
  }
}

export function StepReviewSubmit({
  formData,
  documents,
  fieldErrors,
  onEditStep,
  onToggleDeclaration,
}: StepReviewSubmitProps) {
  const fullPhone = combinePhoneNumber(formData.phoneCountryCode, formData.phoneLocalNumber);
  const fullLocation = composeLocationString(formData.propertyDetails, formData.location);
  const needsBusinessName =
    formData.registrationType === "BUSINESS" ||
    formData.registrationType === "PROPERTY_MANAGER";

  const hasGovId = documents.some(
    (d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED",
  );
  const hasAddress = documents.some(
    (d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED",
  );

  const missingItems: Array<{ label: string; step: DraftStepNumber }> = [];
  if (!formData.applicantName.trim()) {
    missingItems.push({ label: "Full legal name", step: 1 });
  }
  if (!formData.applicantEmail.trim() || !formData.applicantEmail.includes("@")) {
    missingItems.push({ label: "Valid email address", step: 1 });
  }
  if (!fullPhone || fullPhone.replace(/\D/g, "").length < 6) {
    missingItems.push({ label: "Phone number", step: 1 });
  }
  if (needsBusinessName && !formData.businessName.trim()) {
    missingItems.push({ label: "Registered business or agency name", step: 2 });
  }
  if (!fullLocation.trim()) {
    missingItems.push({ label: "Primary property / operating address", step: 3 });
  }
  if (!hasGovId) {
    missingItems.push({ label: "Government-issued ID document", step: 4 });
  }
  if (!hasAddress) {
    missingItems.push({ label: "Proof of address document", step: 4 });
  }

  return (
    <section className="mx-auto w-full max-w-[740px] space-y-8" aria-labelledby="step-6-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">Step 6 of 6 · Final review</p>
        <h1
          id="step-6-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          Review your application
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          Check each section below before submitting. You can return to any step to update details before submission.
        </p>
      </div>

      {/* Missing requirements banner */}
      {missingItems.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50/80 p-5"
        >
          <p className="text-sm font-medium text-rose-900">
            Required items still missing before submission
          </p>
          <ul className="mt-3 divide-y divide-rose-200/70">
            {missingItems.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="font-normal text-rose-800">{item.label}</span>
                <button
                  type="button"
                  onClick={() => onEditStep(item.step)}
                  className="shrink-0 rounded-full border border-rose-300 bg-white px-3 py-1 font-medium text-rose-800 transition hover:border-rose-500 cursor-pointer"
                >
                  Complete Step {item.step}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary sections */}
      <div className="divide-y divide-zinc-200 rounded-3xl border border-zinc-200 bg-white">
        {/* 1. Personal information */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#1F1F1F]">Personal information</h2>
            <button
              type="button"
              onClick={() => onEditStep(1)}
              className="text-xs font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
            >
              Edit
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-normal text-[#727272]">Full legal name</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {formData.applicantName.trim() || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-normal text-[#727272]">Email address</dt>
              <dd className="mt-0.5 truncate font-medium text-[#1F1F1F]">
                {formData.applicantEmail.trim() || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-normal text-[#727272]">Phone number</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {fullPhone || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
          </dl>
        </div>

        {/* 2. Registration type */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#1F1F1F]">Registration type</h2>
            <button
              type="button"
              onClick={() => onEditStep(2)}
              className="text-xs font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
            >
              Edit
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-normal text-[#727272]">Hosting classification</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {registrationLabel(formData.registrationType)}
              </dd>
            </div>
            {needsBusinessName && (
              <div>
                <dt className="text-xs font-normal text-[#727272]">Business or agency name</dt>
                <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                  {formData.businessName.trim() || <span className="text-rose-600">Missing</span>}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* 3. Property details */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#1F1F1F]">Property details</h2>
            <button
              type="button"
              onClick={() => onEditStep(3)}
              className="text-xs font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
            >
              Edit
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-normal text-[#727272]">Primary location / address</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {fullLocation || <span className="text-rose-600">Missing</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-normal text-[#727272]">Portfolio count</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {formData.propertyCount}{" "}
                {formData.propertyCount === 1 ? "property" : "properties"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-normal text-[#727272]">Property type</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {formData.propertyDetails.propertyType || "Not specified"}
                {formData.propertyDetails.propertyName
                  ? ` · ${formData.propertyDetails.propertyName}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-normal text-[#727272]">Ownership relationship</dt>
              <dd className="mt-0.5 font-medium text-[#1F1F1F]">
                {ownershipLabel(formData.propertyDetails.ownershipType)}
              </dd>
            </div>
          </dl>
        </div>

        {/* 4. Verification documents */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#1F1F1F]">
              Verification documents ({documents.length})
            </h2>
            <button
              type="button"
              onClick={() => onEditStep(4)}
              className="text-xs font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
            >
              Edit
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {documents.map((doc) => {
              const meta = DOCUMENT_TYPE_METADATA.find((m) => m.value === doc.documentType);
              return (
                <span
                  key={doc.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                    doc.status === "REJECTED"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  <span>{meta?.title || doc.documentType}</span>
                  <span className="font-normal text-[#727272]">({doc.fileName})</span>
                </span>
              );
            })}
            {!hasGovId && (
              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
                Missing: Government-issued ID
              </span>
            )}
            {!hasAddress && (
              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700">
                Missing: Proof of address
              </span>
            )}
          </div>
        </div>

        {/* 5. Additional notes */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-medium text-[#1F1F1F]">Additional notes</h2>
            <button
              type="button"
              onClick={() => onEditStep(5)}
              className="text-xs font-medium text-[#1F1F1F] underline underline-offset-4 hover:text-[#727272] cursor-pointer"
            >
              Edit
            </button>
          </div>
          <p className="mt-2 text-sm font-normal text-[#727272]">
            {formData.notes.trim() || "No additional notes provided."}
          </p>
        </div>
      </div>

      {/* Consent & declaration */}
      <div className="rounded-2xl border border-zinc-200 bg-[#fbfbfa] p-5">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={formData.declarationAccepted}
            onChange={(e) => onToggleDeclaration(e.target.checked)}
            className="mt-0.5 size-4 rounded border-zinc-300 text-[#1F1F1F] focus:ring-[#1F1F1F]"
          />
          <span className="text-xs font-normal leading-5 text-[#1F1F1F]">
            I confirm that all information and verification documents submitted in this application are accurate, genuine, and that I am authorized to host the indicated property portfolio under Homyz&apos;s Terms of Service and Host Policies.
          </span>
        </label>
        {fieldErrors.declaration && (
          <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
            {fieldErrors.declaration}
          </p>
        )}
      </div>
    </section>
  );
}

