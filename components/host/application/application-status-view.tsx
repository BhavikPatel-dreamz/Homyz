"use client";

import React, { useState } from "react";
import Link from "next/link";
import { LoadingIcon } from "@/components/ui/loading-icon";
import {
  DOCUMENT_TYPE_METADATA,
  type HostApplicationAccountContext,
  type HostApplicationAccountState,
  type HostApplicationData,
} from "./types";

interface ApplicationStatusViewProps {
  application: HostApplicationData;
  accountState: HostApplicationAccountState;
  accountContext?: HostApplicationAccountContext;
  showSubmittedConfirmation?: boolean;
  onStartTrackingTimeline?: () => void;
  onUpdateAndResubmit?: () => void;
  onOpenDocumentsFix?: () => void;
  onRefreshStatus?: () => Promise<void>;
  onActivateApprovedHost?: () => Promise<void>;
  isRefreshing?: boolean;
  isResubmitting?: boolean;
  isActivating?: boolean;
}

type TimelineStepState = "completed" | "in_progress" | "pending" | "action_required" | "rejected";

interface WorkflowTimelineStage {
  key: string;
  label: string;
  description: string;
  state: TimelineStepState;
}

function deriveTimelineStages(
  application: HostApplicationData,
  accountState: HostApplicationAccountState,
): WorkflowTimelineStage[] {
  const stage = application.onboardingStage || "DRAFT";
  const status = application.status || accountState;
  const docs = application.documents || [];
  const hasRejectedDocs = docs.some((d) => d.status === "REJECTED" || d.resubmissionRequested);
  const allDocsVerified = docs.length >= 2 && docs.every((d) => d.status === "VERIFIED");
  const isApproved =
    status === "APPROVED" ||
    accountState === "APPROVED" ||
    accountState === "APPROVED_HOST" ||
    stage === "COMPLETED" ||
    stage === "ONBOARDING_COMPLETE";
  const isRejected = status === "REJECTED" || accountState === "REJECTED";
  const isActionRequired = accountState === "ACTION_REQUIRED";

  const docState: TimelineStepState = isApproved
    ? "completed"
    : hasRejectedDocs || isActionRequired
      ? "action_required"
      : allDocsVerified
        ? "completed"
        : "in_progress";

  const adminState: TimelineStepState = isApproved
    ? "completed"
    : ["COMPLIANCE_REVIEW", "READY_FOR_APPROVAL", "COMPLETED", "ONBOARDING_COMPLETE"].includes(stage)
      ? "completed"
      : isRejected
        ? "completed"
        : isActionRequired && !hasRejectedDocs
          ? "action_required"
          : ["IN_REVIEW", "DOCUMENTS_UNDER_REVIEW"].includes(status) ||
              ["REGISTRATION_SUBMITTED", "APPLICATION_REVIEW", "DOCUMENT_VERIFICATION"].includes(stage)
            ? "in_progress"
            : "pending";

  const complianceState: TimelineStepState = isApproved
    ? "completed"
    : ["READY_FOR_APPROVAL", "COMPLETED", "ONBOARDING_COMPLETE"].includes(stage) ||
        application.complianceStatus === "COMPLIANT"
      ? "completed"
      : isRejected || application.complianceStatus === "NON_COMPLIANT"
        ? "rejected"
        : stage === "COMPLIANCE_REVIEW" || application.complianceStatus === "UNDER_REVIEW"
          ? "in_progress"
          : isActionRequired
            ? "action_required"
            : "pending";

  const approvalState: TimelineStepState = isApproved
    ? "completed"
    : isRejected
      ? "rejected"
      : stage === "READY_FOR_APPROVAL"
        ? "in_progress"
        : "pending";

  const completeState: TimelineStepState = isApproved ? "completed" : "pending";

  return [
    {
      key: "REGISTRATION",
      label: "Registration",
      description: "Host account application created and contact details recorded.",
      state: "completed",
    },
    {
      key: "SUBMITTED",
      label: "Application submitted",
      description: "Application package and required documents submitted to Homyz.",
      state: "completed",
    },
    {
      key: "DOCUMENTS",
      label: "Documents verification",
      description: "Identity, proof of address, and supporting documents checked.",
      state: docState,
    },
    {
      key: "ADMIN_REVIEW",
      label: "Admin review",
      description: "Application eligibility and portfolio details reviewed by onboarding team.",
      state: adminState,
    },
    {
      key: "COMPLIANCE",
      label: "Compliance review",
      description: "Regulatory and trust compliance verification checks completed.",
      state: complianceState,
    },
    {
      key: "APPROVAL",
      label: "Approval decision",
      description: "Final host approval decision recorded on your application.",
      state: approvalState,
    },
    {
      key: "COMPLETE",
      label: "Onboarding complete",
      description: "Host capabilities active and ready to publish listings.",
      state: completeState,
    },
  ];
}

