"use client";

import { Puck } from "@puckeditor/core";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { pageBuilderConfig } from "../config/page-builder-config";
import type { PageBuilderData } from "../types/data";
import { PuckEditorBoundary } from "./puck-editor-boundary";
import { SearchableComponentDrawer } from "./searchable-drawer";
import { GlobalUsageModal } from "./global-usage-modal";

type LoadedItem = {
  id: string;
  kind: "PAGE_TEMPLATE" | "SAVED_SECTION" | "GLOBAL_SECTION";
  slug: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
  version: number;
  usageCount: number;
  hasUnpublishedChanges: boolean;
  publishedRevisionId: string | null;
  scheduledPublishAt: string | null;
  scheduledStatus: string | null;
  workingData: PageBuilderData;
};

type RevRow = {
  id: string;
  revisionNumber: number;
  action: string;
  title: string | null;
  summary: string | null;
  createdAt: string;
  isPublished: boolean;
  isScheduled: boolean;
  createdBy: { name: string | null; email: string | null } | null;
};

export function ReusableEditorClient({ id }: { id: string }) {
  const [item, setItem] = useState<LoadedItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showUsage, setShowUsage] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [publishSummary, setPublishSummary] = useState("");
  const [revisions, setRevisions] = useState<RevRow[]>([]);
  const [editorKey, setEditorKey] = useState(0);
  const latestData = useRef<PageBuilderData | null>(null);

  const fetchItem = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Failed to load reusable item");
      const loaded = body.data as LoadedItem;
      setItem(loaded);
      latestData.current = loaded.workingData;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void fetchItem();
    }, 0);
    return () => window.clearTimeout(t);
  }, [fetchItem]);

  const loadRevisions = async () => {
    setShowHistory(true);
    const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}/revisions?limit=30`, { cache: "no-store" });
    const body = await res.json().catch(() => null);
    if (res.ok) setRevisions(body.data.revisions ?? []);
  };

  const handleSave = async (data: PageBuilderData, createRevision = true) => {
    if (!item) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: item.version,
          title: data.root.props?.title || item.title,
          data,
          createRevision,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Save failed");
      setItem((prev) => prev ? { ...prev, ...body.data, workingData: body.data.workingData } : prev);
      latestData.current = body.data.workingData;
      setMessage(createRevision ? "Saved draft checkpoint." : "Draft saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handlePublishConfirmed = async () => {
    if (!item) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      // Save latest unsaved edits first so publish captures current canvas.
      let versionToPublish = item.version;
      if (latestData.current) {
        const saveRes = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedVersion: item.version, data: latestData.current, createRevision: false }),
        });
        const saveBody = await saveRes.json().catch(() => null);
        if (!saveRes.ok) throw new Error(saveBody?.error?.message || "Failed to save before publishing");
        versionToPublish = saveBody.data.version as number;
      }

      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          expectedVersion: versionToPublish,
          summary: publishSummary.trim() || "Published update",
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Publish failed");
      setShowPublishConfirm(false);
      setPublishSummary("");
      setMessage(`Published live! Synchronized across ${body.data.affectedPagesCount ?? 0} page(s).`);
      await fetchItem();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish failed");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (revisionId: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_revision", revisionId }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Restore failed");
      setShowHistory(false);
      setMessage("Restored revision to working draft (live version unchanged).");
      await fetchItem();
      setEditorKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-10 text-sm text-zinc-600">Loading reusable editor…</div>;
  if (!item) return <div className="p-10 text-sm text-rose-700">{error || "Reusable item not found."}</div>;

  return (
    <main className="homyz-puck-workspace">
      <div className="homyz-puck-workspace__bar">
        <div className="homyz-puck-workspace__nav">
          <Link href={`/admin/information/reusable?kind=${item.kind}`} className="homyz-puck-back">
            ← Library
          </Link>
        </div>

        <div className="homyz-puck-workspace__status">
          <span className={`hpb-reusable-badge is-${item.status.toLowerCase()}`}>
            {item.kind === "GLOBAL_SECTION" ? "Global" : item.kind === "SAVED_SECTION" ? "Saved" : "Template"} · {item.status}
          </span>
          <strong style={{ fontSize: 13 }}>{item.title}</strong>
          <span className="homyz-puck-status-text">
            {message || `v${item.version} · ${item.usageCount} ref(s)`}
            {item.hasUnpublishedChanges && item.status === "PUBLISHED" ? " · Unpublished draft edits" : ""}
          </span>
        </div>

        <div className="homyz-puck-workspace__actions">
          <button type="button" onClick={() => setShowUsage(true)}>Usage ({item.usageCount})</button>
          <button type="button" onClick={() => void loadRevisions()}>History</button>
          <button
            type="button"
            disabled={saving}
            onClick={() => latestData.current && void handleSave(latestData.current, true)}
          >
            {saving ? "Saving…" : "Save draft"}
          </button>
          <button
            type="button"
            className="homyz-puck-publish-btn"
            disabled={saving}
            onClick={() => setShowPublishConfirm(true)}
          >
            Publish
          </button>
        </div>
      </div>

      {error && <div className="homyz-puck-alert is-error"><span>{error}</span><button type="button" onClick={() => setError(null)}>Dismiss</button></div>}

      {showPublishConfirm && (
        <div className="hpb-lc-backdrop" role="dialog" aria-modal="true" aria-label="Publish impact confirmation">
          <div className="hpb-lc-modal" style={{ maxWidth: 480 }}>
            <div className="hpb-lc-modal__header">
              <div>
                <h2>Publish {item.kind === "GLOBAL_SECTION" ? "Global Section" : "Reusable Asset"}</h2>
                <p className="hpb-lc-muted">
                  {item.kind === "GLOBAL_SECTION"
                    ? `This update will immediately synchronize across ${item.usageCount} reference(s) and invalidate cached public pages.`
                    : "Publishing updates the live starter version without overwriting already-created pages."}
                </p>
              </div>
              <button type="button" className="hpb-lc-close" onClick={() => setShowPublishConfirm(false)}>×</button>
            </div>
            <div className="hpb-lc-modal__body">
              <label className="hpb-lc-field">
                <span>Change summary</span>
                <input value={publishSummary} onChange={(e) => setPublishSummary(e.target.value)} placeholder="Describe what changed…" />
              </label>
              <div className="hpb-lc-btn-row">
                <button type="button" className="hpb-lc-btn is-primary" disabled={saving} onClick={() => void handlePublishConfirmed()}>
                  {saving ? "Publishing…" : "Confirm & publish live"}
                </button>
                <button type="button" className="hpb-lc-btn" onClick={() => setShowPublishConfirm(false)}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showHistory && (
        <aside className="hpb-rev-drawer" aria-label="Reusable revision history">
          <div className="hpb-rev-drawer__header">
            <div>
              <h2>Revision history</h2>
              <p>{revisions.length} snapshot(s)</p>
            </div>
            <button type="button" className="hpb-lc-close" onClick={() => setShowHistory(false)}>×</button>
          </div>
          <div className="hpb-rev-list">
            {revisions.map((r) => (
              <div key={r.id} className="hpb-rev-item">
                <div className="hpb-rev-item__top">
                  <strong>Rev #{r.revisionNumber}</strong>
                  <span className="hpb-reusable-badge">{r.action}</span>
                  {r.isPublished && <span className="hpb-reusable-badge is-published">Live</span>}
                </div>
                {r.summary && <p className="hpb-rev-item__summary">{r.summary}</p>}
                <p className="hpb-rev-item__meta">{new Date(r.createdAt).toLocaleString()} · {r.createdBy?.email || "Admin"}</p>
                <div className="hpb-rev-item__actions">
                  <button type="button" className="hpb-lc-btn" onClick={() => void handleRestore(r.id)}>Restore to draft</button>
                </div>
              </div>
            ))}
          </div>
        </aside>
      )}

      {showUsage && <GlobalUsageModal reusableId={id} onClose={() => setShowUsage(false)} />}

      <PuckEditorBoundary key={`${id}-${editorKey}`}>
        <div className="homyz-puck-editor">
          <Puck
            config={pageBuilderConfig}
            data={item.workingData}
            onChange={(next) => { latestData.current = next; }}
            onPublish={(next) => void handleSave(next, true)}
            headerTitle={item.title}
            headerPath={`${item.kind}/${item.slug}`}
            dictionary={{ "header-publish": "Save draft" }}
            overrides={{
              drawer: ({ children }) => <SearchableComponentDrawer>{children}</SearchableComponentDrawer>,
            }}
            viewports={[
              { width: "100%", label: "Desktop", icon: "Monitor" },
              { width: 768, label: "Tablet", icon: "Tablet" },
              { width: 390, label: "Mobile", icon: "Smartphone" },
            ]}
            iframe={{ enabled: true, waitForStyles: true, syncHostStyles: true }}
            height="100%"
          />
        </div>
      </PuckEditorBoundary>
    </main>
  );
}
