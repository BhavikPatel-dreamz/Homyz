"use client";

import React, { useState, FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { BackButton } from "@/components/ui/back-button";
import { AttachmentPicker } from "@/components/support/attachment-picker";
import { useCurrency } from "@/lib/currency-context";
import { useLanguage } from "@/lib/i18n/language-context";

interface HostDisputeDetailsProps {
  initialData: {
    dispute: {
      id: string;
      caseReference: string;
      category: string;
      status: string;
      disputeWorkflowStatus: string;
      severity: string;
      description: string | null;
      resolutionNotes: string | null;
      createdAt: string | Date;
      updatedAt: string | Date;
      resolvedAt: string | Date | null;
      responseRequired: boolean;
      reporterRole: string;
      isReporter: boolean;
      hasAssignedReviewer: boolean;
      resolution: {
        decisionCategory: string;
        explanation: string;
        resolvedAt: string;
        resolvedByEmail?: string;
        refundRequestId?: string | null;
      } | null;
      resolutionProposals: Array<{
        id: string;
        proposalType: string;
        explanation: string;
        status: string;
        createdAt: string;
        evidenceIds: string[];
      }>;
      infoRequests: Array<{
        id: string;
        message: string;
        status: string;
        createdAt: string;
        respondedAt: string | null;
      }>;
      timeline: Array<{
        id: string;
        event: string;
        title: string;
        description: string;
        timestamp: string;
      }>;
      evidence: Array<{
        id: string;
        fileName: string;
        mimeType: string;
        createdAt: string;
        url: string;
      }>;
      replies: Array<{
        id: string;
        content: string | null;
        audience: string;
        createdAt: string;
        evidenceIds: string[];
      }>;
      privateNotes: Array<{
        id: string;
        content: string;
        createdAt: string;
        updatedAt: string;
      }>;
      closed: boolean;
    };
    booking: {
      id: string;
      status: string;
      startDate: string | Date;
      endDate: string | Date;
      guests: number;
      totalPrice?: number | null;
      currency?: string;
      user?: {
        id: string;
        name: string | null;
        image: string | null;
      } | null;
    } | null;
    listing: {
      id: string;
      title: string;
      city?: string | null;
      country?: string | null;
      photos?: string[];
    } | null;
  };
}

type TabType =
  | "overview"
  | "conversation"
  | "notes"
  | "evidence"
  | "activity"
  | "resolution";

function formatDate(
  val: string | Date | null | undefined,
  includeTime = false,
  locale = "en-US",
) {
  if (!val) return "—";
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      ...(includeTime ? { timeStyle: "short" } : {}),
    }).format(new Date(val));
  } catch {
    return String(val);
  }
}