function StageStatusPill({ state }: { state: TimelineStepState }) {
  switch (state) {
    case "completed":
      return (
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
          Completed
        </span>
      );
    case "in_progress":
      return (
        <span className="rounded-full border border-[#FCDF9C] bg-[#FEF9EE] px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
          In progress
        </span>
      );
    case "action_required":
      return (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
          Action required
        </span>
      );
    case "rejected":
      return (
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
          Rejected
        </span>
      );
    default:
      return (
        <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-normal text-[#727272]">
          Pending
        </span>
      );
  }
}

export function ApplicationStatusView({
  application,
  accountState,
  accountContext,
  showSubmittedConfirmation = false,
  onStartTrackingTimeline,
  onOpenDocumentsFix,
  onUpdateAndResubmit,
  onRefreshStatus,
  onActivateApprovedHost,
  isRefreshing = false,
  isResubmitting = false,
  isActivating = false,
}: ApplicationStatusViewProps) {
  const [notesReply, setNotesReply] = useState(application.notes || "");
  const [resubmitError, setResubmitError] = useState<string | null>(null);

  const stages = deriveTimelineStages(application, accountState);
  const rejectedDocs = (application.documents || []).filter(
    (d) => d.status === "REJECTED" || d.resubmissionRequested,
  );
  const pendingInfoRequests = (application.infoRequests || []).filter(
    (i) => i.status === "PENDING",
  );

  const submittedDateFormatted = new Date(application.updatedAt || application.createdAt).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    },
  );

  // Phase 12: Dedicated Confirmation Screen right after submission
  if (
    showSubmittedConfirmation &&
    accountState !== "APPROVED" &&
    accountState !== "APPROVED_HOST" &&
    accountState !== "ACTION_REQUIRED" &&
    accountState !== "REJECTED"
  ) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="rounded-3xl border border-zinc-200 bg-white p-7 sm:p-10">
          <div className="flex size-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">
            <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
            </svg>
          </div>

          <h1 className="mt-5 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl">
            Your application has been submitted
          </h1>
          <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
            We received your host application and verification documents. Our team will review everything carefully before activating host access.
          </p>

          <dl className="mt-7 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-[#fbfbfa] px-5">
            <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
              <dt className="font-normal text-[#727272]">Application reference</dt>
              <dd className="font-medium text-[#1F1F1F]">{application.applicationId}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
              <dt className="font-normal text-[#727272]">Submission date</dt>
              <dd className="font-medium text-[#1F1F1F]">{submittedDateFormatted}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
              <dt className="font-normal text-[#727272]">Current status</dt>
              <dd>
                <span className="rounded-full border border-[#FCDF9C] bg-[#FEF9EE] px-2.5 py-0.5 text-xs font-medium text-amber-900">
                  Submitted · Pending review
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
              <dt className="font-normal text-[#727272]">Next step</dt>
              <dd className="font-medium text-[#1F1F1F]">Document &amp; compliance verification</dd>
            </div>
          </dl>

          <div className="mt-7 space-y-3 border-t border-zinc-200 pt-6">
            <h2 className="text-sm font-medium text-[#1F1F1F]">What happens next</h2>
            <ul className="space-y-2 text-xs font-normal leading-5 text-[#727272]">
              <li>1. Our verification team inspects your uploaded identity and address documents.</li>
              <li>2. If any updates or clearer copies are needed, we will notify you here and by email.</li>
              <li>3. Once approved, your Homyz account is activated for full hosting tools and listings.</li>
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {onStartTrackingTimeline && (
              <button
                type="button"
                onClick={onStartTrackingTimeline}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
              >
                Track application
              </button>
            )}
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50"
            >
              Return to Homyz
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6 sm:py-12">
      {/* Status Headline Card */}
      {accountState === "APPROVED" || accountState === "APPROVED_HOST" ? (
        <section className="rounded-3xl border border-emerald-200 bg-white p-7 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
              </svg>
              Approved
            </span>
            <span className="text-xs font-normal text-[#727272]">
              Reference {application.applicationId}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl">
            Your host application is approved
          </h1>
          <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
            Your verification and compliance review is complete. You can now access host tools and create or publish your property listings.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {accountContext && !accountContext.isHostRole && onActivateApprovedHost ? (
              <button
                type="button"
                onClick={() => void onActivateApprovedHost()}
                disabled={isActivating}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                {isActivating && <LoadingIcon className="mr-2 size-4 animate-spin" />}
                Start hosting
              </button>
            ) : (
              <>
                <Link
                  href="/host/dashboard"
                  className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800"
                >
                  Go to host dashboard
                </Link>
                <Link
                  href="/host/listings/new?type=HOME"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50"
                >
                  Create a listing
                </Link>
              </>
            )}
          </div>
        </section>
      ) : accountState === "REJECTED" ? (
        <section className="rounded-3xl border border-rose-200 bg-white p-7 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800">
              Not approved
            </span>
            <span className="text-xs font-normal text-[#727272]">
              Reference {application.applicationId}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl">
            Application not approved
          </h1>
          <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
            Based on our verification review, your host application cannot be approved at this time.
          </p>

          {application.rejectionReason && (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-sm text-rose-900">
              <p className="text-xs font-medium text-rose-800">Reason</p>
              <p className="mt-1 font-normal">{application.rejectionReason}</p>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/help"
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800"
            >
              Contact Homyz Support
            </Link>
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50"
            >
              Return to Homyz
            </Link>
          </div>
        </section>
      ) : accountState === "ACTION_REQUIRED" ? (
        <section className="rounded-3xl border border-rose-200 bg-white p-7 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800">
              Additional information required
            </span>
            <span className="text-xs font-normal text-[#727272]">
              Reference {application.applicationId}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl">
            Updates needed on your application
          </h1>
          <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
            Our review team requested updates before your application can move forward. Resolve the items below and resubmit.
          </p>

          <div className="mt-6 space-y-3">
            {rejectedDocs.map((doc) => {
              const docTitle =
                DOCUMENT_TYPE_METADATA.find((d) => d.value === doc.documentType)?.title ||
                doc.documentType.replace(/_/g, " ");
              return (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4"
                >
                  <p className="text-sm font-medium text-[#1F1F1F]">
                    Document replacement needed: {docTitle}
                  </p>
                  {doc.rejectionReason && (
                    <p className="mt-1 text-xs font-normal text-rose-800">
                      Reason: {doc.rejectionReason}
                    </p>
                  )}
                  {doc.resubmissionInstructions && (
                    <p className="mt-1 text-xs font-normal text-[#727272]">
                      Instructions: {doc.resubmissionInstructions}
                    </p>
                  )}
                </div>
              );
            })}

            {pendingInfoRequests.map((info) => (
              <div
                key={info.id}
                className="rounded-2xl border border-amber-200 bg-[#FEF9EE] p-4"
              >
                <p className="text-sm font-medium text-[#1F1F1F]">
                  Information requested: {info.informationRequired}
                </p>
                <p className="mt-1 text-xs font-normal text-[#727272]">{info.reason}</p>
                {info.deadline && (
                  <p className="mt-1 text-xs font-medium text-amber-900">
                    Please respond by{" "}
                    {new Date(info.deadline).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </p>
                )}
              </div>
            ))}
          </div>

          {pendingInfoRequests.length > 0 && (
            <div className="mt-5">
              <label htmlFor="resubmitNotes" className="block text-sm font-medium text-[#1F1F1F]">
                Response / updated details for reviewer
              </label>
              <textarea
                id="resubmitNotes"
                rows={3}
                value={notesReply}
                onChange={(e) => setNotesReply(e.target.value)}
                placeholder="Provide the requested clarification or confirmation..."
                className="mt-2 w-full rounded-2xl border border-zinc-300 bg-white p-3.5 text-sm font-normal text-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
              />
            </div>
          )}

          {resubmitError && (
            <p role="alert" className="mt-3 text-xs font-medium text-rose-600">
              {resubmitError}
            </p>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {onOpenDocumentsFix && (
              <button
                type="button"
                onClick={onOpenDocumentsFix}
                className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-300 bg-white px-5 text-sm font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] hover:bg-zinc-50 cursor-pointer"
              >
                {rejectedDocs.length > 0 ? "Replace documents" : "Edit application details"}
              </button>
            )}

            <button
              type="button"
              disabled={isResubmitting || rejectedDocs.length > 0}
              onClick={async () => {
                setResubmitError(null);
                try {
                  if (pendingInfoRequests.length > 0 && notesReply.trim()) {
                    await fetch("/api/v1/host/application", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "draft", notes: notesReply.trim() }),
                    });
                  }
                  if (onUpdateAndResubmit) {
                    onUpdateAndResubmit();
                  }
                } catch (err) {
                  setResubmitError(
                    err instanceof Error ? err.message : "Unable to resubmit right now.",
                  );
                }
              }}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-6 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isResubmitting && <LoadingIcon className="mr-2 size-4 animate-spin" />}
              {rejectedDocs.length > 0
                ? "Replace rejected documents first"
                : "Resubmit application"}
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl border border-zinc-200 bg-white p-7 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full border border-[#FCDF9C] bg-[#FEF9EE] px-3 py-1 text-xs font-medium text-amber-900">
              {accountState === "SUBMITTED" ? "Submitted · In queue" : "Under review"}
            </span>
            <span className="text-xs font-normal text-[#727272]">
              Reference {application.applicationId}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl">
            Your application is under review
          </h1>
          <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
            Our verification and compliance specialists are reviewing your submitted details. We will notify you as soon as review progresses.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {onRefreshStatus && (
              <button
                type="button"
                onClick={() => void onRefreshStatus()}
                disabled={isRefreshing}
                className="inline-flex h-10 items-center justify-center rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] disabled:opacity-50 cursor-pointer"
              >
                {isRefreshing ? "Refreshing…" : "Refresh status"}
              </button>
            )}
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-full border border-zinc-300 bg-white px-4 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F]"
            >
              Return to Homyz
            </Link>
          </div>
        </section>
      )}

      {/* Clean 7-Stage Vertical Timeline */}
      <section
        aria-labelledby="application-timeline-heading"
        className="rounded-3xl border border-zinc-200 bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-4">
          <div>
            <h2 id="application-timeline-heading" className="text-base font-medium text-[#1F1F1F]">
              Application progress
            </h2>
            <p className="mt-0.5 text-xs font-normal text-[#727272]">
              Track every verification milestone from submission to activation.
            </p>
          </div>
          <span className="text-xs font-normal text-[#727272]">
            Last updated {submittedDateFormatted}
          </span>
        </div>

        <ol className="mt-6 space-y-5">
          {stages.map((st, idx) => {
            const isLast = idx === stages.length - 1;
            return (
              <li key={st.key} className="relative flex gap-4">
                {/* Vertical connector line */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[13px] top-7 h-[calc(100%+0.5rem)] w-px ${
                      st.state === "completed" ? "bg-emerald-300" : "bg-zinc-200"
                    }`}
                  />
                )}

                {/* Node circle */}
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium ${
                    st.state === "completed"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : st.state === "action_required" || st.state === "rejected"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : st.state === "in_progress"
                          ? "border-[#1F1F1F] bg-[#FCDF9C] text-[#1F1F1F]"
                          : "border-zinc-300 bg-white text-[#727272]"
                  }`}
                >
                  {st.state === "completed" ? (
                    <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
                    </svg>
                  ) : st.state === "action_required" || st.state === "rejected" ? (
                    "!"
                  ) : (
                    idx + 1
                  )}
                </span>

                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-1 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1F1F1F]">{st.label}</p>
                    <p className="mt-0.5 text-xs font-normal leading-5 text-[#727272]">
                      {st.description}
                    </p>
                  </div>
                  <div className="shrink-0 pt-0.5">
                    <StageStatusPill state={st.state} />
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

