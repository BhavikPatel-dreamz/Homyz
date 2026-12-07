"use client";

import React from "react";
import type { OnboardingFormState } from "./types";

const MAX_NOTES_LENGTH = 1000;

interface StepAdditionalNotesProps {
  formData: OnboardingFormState;
  onChange: (patch: Partial<OnboardingFormState>) => void;
}

export function StepAdditionalNotes({ formData, onChange }: StepAdditionalNotesProps) {
  const length = formData.notes.length;

  return (
    <section className="mx-auto w-full max-w-[680px] space-y-8" aria-labelledby="step-5-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">Step 5 of 6 · Optional context</p>
        <h1
          id="step-5-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          Is there anything else we should know?
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          You can add context about your properties, hosting experience, or uploaded documents for our review team. Leave this blank if nothing extra is needed.
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="applicantNotes" className="text-sm font-medium text-[#1F1F1F]">
            Notes for review team
          </label>
          <span className="rounded-full border border-zinc-200 bg-[#f7f7f6] px-2.5 py-0.5 text-[11px] font-normal text-[#727272]">
            Optional
          </span>
        </div>

        <textarea
          id="applicantNotes"
          name="notes"
          rows={6}
          maxLength={MAX_NOTES_LENGTH}
          value={formData.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder="Example: Seasonal villa availability, licensed management agreement details, or supporting context for your documents..."
          className="mt-2 w-full rounded-2xl border border-zinc-300 bg-white p-4 text-sm font-normal leading-6 text-[#1F1F1F] placeholder:text-zinc-400 focus:border-[#1F1F1F] focus:outline-none focus:ring-2 focus:ring-[#1F1F1F]/10"
        />

        <div className="mt-2 flex items-center justify-between text-xs font-normal text-[#727272]">
          <span>Shared only with authorized Homyz onboarding reviewers.</span>
          <span className="tabular-nums">
            {length} / {MAX_NOTES_LENGTH}
          </span>
        </div>
      </div>
    </section>
  );
}