export function HostDisputeDetailsClient({
  initialData,
}: HostDisputeDetailsProps) {
  const router = useRouter();
  const { formatPrice } = useCurrency();
  const { t, language } = useLanguage();
  const locale = language || "en-US";
  const { dispute, booking, listing } = initialData;

  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const isOpen = !dispute.closed && dispute.status !== "RESOLVED";

  // Reply state
  const [replyContent, setReplyContent] = useState("");
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // Standalone evidence tab state
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);

  // Private Note state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteContent, setNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Resolution Proposal Modal state
  const [proposeModalOpen, setProposeModalOpen] = useState(false);
  const [proposalType, setProposalType] = useState("ISSUE_FIXED");
  const [proposalExplanation, setProposalExplanation] = useState("");
  const [proposalFiles, setProposalFiles] = useState<File[]>([]);
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);

  // Resolve Own Complaint Modal state
  const [resolveOwnModalOpen, setResolveOwnModalOpen] = useState(false);
  const [resolveOwnAction, setResolveOwnAction] = useState<
    "RESOLVE" | "WITHDRAW"
  >("RESOLVE");
  const [resolveOwnNotes, setResolveOwnNotes] = useState("");
  const [isSubmittingResolveOwn, setIsSubmittingResolveOwn] = useState(false);

  // Feedback notifications
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Handle Reply
  async function handleSendReply(e: FormEvent) {
    e.preventDefault();
    if (!replyContent.trim() && replyFiles.length === 0) return;

    setIsSubmittingReply(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const body = new FormData();
      body.set("content", replyContent);
      replyFiles.forEach((file) => body.append("evidence", file));

      const endpoint = dispute.responseRequired
        ? `/api/v1/host/disputes/${dispute.id}/response`
        : `/api/v1/host/disputes/${dispute.id}/replies`;

      const res = await fetch(endpoint, { method: "POST", body });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error?.message || t("host_dispute_err_send_reply", "Failed to send reply"));

      setReplyContent("");
      setReplyFiles([]);
      setSuccessMessage(
        dispute.responseRequired
          ? t("host_dispute_msg_response_submitted", "Your requested response was submitted to Homyz Support.")
          : t("host_dispute_msg_reply_sent", "Your reply was sent to Homyz Support."),
      );
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_submit_response", "Failed to submit response."),
      );
    } finally {
      setIsSubmittingReply(false);
    }
  }

  async function handleUploadEvidence() {
    if (!isOpen || evidenceFiles.length === 0) return;

    setIsUploadingEvidence(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const body = new FormData();
      evidenceFiles.forEach((file) => body.append("evidence", file));
      const res = await fetch(`/api/v1/host/disputes/${dispute.id}/evidence`, {
        method: "POST",
        body,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message || t("host_dispute_err_upload_evidence", "Failed to upload evidence."));
      }
      setEvidenceFiles([]);
      setSuccessMessage(
        t("host_dispute_msg_evidence_uploaded", { count: evidenceFiles.length }, "{count} evidence file(s) uploaded securely."),
      );
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_upload_evidence", "Failed to upload evidence."),
      );
    } finally {
      setIsUploadingEvidence(false);
    }
  }

  // Handle Save Private Note
  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (!noteContent.trim()) return;

    setIsSavingNote(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const endpoint = editingNoteId
        ? `/api/v1/host/disputes/${dispute.id}/notes/${editingNoteId}`
        : `/api/v1/host/disputes/${dispute.id}/notes`;

      const res = await fetch(endpoint, {
        method: editingNoteId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteContent.trim() }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error?.message || t("host_dispute_err_save_note", "Failed to save private note."));

      const wasEditing = Boolean(editingNoteId);
      setNoteModalOpen(false);
      setEditingNoteId(null);
      setNoteContent("");
      setSuccessMessage(
        wasEditing
          ? t("host_dispute_msg_note_updated", "Private note updated.")
          : t("host_dispute_msg_note_saved", "Private note saved. Only you can view it."),
      );
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_save_note_short", "Failed to save note."),
      );
    } finally {
      setIsSavingNote(false);
    }
  }

  // Handle Delete Note
  async function handleDeleteNote(noteId: string) {
    if (!window.confirm(t("host_dispute_confirm_delete_note", "Are you sure you want to delete this private note?")))
      return;

    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(
        `/api/v1/host/disputes/${dispute.id}/notes/${noteId}`,
        {
          method: "DELETE",
        },
      );
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error?.message || t("host_dispute_err_delete_note", "Failed to delete note."));

      setSuccessMessage(t("host_dispute_msg_note_deleted", "Private note deleted."));
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_delete_note", "Failed to delete note."),
      );
    }
  }

  // Handle Propose Resolution
  async function handleProposeResolution(e: FormEvent) {
    e.preventDefault();
    if (!proposalExplanation.trim()) return;

    setIsSubmittingProposal(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const body = new FormData();
      body.set("proposalType", proposalType);
      body.set("explanation", proposalExplanation.trim());
      proposalFiles.forEach((file) => body.append("evidence", file));

      const res = await fetch(
        `/api/v1/host/disputes/${dispute.id}/propose-resolution`,
        {
          method: "POST",
          body,
        },
      );
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error?.message || t("host_dispute_err_submit_proposal", "Failed to submit resolution proposal."),
        );

      setProposeModalOpen(false);
      setProposalExplanation("");
      setProposalFiles([]);
      setSuccessMessage(
        t("host_dispute_msg_proposal_submitted", "Resolution proposal submitted for review by Homyz Support."),
      );
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_submit_proposal_short", "Failed to submit proposal."),
      );
    } finally {
      setIsSubmittingProposal(false);
    }
  }

  // Handle Resolve Own Complaint
  async function handleResolveOwnComplaint(e: FormEvent) {
    e.preventDefault();
    setIsSubmittingResolveOwn(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(
        `/api/v1/host/disputes/${dispute.id}/resolve-own`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: resolveOwnAction,
            notes: resolveOwnNotes.trim() || undefined,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error?.message || t("host_dispute_err_update_complaint", "Failed to update complaint status."),
        );

      setResolveOwnModalOpen(false);
      setResolveOwnNotes("");
      setSuccessMessage(
        resolveOwnAction === "RESOLVE"
          ? t("host_dispute_msg_complaint_resolved", "Your dispute complaint has been marked as resolved.")
          : t("host_dispute_msg_complaint_withdrawn", "Your dispute complaint has been successfully withdrawn."),
      );
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : t("host_dispute_err_update_case", "Failed to update case."),
      );
    } finally {
      setIsSubmittingResolveOwn(false);
    }
  }

  const tabs: Array<{ id: TabType; label: string; count?: number }> = [
    { id: "overview", label: t("host_dispute_tab_overview", "Case Overview") },
    {
      id: "conversation",
      label: t("host_dispute_tab_conversation", "Conversation"),
      count: dispute.infoRequests.length + dispute.replies.length,
    },
    { id: "notes", label: t("host_dispute_tab_notes", "My Notes"), count: dispute.privateNotes.length },
    { id: "evidence", label: t("host_dispute_tab_evidence", "Evidence"), count: dispute.evidence.length },
    {
      id: "activity",
      label: t("host_dispute_tab_activity", "Activity Timeline"),
      count: dispute.timeline.length,
    },
    {
      id: "resolution",
      label: t("host_dispute_tab_resolution", "Resolution"),
      count: dispute.resolutionProposals.length,
    },
  ];

  return (
    <div className="w-full space-y-8 font-sans text-[#1F1F1F]">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2.5 sm:gap-3 text-xs sm:text-sm min-w-0">
        <BackButton
          onClick={() => {
            if (window.history.length > 1) {
              router.back();
            } else {
              router.push("/host/support");
            }
          }}
          aria-label={t("host_dispute_back_res_center_aria", "Back to Resolution Center")}
          className="shrink-0"
        />
        <nav
          aria-label={t("host_dispute_breadcrumb_aria", "Breadcrumb")}
          className="flex items-center gap-1.5 sm:gap-2 text-[#727272] min-w-0 py-0.5 overflow-hidden"
        >
          <Link
            href="/host/support"
            className="shrink-0 font-normal hover:text-[#1F1F1F] transition-colors"
          >
            {t("host_dispute_case_details_link", "Case Details")}
          </Link>
          <span
            className="text-[#727272] shrink-0 font-normal"
            aria-hidden="true"
          >
            /
          </span>
          <span className="text-[#1F1F1F] font-medium truncate">
            #{dispute.caseReference}
          </span>
        </nav>
      </div>

      {/* Main Header with Actions */}
      <header className="flex flex-col gap-4 sm:gap-5 border-b border-zinc-200 pb-6 sm:pb-7 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2.5 min-w-0 flex-1">
          {/* Status & Category Badges */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <span className="text-xs sm:text-sm font-medium text-[#727272]">
              {t("host_dispute_case_ref", { ref: dispute.caseReference }, "Case #{ref}")}
            </span>
            {dispute.responseRequired && (
              <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 sm:px-3.5 sm:py-1 text-xs font-medium text-amber-900 shadow-2xs">
                {t("host_dispute_response_required", "Response Required")}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-full px-3 py-0.5 sm:px-3.5 sm:py-1 text-xs font-medium ${
                dispute.status === "RESOLVED"
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  : "bg-blue-100 text-blue-800 border border-blue-200"
              }`}
            >
              {dispute.status === "RESOLVED"
                ? t("host_res_center_status_resolved", "Resolved")
                : dispute.disputeWorkflowStatus === "UNDER_REVIEW"
                  ? t("host_res_center_status_under_review", "Under Review")
                  : dispute.disputeWorkflowStatus.replaceAll("_", " ")}
            </span>
            <span className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-medium text-[#727272]">
              {t("host_dispute_priority_badge", { severity: dispute.severity }, "{severity} Priority")}
            </span>
            <span className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-medium text-[#727272]">
              {t(
                "host_res_center_reported_by",
                { role: dispute.reporterRole.toLowerCase() },
                `Reported by ${dispute.reporterRole.toLowerCase()}`,
              )}
            </span>
          </div>

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-medium tracking-tight text-[#1F1F1F] leading-tight pt-0.5">
            {dispute.category.replaceAll("_", " ")}
          </h1>

          {/* Subtitle / Metadata */}
          <p className="text-xs sm:text-sm text-[#727272] leading-relaxed">
            {listing?.title ? (
              <span className="font-medium text-[#1F1F1F]">
                {listing.title}
              </span>
            ) : null}
            {booking?.id
              ? ` · ${t("host_res_center_booking_label", { id: booking.id.slice(0, 12) }, `Booking #${booking.id.slice(0, 12)}`)}`
              : ""}
            {` · ${t("host_res_center_filed_label", { date: formatDate(dispute.createdAt, false, locale) }, `Filed: ${formatDate(dispute.createdAt, false, locale)}`)}`}
          </p>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0 w-full xl:w-auto">
          {isOpen && (
            <>
              <button
                type="button"
                onClick={() => setProposeModalOpen(true)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-[#1F1F1F] transition-all hover:border-[#1F1F1F] shadow-xs cursor-pointer text-center w-full sm:w-auto"
              >
                <span>
                  {t("host_dispute_propose_title", "Propose Resolution")}
                </span>
              </button>

              {dispute.isReporter && (
                <button
                  type="button"
                  onClick={() => setResolveOwnModalOpen(true)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-sm font-medium text-emerald-800 transition-all hover:bg-emerald-100 shadow-xs cursor-pointer text-center w-full sm:w-auto"
                >
                  <span>
                    {t("host_dispute_resolve_own_title", "Resolve Complaint")}
                  </span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingNoteId(null);
              setNoteContent("");
              setNoteModalOpen(true);
            }}
            className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#727272] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1F1F] hover:text-white transition-all hover:border-[#1F1F1F] hover:bg-[#1F1F1F] shadow-xs cursor-pointer text-center w-full sm:w-auto"
          >
            <svg
              className="size-4 shrink-0 transition-colors text-[#1F1F1F] group-hover:text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>
              {t("host_dispute_add_internal_note", "Add Internal Note")}
            </span>
          </button>
        </div>
      </header>

      {/* Action Notifications */}
      {successMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5 text-sm font-medium text-emerald-900 shadow-xs">
          <span>{successMessage}</span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="font-medium text-emerald-700 hover:text-emerald-950 p-1 text-base shrink-0"
          >
            ✕
          </button>
        </div>
      )}
      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5 text-sm font-medium text-red-900 shadow-xs">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="font-medium text-red-700 hover:text-red-950 p-1 text-base shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main 2-Column Responsive Layout (65-70% Content / 30-35% Sidebar) */}
      <div className="grid gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* LEFT COLUMN: Tabs & Main Content */}
        <div className="space-y-6 min-w-0">
          {/* Navigation Tabs Bar */}
          <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
            <div className="flex gap-2 sm:gap-2.5 overflow-x-auto border-b border-zinc-200 pb-3 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 min-h-10 sm:min-h-11 items-center gap-2 sm:gap-2.5 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-[#1F1F1F] text-white shadow-xs"
                      : "border border-zinc-300 bg-white text-[#1F1F1F] hover:border-[#1F1F1F]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && tab.count > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] sm:text-xs font-medium ${
                        activeTab === tab.id
                          ? "bg-white/20 text-white"
                          : "bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Response Required Alert Card if applicable */}
              {dispute.responseRequired && isOpen && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 sm:p-6 shadow-xs">
                  <div className="flex items-start gap-3 sm:gap-3.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-900 font-medium text-sm">
                      !
                    </span>
                    <div className="flex-1 space-y-1.5 min-w-0">
                      <h3 className="text-base font-medium text-amber-950">
                        {t("host_dispute_action_required_inquiry", "Action Required: Support Inquiry")}
                      </h3>
                      <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                        {t(
                          "host_dispute_action_required_desc",
                          "Homyz Support has requested information from you regarding this case. Please review the inquiry in the Conversation tab and submit your response.",
                        )}
                      </p>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab("conversation")}
                          className="w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-amber-900 px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-medium text-white hover:bg-black transition-colors cursor-pointer text-center"
                        >
                          {t("host_dispute_go_to_inquiry", "Go to Response Inquiry")}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Complaint Description Card */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-zinc-100 pb-4">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t("host_dispute_complaint_details_heading", "Complaint & Issue Details")}
                  </h2>
                  <span className="text-xs sm:text-sm font-medium text-[#727272]">
                    {t(
                      "host_res_center_reported_by",
                      { role: dispute.reporterRole.toLowerCase() },
                      `Reported by ${dispute.reporterRole}`,
                    )}
                  </span>
                </div>
                <div className="mt-5">
                  <p className="text-sm sm:text-base leading-relaxed text-[#1F1F1F] whitespace-pre-wrap">
                    {dispute.description ||
                      t("host_dispute_no_written_statement", "No additional written statement was provided.")}
                  </p>
                </div>
              </section>

              {/* Official Case Decision (if resolved) */}
              {dispute.resolution && (
                <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 sm:p-7 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-2 border-b border-emerald-200/60 pb-4">
                    <div>
                      <span className="text-xs sm:text-sm font-medium text-[#727272]">
                        {t("host_dispute_official_decision_label", "Official Case Decision")}
                      </span>
                      <h2 className="text-lg sm:text-xl font-medium text-[#1f1f1f] mt-1">
                        {dispute.resolution.decisionCategory.replaceAll(
                          "_",
                          " ",
                        )}
                      </h2>
                    </div>
                    <span className="self-start sm:self-center rounded-full bg-emerald-100 border border-emerald-200 px-3.5 py-1 text-xs font-medium text-emerald-800">
                      {t(
                        "host_dispute_resolved_on",
                        { date: formatDate(dispute.resolution.resolvedAt, false, locale) },
                        "Resolved on {date}",
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-medium text-[#727272] block mb-1.5">
                      {t("host_dispute_decision_explanation_heading", "Decision Explanation & Terms")}
                    </span>
                    <p className="text-sm sm:text-base leading-relaxed text-[#1f1f1f] whitespace-pre-wrap">
                      {dispute.resolution.explanation}
                    </p>
                  </div>
                </section>
              )}

              {/* Quick Actions Panel */}
              {/* {isOpen && (
                <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F] mb-4">
                    Available Host Case Actions
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                    <div
                      onClick={() => setActiveTab("conversation")}
                      className="cursor-pointer rounded-2xl border border-zinc-200 p-4 sm:p-5 hover:border-[#1F1F1F] transition-all bg-zinc-50/50 hover:bg-zinc-50"
                    >
                      <h4 className="text-sm sm:text-base font-medium text-[#1F1F1F]">
                        Send Reply
                      </h4>
                      <p className="text-xs sm:text-sm text-[#727272] mt-1.5 leading-relaxed">
                        Submit official statements or responses directly to
                        Homyz Support.
                      </p>
                    </div>
                    <div
                      onClick={() => setProposeModalOpen(true)}
                      className="cursor-pointer rounded-2xl border border-zinc-200 p-4 sm:p-5 hover:border-[#1F1F1F] transition-all bg-zinc-50/50 hover:bg-zinc-50"
                    >
                      <h4 className="text-sm sm:text-base font-medium text-[#1F1F1F]">
                        Propose Settlement
                      </h4>
                      <p className="text-xs sm:text-sm text-[#727272] mt-1.5 leading-relaxed">
                        Offer a mutual resolution, replacement, or on-site
                        remedy for review.
                      </p>
                    </div>
                    <div
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteContent("");
                        setNoteModalOpen(true);
                      }}
                      className="cursor-pointer rounded-2xl border border-zinc-200 p-4 sm:p-5 hover:border-[#1F1F1F] transition-all bg-zinc-50/50 hover:bg-zinc-50 sm:col-span-2 lg:col-span-1"
                    >
                      <h4 className="text-sm sm:text-base font-medium text-[#1F1F1F]">
                        Private Note
                      </h4>
                      <p className="text-xs sm:text-sm text-[#727272] mt-1.5 leading-relaxed">
                        Record private notes and reminders visible only to you.
                      </p>
                    </div>
                  </div>
                </section>
              )} */}
            </div>
          )}

          {/* TAB 2: CONVERSATION */}
          {activeTab === "conversation" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-zinc-100 pb-4">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t("host_dispute_support_comms_heading", "Support Communications")}
                  </h2>
                  <span className="text-xs sm:text-sm text-[#727272]">
                    {t("host_dispute_visible_to_support", "Visible to Homyz Support")}
                  </span>
                </div>

                {dispute.infoRequests.length === 0 &&
                dispute.replies.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#727272] italic">
                    {t("host_dispute_no_comms_yet", "No communication messages exchanged yet.")}
                  </div>
                ) : (
                  <div className="mt-6 space-y-4">
                    {/* Information requests from Admin/Support */}
                    {dispute.infoRequests.map((request) => (
                      <article
                        key={request.id}
                        className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-6 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-2">
                          <span className="text-sm sm:text-base font-medium text-amber-950 flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full bg-amber-500 shrink-0" />
                            {t("host_dispute_support_request_title", "Homyz Support Request")}
                          </span>
                          <span
                            className={`self-start sm:self-center rounded-full px-3 py-0.5 text-xs font-normal ${
                              request.status === "PENDING_RESPONSE"
                                ? "bg-amber-200 text-amber-900"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {request.status === "PENDING_RESPONSE"
                              ? t("host_dispute_response_required", "Response Required")
                              : t("host_dispute_status_responded", "Responded")}
                          </span>
                        </div>
                        <p className="text-sm sm:text-base text-[#1F1F1F] whitespace-pre-wrap leading-relaxed">
                          {request.message}
                        </p>
                        <p className="text-xs text-[#727272]">
                          {formatDate(request.createdAt, true, locale)}
                        </p>
                      </article>
                    ))}

                    {/* Host Replies */}
                    {dispute.replies.map((reply) => (
                      <article
                        key={reply.id}
                        className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-4 sm:p-6 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-1.5 sm:gap-2">
                          <span className="text-sm sm:text-base font-medium text-[#1F1F1F] flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#1F1F1F] shrink-0" />
                            {t("host_dispute_your_reply_title", "Your Host Reply")}
                          </span>
                          <span className="text-xs text-[#727272]">
                            {t("host_dispute_sent_to_support", "Sent to Homyz Support")}
                          </span>
                        </div>
                        <p className="text-sm sm:text-base text-[#1F1F1F] whitespace-pre-wrap leading-relaxed">
                          {reply.content || t("host_dispute_evidence_files_submitted", "Evidence files submitted.")}
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-1 text-xs text-[#727272]">
                          <span>{formatDate(reply.createdAt, true, locale)}</span>
                          {reply.evidenceIds.length > 0 && (
                            <span className="font-medium">
                              {t(
                                "host_dispute_files_attached_count",
                                { count: reply.evidenceIds.length },
                                "{count} file(s) attached",
                              )}
                            </span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Message Composer (if case is open) */}
              {isOpen && (
                <section
                  id="reply-composer"
                  className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs space-y-4"
                >
                  <div>
                    <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                      {dispute.responseRequired
                        ? t("host_dispute_submit_requested_info", "Submit Requested Information")
                        : t("host_dispute_send_official_reply", "Send Official Reply to Support")}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#727272]">
                      {t(
                        "host_dispute_official_record_note",
                        "This response is recorded in the official investigation record and shared with Homyz Support.",
                      )}
                    </p>
                  </div>

                  <form onSubmit={handleSendReply} className="space-y-4">
                    <textarea
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      rows={5}
                      maxLength={4000}
                      placeholder={t(
                        "host_dispute_reply_placeholder",
                        "Type your official message or response details...",
                      )}
                      className="w-full rounded-xl border border-zinc-300 p-3.5 sm:p-4 text-sm sm:text-base outline-none focus:border-[#1F1F1F] min-h-[120px] sm:min-h-[140px]"
                    />

                    <AttachmentPicker
                      files={replyFiles}
                      onChange={setReplyFiles}
                      onError={setErrorMessage}
                      disabled={isSubmittingReply}
                      label={t("host_dispute_attach_evidence_optional", "Attach evidence (optional)")}
                    />

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={
                          isSubmittingReply ||
                          (!replyContent.trim() && replyFiles.length === 0)
                        }
                        className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full bg-[#1F1F1F] border border-[#1f1f1f] px-6 py-2.5 text-sm font-medium text-white hover:text-[#1f1f1f] hover:bg-white transition-all duration-300 disabled:opacity-50 cursor-pointer text-center"
                      >
                        {isSubmittingReply
                          ? t("host_dispute_btn_sending", "Sending...")
                          : dispute.responseRequired
                            ? t("host_dispute_btn_submit_response", "Submit Response")
                            : t("host_dispute_btn_send_reply", "Send Reply")}
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </div>
          )}

          {/* TAB 3: MY NOTES */}
          {activeTab === "notes" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-3 border-b border-zinc-100 pb-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                      {t(
                        "host_dispute_my_notes_heading",
                        { count: dispute.privateNotes.length },
                        "My Private Case Notes ({count})",
                      )}
                    </h2>
                    <span className="text-xs font-normal text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full inline-block mt-1.5">
                      {t("host_dispute_private_note_badge", "🔒 Private Note — Not shared with Guest or Admin")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(null);
                      setNoteContent("");
                      setNoteModalOpen(true);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1F1F1F] px-5 py-2.5 text-sm font-medium text-white hover:text-[#1f1f1f] hover:bg-white border border-[#1f1f1f] transition-all cursor-pointer text-center"
                  >
                    <svg
                      className="size-4 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span>{t("host_dispute_add_note_btn", "Add Note")}</span>
                  </button>
                </div>

                {dispute.privateNotes.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#727272] space-y-1">
                    <p className="text-base">
                      {t("host_dispute_no_notes_saved", "You haven't saved any private notes for this case.")}
                    </p>
                    <p className="text-sm">
                      {t(
                        "host_dispute_notes_hint",
                        "Keep personal reminders, inspection findings, or timeline notes for your records.",
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 space-y-4">
                    {dispute.privateNotes.map((note) => (
                      <article
                        key={note.id}
                        className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 sm:p-6 space-y-3 transition-all hover:border-zinc-300"
                      >
                        <p className="text-sm sm:text-base text-[#1F1F1F] whitespace-pre-wrap leading-relaxed">
                          {note.content}
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-2 pt-3 border-t border-zinc-200/60 text-xs text-[#727272]">
                          <span>
                            {note.updatedAt !== note.createdAt
                              ? t(
                                  "host_dispute_note_updated_on",
                                  { date: formatDate(note.updatedAt, true, locale) },
                                  "Updated on {date}",
                                )
                              : t(
                                  "host_dispute_note_created_on",
                                  { date: formatDate(note.createdAt, true, locale) },
                                  "Created on {date}",
                                )}
                          </span>
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(note.id);
                                setNoteContent(note.content);
                                setNoteModalOpen(true);
                              }}
                              className="font-medium text-[#1F1F1F] underline underline-offset-2 hover:text-[#555] cursor-pointer"
                            >
                              {t("common_edit", "Edit")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(note.id)}
                              className="font-medium text-red-600 underline underline-offset-2 hover:text-red-800 cursor-pointer"
                            >
                              {t("common_delete", "Delete")}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: EVIDENCE */}
          {activeTab === "evidence" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-zinc-100 pb-4">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t(
                      "host_dispute_uploaded_evidence_heading",
                      { count: dispute.evidence.length },
                      "Uploaded Case Evidence ({count})",
                    )}
                  </h2>
                  <span className="text-xs sm:text-sm text-[#727272]">
                    {t("host_dispute_secure_storage", "Secure platform storage")}
                  </span>
                </div>

                <div className="mt-5">
                  <AttachmentPicker
                    files={evidenceFiles}
                    onChange={setEvidenceFiles}
                    onError={setErrorMessage}
                    disabled={!isOpen || isUploadingEvidence}
                    label={t("host_dispute_upload_evidence_label", "Upload case evidence")}
                    description={t("host_dispute_upload_evidence_desc", "JPG, PNG, WEBP, or PDF files — up to 5 files, 15 MB each.")}
                  />
                  <button
                    type="button"
                    onClick={() => void handleUploadEvidence()}
                    disabled={
                      !isOpen ||
                      isUploadingEvidence ||
                      evidenceFiles.length === 0
                    }
                    className="mt-3 inline-flex items-center justify-center rounded-xl bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isUploadingEvidence
                      ? t("messages_attachment_uploading", "Uploading...")
                      : t(
                          "host_dispute_btn_upload_evidence",
                          { count: evidenceFiles.length },
                          "Upload {count} evidence file(s)",
                        )}
                  </button>
                </div>

                {dispute.evidence.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#727272] italic">
                    {t(
                      "host_dispute_no_evidence_yet",
                      "No evidence files uploaded by you yet. Upload photos or documents directly above, or attach them to a reply or resolution proposal.",
                    )}
                  </div>
                ) : (
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                    {dispute.evidence.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-zinc-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-3 bg-zinc-50/50 hover:border-zinc-400 transition-all"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-medium text-[#1F1F1F] truncate">
                            {item.fileName}
                          </p>
                          <p className="text-xs text-[#727272]">
                            {t(
                              "host_dispute_uploaded_date",
                              { date: formatDate(item.createdAt, false, locale) },
                              "Uploaded {date}",
                            )}
                          </p>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full sm:w-auto text-center inline-flex items-center justify-center rounded-xl bg-white border border-zinc-300 px-4 py-2 text-xs sm:text-sm font-medium text-[#1F1F1F] hover:bg-zinc-100 shrink-0 transition-colors"
                        >
                          {t("host_dispute_view_download", "View / Download")}
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 5: ACTIVITY TIMELINE */}
          {activeTab === "activity" && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-zinc-100 pb-4">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t("host_dispute_tab_activity", "Activity Timeline")}
                  </h2>
                  <span className="text-xs sm:text-sm text-[#727272]">
                    {t("host_dispute_official_audit_history", "Official audit history")}
                  </span>
                </div>

                {dispute.timeline.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#727272] italic">
                    {t("host_dispute_no_milestones_yet", "No milestone events recorded yet.")}
                  </div>
                ) : (
                  <ol className="mt-6 space-y-5 sm:space-y-6 border-l-2 border-zinc-200 pl-4 sm:pl-5 ml-2.5 sm:ml-3">
                    {dispute.timeline.map((event) => (
                      <li key={event.id} className="relative pl-3">
                        <span className="absolute -left-[25px] sm:-left-[28px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#1F1F1F]" />
                        <div className="space-y-1">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-0.5 sm:gap-2">
                            <h4 className="text-sm sm:text-base font-medium text-[#1F1F1F]">
                              {event.title}
                            </h4>
                            <span className="text-xs text-[#727272]">
                              {formatDate(event.timestamp, true, locale)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#555] leading-relaxed">
                            {event.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}

          {/* TAB 6: RESOLUTION */}
          {activeTab === "resolution" && (
            <div className="space-y-6">
              {/* Official Final Decision */}
              {dispute.resolution ? (
                <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 sm:p-7 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-2 border-b border-emerald-200 pb-4">
                    <div>
                      <span className="text-xs sm:text-sm font-medium text-[#727272]">
                        {t("host_dispute_final_decision_label", "Final Resolution Decision")}
                      </span>
                      <h2 className="text-lg sm:text-xl font-medium text-emerald-950 mt-0.5">
                        {dispute.resolution.decisionCategory.replaceAll(
                          "_",
                          " ",
                        )}
                      </h2>
                    </div>
                    <span className="self-start sm:self-center rounded-full bg-emerald-100 border border-emerald-200 px-3.5 py-1 text-xs font-medium text-emerald-800">
                      {t(
                        "host_dispute_resolved_short",
                        { date: formatDate(dispute.resolution.resolvedAt, false, locale) },
                        "Resolved {date}",
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs sm:text-sm font-medium text-[#727272] block mb-1.5">
                      {t("host_dispute_official_explanation_label", "Official Decision Explanation")}
                    </span>
                    <p className="text-sm sm:text-base leading-relaxed text-emerald-950 whitespace-pre-wrap">
                      {dispute.resolution.explanation}
                    </p>
                  </div>
                </section>
              ) : (
                <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs space-y-4">
                  <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t("host_dispute_investigation_active_title", "Dispute Investigation Active")}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#727272] leading-relaxed">
                    {t(
                      "host_dispute_investigation_active_desc",
                      "This case is currently under review by Homyz Support. As a host, you can propose a mutual resolution or mark your own complaint as resolved.",
                    )}
                  </p>
                  {isOpen && (
                    <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 pt-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setProposeModalOpen(true)}
                        className="w-full sm:w-auto text-center inline-flex items-center justify-center rounded-full bg-[#1F1F1F] px-5 py-2.5 text-sm font-medium text-white hover:bg-black transition-all cursor-pointer"
                      >
                        {t("host_dispute_propose_title", "Propose Resolution Outcome")}
                      </button>
                      {dispute.isReporter && (
                        <button
                          type="button"
                          onClick={() => setResolveOwnModalOpen(true)}
                          className="w-full sm:w-auto text-center inline-flex items-center justify-center rounded-full border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100 transition-all cursor-pointer"
                        >
                          {t("host_dispute_btn_resolve_withdraw_own", "Resolve / Withdraw My Complaint")}
                        </button>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Resolution Proposals Tracking */}
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-7 shadow-xs">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
                  <h2 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                    {t(
                      "host_dispute_submitted_proposals_heading",
                      { count: dispute.resolutionProposals.length },
                      "Your Submitted Proposals ({count})",
                    )}
                  </h2>
                </div>

                {dispute.resolutionProposals.length === 0 ? (
                  <div className="py-14 text-center text-sm text-[#727272] italic">
                    {t("host_dispute_no_proposals_yet", "No resolution proposals submitted yet.")}
                  </div>
                ) : (
                  <div className="mt-6 space-y-4">
                    {dispute.resolutionProposals.map((proposal) => (
                      <article
                        key={proposal.id}
                        className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 sm:p-6 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:items-center justify-between gap-2">
                          <span className="text-sm sm:text-base font-medium text-[#1F1F1F]">
                            {t("host_dispute_proposal_prefix", "Proposal:")}{" "}
                            {proposal.proposalType.replaceAll("_", " ")}
                          </span>
                          <span className="self-start sm:self-center rounded-full bg-blue-100 text-blue-800 px-3 py-0.5 text-xs font-medium">
                            {proposal.status}
                          </span>
                        </div>
                        <p className="text-sm sm:text-base text-[#1F1F1F] whitespace-pre-wrap leading-relaxed">
                          {proposal.explanation}
                        </p>
                        <p className="text-xs text-[#727272]">
                          {formatDate(proposal.createdAt, true, locale)}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Sticky Case Information Sidebar */}
        <aside className="space-y-6 lg:sticky lg:top-8 lg:self-start">
          {/* Section 1: Case Summary */}
          <section className="rounded-2xl border border-zinc-200 p-5 sm:p-6 bg-white shadow-xs">
            <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F] border-b border-zinc-100 pb-3">
              {t("host_dispute_case_summary_heading", "Case Summary")}
            </h3>
            <dl className="mt-4 divide-y divide-zinc-100 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_case_status_label", "Case Status")}</dt>
                <dd className="font-medium text-[#1F1F1F]">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      dispute.status === "RESOLVED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {dispute.disputeWorkflowStatus.replaceAll("_", " ")}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_priority_label", "Priority")}</dt>
                <dd className="font-medium uppercase text-[#1F1F1F]">
                  {dispute.severity}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_issue_category_label", "Issue Category")}</dt>
                <dd className="font-medium text-[#1F1F1F]">
                  {dispute.category.replaceAll("_", " ")}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_case_reviewer_label", "Case Reviewer")}</dt>
                <dd className="font-medium text-[#1F1F1F]">
                  {dispute.hasAssignedReviewer
                    ? t("host_dispute_reviewer_assigned", "Assigned (Support)")
                    : t("host_dispute_reviewer_triage", "Triage Queue")}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_date_filed_label", "Date Filed")}</dt>
                <dd className="text-[#555]">{formatDate(dispute.createdAt, false, locale)}</dd>
              </div>
              <div className="flex items-center justify-between py-2 sm:py-2.5">
                <dt className="text-[#727272]">{t("host_dispute_last_updated_label", "Last Updated")}</dt>
                <dd className="text-[#555]">
                  {formatDate(dispute.updatedAt, true, locale)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 2: Reservation & Property Details */}
          <section className="rounded-2xl border border-zinc-200 p-5 sm:p-6 bg-white shadow-xs">
            <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F] border-b border-zinc-100 pb-3">
              {t("host_dispute_reservation_details_heading", "Reservation Details")}
            </h3>

            {listing && (
              <div className="mt-4 flex items-start gap-3 sm:gap-3.5">
                {listing.photos?.[0] ? (
                  <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200">
                    <Image
                      src={listing.photos[0]}
                      alt={listing.title}
                      fill
                      className="object-cover"
                    />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm sm:text-base text-[#1F1F1F] leading-snug line-clamp-2">
                    {listing.title}
                  </p>
                  <p className="text-xs sm:text-sm text-[#727272] mt-0.5">
                    {listing.city || t("host_dispute_default_country", "Saudi Arabia")}
                  </p>
                </div>
              </div>
            )}

            {booking && (
              <div className="mt-4 space-y-2.5 text-xs sm:text-sm pt-4 border-t border-zinc-100">
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#727272]">{t("host_dispute_booking_code_label", "Booking Code:")}</span>
                  <span className="font-medium text-[#1F1F1F]">
                    #{booking.id.slice(0, 10).toUpperCase()}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[#727272]">{t("host_dispute_checkin_label", "Check-in:")}</span>
                  <span className="font-medium text-[#1F1F1F]">
                    {formatDate(booking.startDate, false, locale)}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[#727272]">{t("host_dispute_checkout_label", "Check-out:")}</span>
                  <span className="font-medium text-[#1F1F1F]">
                    {formatDate(booking.endDate, false, locale)}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[#727272]">{t("host_dispute_guests_label", "Guests:")}</span>
                  <span className="font-medium text-[#1F1F1F]">
                    {t("host_dispute_guests_count", { count: booking.guests }, "{count} guest(s)")}
                  </span>
                </div>

                {typeof booking.totalPrice === "number" && (
                  <div className="flex items-center justify-between pt-2.5 border-t border-zinc-200">
                    <span className="text-[#727272]">{t("host_dispute_total_booking_label", "Total Booking:")}</span>
                    <span className="font-medium text-base text-[#1F1F1F]">
                      {formatPrice(
                        booking.totalPrice / 100,
                        booking.currency || "SAR",
                      )}
                    </span>
                  </div>
                )}

                <div className="pt-2">
                  <Link
                    href={`/host/bookings/${booking.id}`}
                    className="flex min-h-11 w-full items-center justify-center rounded-full border border-[#1F1F1F] bg-[#1F1F1F] hover:bg-white px-4 py-2.5 font-medium text-sm sm:text-base hover:text-[#1F1F1F] text-white transition-colors duration-300 text-center"
                  >
                    {t("host_dispute_view_booking_details", "View Booking Details")}
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Guest Information */}
          {booking?.user && (
            <section className="rounded-2xl border border-zinc-200 p-5 sm:p-6 bg-white shadow-xs">
              <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F] border-b border-zinc-100 pb-3">
                {t("host_dispute_guest_info_heading", "Guest Information")}
              </h3>
              <div className="mt-4 flex items-center gap-3.5">
                <div className="relative h-11 w-11 sm:h-12 sm:w-12 rounded-full overflow-hidden bg-zinc-100 shrink-0 border border-zinc-200">
                  {booking.user.image ? (
                    <Image
                      src={booking.user.image}
                      alt={booking.user.name || t("common_guest", "Guest")}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm font-medium text-zinc-500">
                      {booking.user.name?.charAt(0) || t("common_guest_initial", "G")}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-medium text-[#1F1F1F] truncate">
                    {booking.user.name || t("common_guest", "Guest")}
                  </p>
                  <p className="text-xs sm:text-sm text-[#727272]">
                    {t("host_dispute_booking_guest_role", "Booking Guest")}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Section 4: Privacy & Security Policy Badge */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/60 p-4 sm:p-5 space-y-1.5 leading-relaxed">
            <p className="font-medium text-[#1F1F1F] flex items-center gap-1.5 text-sm sm:text-base">
              <span className="text-base sm:text-lg">🛡️</span>{" "}
              {t("host_dispute_security_privacy_heading", "Security & Privacy Notice")}
            </p>
            <p className="text-[#727272] text-xs sm:text-sm">
              {t(
                "host_dispute_security_privacy_desc",
                "Your private notes are never shared with Guests or Homyz Support. Official replies and evidence files are reviewed only by authorized resolution administrators.",
              )}
            </p>
          </section>
        </aside>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: ADD / EDIT PRIVATE NOTE                        */}
      {/* ======================================================== */}
      {noteModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl sm:rounded-[20px] bg-white border border-zinc-200 p-5 sm:p-7 shadow-2xl space-y-4 sm:space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3.5">
              <div>
                <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                  {editingNoteId
                    ? t("host_dispute_edit_note_title", "Edit Private Note")
                    : t("host_dispute_add_note_title", "Add Private Note")}
                </h3>
                <span className="text-xs text-emerald-800 font-medium">
                  {t("host_dispute_visible_only_host", "🔒 Visible only to you (Host)")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="font-medium text-zinc-500 hover:text-black p-1 text-base sm:text-lg cursor-pointer"
                aria-label={t("common_close", "Close")}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveNote} className="space-y-4">
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                rows={5}
                maxLength={4000}
                placeholder={t(
                  "host_dispute_note_placeholder",
                  "Write your private note or reminder here...",
                )}
                className="w-full rounded-xl border border-zinc-300 p-3.5 sm:p-4 text-sm sm:text-base outline-none focus:border-[#1F1F1F]"
              />

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-[#1F1F1F] bg-white hover:bg-zinc-100 transition-all cursor-pointer text-center"
                >
                  {t("host_dispute_btn_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSavingNote || !noteContent.trim()}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full border border-[#1f1f1f] px-5 py-2.5 bg-[#1F1F1F] hover:bg-black text-sm font-medium text-white disabled:opacity-50 cursor-pointer text-center"
                >
                  {isSavingNote
                    ? t("host_dispute_btn_submitting", "Saving...")
                    : editingNoteId
                      ? t("host_dispute_add_internal_note", "Update Note")
                      : t("host_dispute_add_internal_note", "Save Note")}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: PROPOSE RESOLUTION OUTCOME                      */}
      {/* ======================================================== */}
      {proposeModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl sm:rounded-[20px] bg-white border border-zinc-200 p-5 sm:p-7 shadow-2xl space-y-4 sm:space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3.5">
              <div>
                <h3 className="text-base sm:text-xl font-medium text-[#1F1F1F]">
                  {t(
                    "host_dispute_propose_title",
                    "Propose Resolution Outcome",
                  )}
                </h3>
                <p className="text-xs sm:text-sm text-[#727272]">
                  {t(
                    "host_dispute_propose_subtitle",
                    "Submit a formal settlement proposal for Support review.",
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProposeModalOpen(false)}
                className="font-medium text-zinc-500 hover:text-black p-1 text-base sm:text-lg cursor-pointer"
                aria-label={t("host_dispute_btn_cancel", "Close")}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleProposeResolution} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#1F1F1F] mb-1.5">
                  {t("host_dispute_proposal_type", "Proposal Type")}
                </label>
                <div className="relative">
                  <select
                    value={proposalType}
                    onChange={(e) => setProposalType(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-zinc-300 bg-white p-3 pr-10 text-xs sm:text-sm text-[#1F1F1F] outline-none transition-colors focus:border-[#1F1F1F] cursor-pointer"
                  >
                    <option value="ISSUE_FIXED">
                      {t(
                        "host_dispute_prop_type_fixed",
                        "Issue Fixed On-Site / Remedied",
                      )}
                    </option>
                    <option value="REPLACEMENT_OFFERED">
                      {t(
                        "host_dispute_prop_type_replacement",
                        "Alternative Accommodation / Item Offered",
                      )}
                    </option>
                    <option value="EXPLANATION_PROVIDED">
                      {t(
                        "host_dispute_prop_type_explanation",
                        "Explanation & Apology Provided",
                      )}
                    </option>
                    <option value="REFUND_REQUESTED">
                      {t(
                        "host_dispute_prop_type_refund",
                        "Refund Requested for Guest Review",
                      )}
                    </option>
                    <option value="MUTUAL_SETTLEMENT">
                      {t(
                        "host_dispute_prop_type_settlement",
                        "Mutual Settlement / Agreement",
                      )}
                    </option>
                    <option value="OTHER">
                      {t("host_dispute_prop_type_other", "Other Resolution")}
                    </option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#1f1f1f]">
                    <svg
                      className="size-4"
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#1F1F1F] mb-1.5">
                  {t("host_dispute_prop_terms", "Explanation & Terms")}
                </label>
                <textarea
                  value={proposalExplanation}
                  onChange={(e) => setProposalExplanation(e.target.value)}
                  rows={4}
                  maxLength={4000}
                  placeholder={t(
                    "host_dispute_prop_placeholder",
                    "Explain what was offered, completed, or agreed upon...",
                  )}
                  className="w-full rounded-xl border border-zinc-300 p-3.5 sm:p-4 text-xs sm:text-sm outline-none focus:border-[#1F1F1F]"
                />
              </div>

              <AttachmentPicker
                files={proposalFiles}
                onChange={setProposalFiles}
                onError={setErrorMessage}
                disabled={isSubmittingProposal}
                label={t(
                  "host_dispute_prop_evidence",
                  "Attach Supporting Evidence (Optional)",
                )}
                description={t(
                  "host_dispute_prop_evidence_hint",
                  "Photos and PDF documents (up to 5 files, 15 MB each)",
                )}
              />

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setProposeModalOpen(false)}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-[#1F1F1F] bg-white hover:bg-zinc-100 transition-all duration-300 cursor-pointer text-center"
                >
                  {t("host_dispute_btn_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProposal || !proposalExplanation.trim()}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full border border-[#1f1f1f] bg-[#1F1F1F] px-5 py-2.5 text-sm font-medium text-white hover:bg-black disabled:opacity-50 cursor-pointer text-center"
                >
                  {isSubmittingProposal
                    ? t("host_dispute_btn_submitting", "Submitting...")
                    : t("host_dispute_btn_submit_proposal", "Submit Proposal")}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: RESOLVE OR WITHDRAW OWN COMPLAINT              */}
      {/* ======================================================== */}
      {resolveOwnModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl sm:rounded-[20px] bg-white border border-zinc-200 p-5 sm:p-7 shadow-2xl space-y-4 sm:space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3.5">
              <div>
                <h3 className="text-base sm:text-lg font-medium text-[#1F1F1F]">
                  {t(
                    "host_dispute_resolve_own_title",
                    "Resolve Your Dispute Complaint",
                  )}
                </h3>
                <p className="text-xs text-[#727272]">
                  {t(
                    "host_dispute_resolve_own_subtitle",
                    "As the reporting host, you can resolve or withdraw your case.",
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolveOwnModalOpen(false)}
                className="font-medium text-zinc-500 hover:text-black p-1 text-base sm:text-lg cursor-pointer"
                aria-label={t("host_dispute_btn_cancel", "Close")}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleResolveOwnComplaint} className="space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#1F1F1F] mb-2">
                  {t("host_dispute_action_label", "Action")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setResolveOwnAction("RESOLVE")}
                    className={`rounded-xl border p-3.5 text-xs sm:text-sm font-medium text-center transition-all cursor-pointer ${
                      resolveOwnAction === "RESOLVE"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 shadow-xs"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {t("host_dispute_btn_mark_resolved", "Mark Resolved")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolveOwnAction("WITHDRAW")}
                    className={`rounded-xl border p-3.5 text-xs sm:text-sm font-medium text-center transition-all cursor-pointer ${
                      resolveOwnAction === "WITHDRAW"
                        ? "border-zinc-800 bg-zinc-100 text-zinc-900 shadow-xs"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {t("host_dispute_btn_withdraw", "Withdraw Case")}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-[#1F1F1F] mb-1.5">
                  {t("host_dispute_notes_label", "Resolution Notes (Optional)")}
                </label>
                <textarea
                  value={resolveOwnNotes}
                  onChange={(e) => setResolveOwnNotes(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder={t(
                    "host_dispute_resolve_placeholder",
                    "Reason for resolving or withdrawing...",
                  )}
                  className="w-full rounded-xl border border-zinc-300 p-3.5 sm:p-4 text-xs sm:text-sm outline-none focus:border-[#1F1F1F]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResolveOwnModalOpen(false)}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full border border-zinc-300 px-5 py-2.5 text-sm font-medium text-[#1F1F1F] hover:bg-zinc-50 cursor-pointer text-center"
                >
                  {t("host_dispute_btn_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingResolveOwn}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 rounded-full bg-emerald-700 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer text-center"
                >
                  {isSubmittingResolveOwn
                    ? t("host_dispute_btn_updating", "Updating...")
                    : t("host_dispute_btn_confirm", "Confirm")}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
