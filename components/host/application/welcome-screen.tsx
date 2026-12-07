"use client";

import React from "react";
import Link from "next/link";

interface WelcomeScreenProps {
  applicationId: string;
  isReturningDraft: boolean;
  resumeStep: number;
  completedSections: number;
  hasReferral?: boolean;
  onStart: () => void;
}

const STAGES = [
  {
    number: "1",
    title: "Tell us about yourself and your property",
    description:
      "Share your legal details, how you plan to host, and where your property portfolio is located.",
  },
  {
    number: "2",
    title: "Complete the required verification",
    description:
      "Upload clear government ID and address verification so our trust and compliance team can review your profile.",
  },
  {
    number: "3",
    title: "Submit your application for review",
    description:
      "Review everything in one summary and submit. You can save and resume at any step before submitting.",
  },
];

export function WelcomeScreen({
  applicationId,
  isReturningDraft,
  resumeStep,
  completedSections,
  hasReferral = false,
  onStart,
}: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-73px)] max-w-5xl flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left intro */}
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-[#FCDF9C] bg-[#FEF9EE] px-3 py-1 text-xs font-medium text-[#1F1F1F]">
              Host onboarding
            </span>
            <span className="text-xs font-normal text-[#727272]">
              Application {applicationId}
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-medium tracking-[-0.03em] text-[#1F1F1F] sm:text-5xl sm:leading-[1.1]">
            Become a Homyz host
          </h1>

          <p className="mt-4 max-w-lg text-base font-normal leading-7 text-[#727272]">
            Get your property ready, complete the required information and start your hosting journey.
          </p>

          {hasReferral && (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-normal text-emerald-900">
              <span className="font-medium">Host referral linked:</span> Your application is connected to your host invitation. Finish onboarding and publish your first eligible stay to progress referral milestones.
            </div>
          )}

          {isReturningDraft && (
            <div className="mt-5 rounded-2xl border border-zinc-200 bg-[#fbfbfa] px-4 py-3 text-xs font-normal text-[#727272]">
              Welcome back — your draft progress is saved ({completedSections} of 6 sections completed). We&apos;ll resume at Step {resumeStep}.
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStart}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#1F1F1F] px-7 text-sm font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
            >
              <span>{isReturningDraft ? "Continue application" : "Get started"}</span>
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </button>

            <Link
              href="/"
              className="inline-flex h-12 items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50"
            >
              Return to Homyz
            </Link>
          </div>
        </div>

        {/* Right 3 simple stages */}
        <div className="lg:col-span-6">
          <div className="divide-y divide-zinc-200 border-y border-zinc-200 sm:rounded-3xl sm:border sm:bg-[#fbfbfa] sm:px-7 sm:py-2">
            {STAGES.map((stage) => (
              <div key={stage.number} className="flex items-start gap-4 py-6">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-white text-sm font-medium text-[#1F1F1F]">
                  {stage.number}
                </span>
                <div>
                  <h2 className="text-base font-medium text-[#1F1F1F]">
                    {stage.title}
                  </h2>
                  <p className="mt-1 text-sm font-normal leading-6 text-[#727272]">
                    {stage.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

