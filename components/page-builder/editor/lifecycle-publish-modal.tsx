"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";

export type LifecycleSummary = {
  documentId: string;
  slug: string;
  kind: string;
  status: string;
  approvalStatus: string;
  effectiveState: "DRAFT" | "IN_REVIEW" | "APPROVED" | "SCHEDULED" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";
  version: number;
  latestRevisionNumber: number;
  revisionCount: number;
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
  lastPublishedAt: string | null;
  unpublishedAt: string | null;
  publishedRevision: { id: string; revisionNumber: number; createdAt: string } | null;
  scheduledPublishAt: string | null;
  scheduledStatus: string | null;
  scheduledError: string | null;
  scheduledRevision: { id: string; revisionNumber: number; title: string | null } | null;
  requiresApproval: boolean;
  sourceProtected: boolean;
};

type ValidationIssue = { code: string; field?: string; componentId?: string; message: string };
type ValidationResult = {
  canPublish: boolean;
  blockingErrors: ValidationIssue[];
  warnings: ValidationIssue[];
  requiresApproval: boolean;
};

interface Props {
  documentId: string;
  version: number;
  onClose: () => void;
  onUpdated: (summary: LifecycleSummary, message: string) => void;
  onEnsureSaved: () => Promise<number>;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function LifecyclePublishModal({ documentId, version, onClose, onUpdated, onEnsureSaved }: Props) {
  const { data: session } = useSession();
  const user = session?.user;
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH);
  const canSchedule = hasPermission(user, PERMISSIONS.CMS_SCHEDULE);
  const canUnpublish = hasPermission(user, PERMISSIONS.CMS_UNPUBLISH);

  const [summary, setSummary] = useState<LifecycleSummary | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summaryNote, setSummaryNote] = useState("");
  const [scheduleInput, setScheduleInput] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [confirmDanger, setConfirmDanger] = useState<"unpublish" | "archive" | "discard" | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, valRes] = await Promise.all([
        fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/lifecycle`, { cache: "no-store" }),
        fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/lifecycle`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "validate" }),
        }),
      ]);
      const sumJson = await sumRes.json().catch(() => null);
      const valJson = await valRes.json().catch(() => null);
      if (!sumRes.ok) throw new Error(sumJson?.error?.message || "Could not load lifecycle status.");
      setSummary(sumJson.data as LifecycleSummary);
      if (valRes.ok) setValidation(valJson.data as ValidationResult);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load lifecycle state.");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const runAction = async (payload: Record<string, unknown>, label: string, ensureSavedFirst = false) => {
    setBusyAction(String(payload.action));
    setError(null);
    try {
      const latestVersion = ensureSavedFirst ? await onEnsureSaved() : version;
      const body = {
        ...payload,
        ...("version" in payload ? { version: latestVersion } : {}),
      };
      const res = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/lifecycle`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || `${label} failed (${res.status})`);
      }
      const nextSumRes = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/lifecycle`,
        { cache: "no-store" },
      );
      const nextSumJson = await nextSumRes.json().catch(() => null);
      if (nextSumRes.ok && nextSumJson?.data) {
        const nextSummary = nextSumJson.data as LifecycleSummary;
        setSummary(nextSummary);
        onUpdated(nextSummary, label);
      }
      setConfirmDanger(null);
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `${label} failed.`);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="hpb-lc-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Page lifecycle and publishing"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hpb-lc-modal">
        <div className="hpb-lc-modal__header">
          <div>
            <h2>Publish &amp; Lifecycle</h2>
            <p>Validate, approve, publish immediately, schedule, or manage this page safely.</p>
          </div>
          <button type="button" className="hpb-lc-close" onClick={onClose} aria-label="Close publish dialog">
            ×
          </button>
        </div>

        <div className="hpb-lc-modal__body">
          {loading ? (
            <p className="hpb-lc-muted">Validating page and loading lifecycle state…</p>
          ) : summary ? (
            <>
              <div className="hpb-lc-status-card">
                <div className="hpb-lc-status-row">
                  <span className={`hpb-lc-badge is-${summary.effectiveState.toLowerCase()}`}>
                    {summary.effectiveState.replace("_", " ")}
                  </span>
                  {summary.hasUnpublishedChanges && (
                    <span className="hpb-lc-chip is-warn">Unpublished draft changes</span>
                  )}
                  {summary.requiresApproval && (
                    <span className="hpb-lc-chip">Mandatory approval ({summary.approvalStatus})</span>
                  )}
                  {summary.sourceProtected && (
                    <span className="hpb-lc-chip">Protected source doc</span>
                  )}
                </div>
                <div className="hpb-lc-meta-grid">
                  <span>Slug: <code>/{summary.slug}</code></span>
                  <span>Revisions: <strong>{summary.revisionCount}</strong></span>
                  <span>
                    Published:{" "}
                    <strong>
                      {summary.lastPublishedAt
                        ? `${new Date(summary.lastPublishedAt).toLocaleString()} (Rev #${summary.publishedRevision?.revisionNumber ?? "—"})`
                        : "Not published yet"}
                    </strong>
                  </span>
                  {summary.scheduledStatus === "PENDING" && summary.scheduledPublishAt && (
                    <span>
                      Scheduled:{" "}
                      <strong>{new Date(summary.scheduledPublishAt).toLocaleString()}</strong>
                      {summary.scheduledRevision ? ` (Rev #${summary.scheduledRevision.revisionNumber})` : ""}
                    </span>
                  )}
                  {summary.scheduledStatus === "FAILED" && summary.scheduledError && (
                    <span className="hpb-lc-err-text">Last schedule failed: {summary.scheduledError}</span>
                  )}
                </div>
              </div>

              {error && (
                <div className="hpb-lc-alert is-error" role="alert">
                  {error}
                </div>
              )}

              {validation && (
                <section className="hpb-lc-section" aria-label="Pre-publish validation">
                  <h3>Pre-publish validation</h3>
                  {validation.blockingErrors.length === 0 && validation.warnings.length === 0 ? (
                    <div className="hpb-lc-alert is-ok">All checks passed. Ready to publish.</div>
                  ) : null}
                  {validation.blockingErrors.length > 0 && (
                    <ul className="hpb-lc-issues is-error">
                      {validation.blockingErrors.map((issue, idx) => (
                        <li key={`${issue.code}-${idx}`}>
                          <strong>Blocking:</strong> {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  {validation.warnings.length > 0 && (
                    <ul className="hpb-lc-issues is-warn">
                      {validation.warnings.map((issue, idx) => (
                        <li key={`${issue.code}-${idx}`}>
                          <strong>Warning:</strong> {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              <label className="hpb-lc-field">
                <span>Change summary (recorded in revision history)</span>
                <input
                  type="text"
                  value={summaryNote}
                  onChange={(e) => setSummaryNote(e.target.value)}
                  placeholder="Describe what changed in this publication…"
                  maxLength={300}
                />
              </label>

              <section className="hpb-lc-section">
                <h3>Approval &amp; Publish</h3>
                <div className="hpb-lc-btn-row">
                  {canEdit && !canPublish && summary.effectiveState === "DRAFT" && (
                    <button
                      type="button"
                      className="hpb-lc-btn"
                      disabled={Boolean(busyAction)}
                      onClick={() => void runAction({ action: "submit_review" }, "Submitted for review")}
                    >
                      {busyAction === "submit_review" ? "Submitting…" : "Submit for review"}
                    </button>
                  )}
                  {canPublish && summary.approvalStatus !== "APPROVED" && summary.effectiveState !== "ARCHIVED" && (
                    <button
                      type="button"
                      className="hpb-lc-btn"
                      disabled={Boolean(busyAction)}
                      onClick={() => void runAction({ action: "approve" }, "Approved for publication")}
                    >
                      {busyAction === "approve" ? "Approving…" : "Approve"}
                    </button>
                  )}
                  {canEdit && summary.effectiveState === "IN_REVIEW" && (
                    <button
                      type="button"
                      className="hpb-lc-btn"
                      disabled={Boolean(busyAction)}
                      onClick={() => void runAction({ action: "request_changes", note: summaryNote || undefined }, "Returned to draft")}
                    >
                      Request changes
                    </button>
                  )}
                  {canPublish && (
                    <button
                      type="button"
                      className="hpb-lc-btn is-primary"
                      disabled={Boolean(busyAction) || validation?.canPublish === false}
                      onClick={() =>
                        void runAction(
                          { action: "publish", version, summary: summaryNote || undefined },
                          "Published live page",
                          true,
                        )
                      }
                    >
                      {busyAction === "publish" ? "Publishing…" : "Publish now"}
                    </button>
                  )}
                </div>
              </section>

              {canSchedule && (
                <section className="hpb-lc-section">
                  <h3>Schedule publication</h3>
                  <div className="hpb-lc-schedule-row">
                    <input
                      type="datetime-local"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(e.target.value)}
                      aria-label="Scheduled publication date and time"
                    />
                    <button
                      type="button"
                      className="hpb-lc-btn"
                      disabled={Boolean(busyAction) || validation?.canPublish === false}
                      onClick={() => {
                        const iso = new Date(scheduleInput).toISOString();
                        void runAction(
                          { action: "schedule", scheduledPublishAt: iso, version, summary: summaryNote || undefined },
                          "Scheduled publication",
                          true,
                        );
                      }}
                    >
                      {busyAction === "schedule" ? "Scheduling…" : "Schedule"}
                    </button>
                    {summary.scheduledStatus === "PENDING" && (
                      <button
                        type="button"
                        className="hpb-lc-btn is-danger-outline"
                        disabled={Boolean(busyAction)}
                        onClick={() => void runAction({ action: "cancel_schedule" }, "Cancelled schedule")}
                      >
                        Cancel schedule
                      </button>
                    )}
                  </div>
                </section>
              )}

              <section className="hpb-lc-section hpb-lc-danger">
                <h3>Other actions</h3>
                <div className="hpb-lc-btn-row">
                  {canEdit && summary.revisionCount > 0 && summary.hasUnpublishedChanges && (
                    <button
                      type="button"
                      className="hpb-lc-btn"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmDanger("discard")}
                    >
                      Discard working draft
                    </button>
                  )}
                  {canUnpublish && summary.status === "PUBLISHED" && (
                    <button
                      type="button"
                      className="hpb-lc-btn is-danger-outline"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmDanger("unpublish")}
                    >
                      Unpublish
                    </button>
                  )}
                  {canUnpublish && summary.status !== "ARCHIVED" && (
                    <button
                      type="button"
                      className="hpb-lc-btn is-danger-outline"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmDanger("archive")}
                    >
                      Archive
                    </button>
                  )}
                </div>

                {confirmDanger && (
                  <div className="hpb-lc-confirm">
                    <span>
                      Confirm{" "}
                      <strong>
                        {confirmDanger === "discard"
                          ? "discarding all working draft edits"
                          : confirmDanger === "unpublish"
                            ? "removing this page from public availability"
                            : "archiving this page"}
                      </strong>
                      ?
                    </span>
                    <div className="hpb-lc-btn-row">
                      <button type="button" className="hpb-lc-btn" onClick={() => setConfirmDanger(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="hpb-lc-btn is-danger"
                        disabled={Boolean(busyAction)}
                        onClick={() => {
                          if (confirmDanger === "discard") {
                            void runAction({ action: "discard_draft", version }, "Discarded working draft");
                          } else {
                            void runAction({ action: confirmDanger }, confirmDanger === "unpublish" ? "Unpublished page" : "Archived page");
                          }
                        }}
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

