"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import type { RevisionComparison } from "@/lib/page-builder/revision-diff";

type RevisionRow = {
  id: string;
  revisionNumber: number;
  action: string;
  title: string | null;
  summary: string | null;
  statusSnapshot: string | null;
  isCurrentPublished: boolean;
  isScheduled: boolean;
  createdAt: string;
  createdBy?: { id: string; name: string | null; email: string | null } | null;
};

interface Props {
  documentId: string;
  version: number;
  isRestoring: boolean;
  onRestoreToDraft: (revisionId: string) => void;
  onRollbackPublish: (revisionId: string) => Promise<void>;
  onClose: () => void;
}

export function RevisionHistoryDrawer({
  documentId,
  isRestoring,
  onRestoreToDraft,
  onRollbackPublish,
  onClose,
}: Props) {
  const { data: session } = useSession();
  const canPublish = hasPermission(session?.user, PERMISSIONS.CMS_PUBLISH);

  const [items, setItems] = useState<RevisionRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [compareFrom, setCompareFrom] = useState<string>("");
  const [compareTo, setCompareTo] = useState<string>("");
  const [comparison, setComparison] = useState<{
    from: { revisionNumber: number; action: string };
    to: { revisionNumber: number; action: string };
    diff: RevisionComparison;
  } | null>(null);
  const [comparing, setComparing] = useState(false);

  const fetchRevisions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/revisions?page=${page}&limit=15`,
        { cache: "no-store" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message || "Could not load revision history.");
      const data = json.data;
      const rows = (data?.items ?? []) as RevisionRow[];
      setItems(rows);
      setTotal(Number(data?.total ?? rows.length));
      setTotalPages(Math.max(1, Number(data?.totalPages ?? 1)));
      if (rows.length >= 2) {
        setCompareTo((prev) => prev || rows[0].id);
        setCompareFrom((prev) => prev || rows[1].id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load revisions.");
    } finally {
      setLoading(false);
    }
  }, [documentId, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchRevisions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRevisions]);

  const handleCompare = async () => {
    if (!compareFrom || !compareTo || compareFrom === compareTo) return;
    setComparing(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(documentId)}/revisions/compare?from=${encodeURIComponent(compareFrom)}&to=${encodeURIComponent(compareTo)}`,
        { cache: "no-store" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message || "Comparison failed.");
      setComparison(json.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Comparison failed.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <aside className="hpb-rev-drawer" role="dialog" aria-label="Revision history">
      <div className="hpb-rev-drawer__header">
        <div>
          <h2>Revision history</h2>
          <p>{total} immutable {total === 1 ? "snapshot" : "snapshots"}</p>
        </div>
        <button type="button" className="hpb-lc-close" onClick={onClose} aria-label="Close revision history">
          ×
        </button>
      </div>

      {error && <div className="hpb-lc-alert is-error">{error}</div>}

      {items.length >= 2 && (
        <div className="hpb-rev-compare-bar">
          <select value={compareFrom} onChange={(e) => setCompareFrom(e.target.value)} aria-label="Base revision">
            {items.map((r) => (
              <option key={r.id} value={r.id}>Rev #{r.revisionNumber}</option>
            ))}
          </select>
          <span>→</span>
          <select value={compareTo} onChange={(e) => setCompareTo(e.target.value)} aria-label="Target revision">
            {items.map((r) => (
              <option key={r.id} value={r.id}>Rev #{r.revisionNumber}</option>
            ))}
          </select>
          <button
            type="button"
            className="hpb-lc-btn"
            disabled={comparing || compareFrom === compareTo}
            onClick={() => void handleCompare()}
          >
            {comparing ? "Comparing…" : "Compare"}
          </button>
        </div>
      )}

      {comparison && (
        <div className="hpb-rev-diff">
          <div className="hpb-rev-diff__head">
            <strong>Rev #{comparison.from.revisionNumber} → Rev #{comparison.to.revisionNumber}</strong>
            <button type="button" onClick={() => setComparison(null)}>Hide</button>
          </div>
          <div className="hpb-rev-diff__pills">
            <span>+{comparison.diff.summary.addedCount} added</span>
            <span>-{comparison.diff.summary.removedCount} removed</span>
            <span>~{comparison.diff.summary.modifiedCount} modified</span>
            <span>{comparison.diff.summary.reorderedCount} reordered</span>
            <span>{comparison.diff.summary.settingsChangedCount} settings/SEO</span>
          </div>
          {comparison.diff.titleChange && (
            <p className="hpb-rev-diff__line">
              <strong>Title:</strong> {String(comparison.diff.titleChange.before ?? "—")} → {String(comparison.diff.titleChange.after ?? "—")}
            </p>
          )}
          {comparison.diff.slugChange && (
            <p className="hpb-rev-diff__line">
              <strong>Slug:</strong> {String(comparison.diff.slugChange.before ?? "—")} → {String(comparison.diff.slugChange.after ?? "—")}
            </p>
          )}
          {comparison.diff.addedComponents.map((c) => (
            <p key={`add-${c.id}`} className="hpb-rev-diff__line is-add">+ Added {c.label}</p>
          ))}
          {comparison.diff.removedComponents.map((c) => (
            <p key={`rem-${c.id}`} className="hpb-rev-diff__line is-rem">- Removed {c.label}</p>
          ))}
          {comparison.diff.modifiedComponents.map((c) => (
            <p key={`mod-${c.id}`} className="hpb-rev-diff__line is-mod">
              ~ Modified {c.label} ({c.changedFields?.join(", ")})
            </p>
          ))}
          {comparison.diff.seoChanges.map((c) => (
            <p key={`seo-${c.field}`} className="hpb-rev-diff__line">
              <strong>SEO {c.label}:</strong> changed
            </p>
          ))}
        </div>
      )}

      <div className="hpb-rev-list">
        {loading ? (
          <p className="hpb-lc-muted">Loading revisions…</p>
        ) : items.length === 0 ? (
          <p className="hpb-lc-muted">No checkpoints yet. Save or publish to create Revision 1.</p>
        ) : (
          items.map((rev) => (
            <article key={rev.id} className="hpb-rev-item">
              <div className="hpb-rev-item__top">
                <strong>Rev #{rev.revisionNumber}</strong>
                <span className="hpb-lc-chip">{rev.action}</span>
                {rev.isCurrentPublished && <span className="hpb-lc-badge is-published">Live</span>}
                {rev.isScheduled && <span className="hpb-lc-badge is-scheduled">Scheduled</span>}
              </div>
              {rev.title && <p className="hpb-rev-item__title">{rev.title}</p>}
              {rev.summary && <p className="hpb-rev-item__summary">{rev.summary}</p>}
              <p className="hpb-rev-item__meta">
                {new Date(rev.createdAt).toLocaleString()} · {rev.createdBy?.name || rev.createdBy?.email || "Admin"}
              </p>
              <div className="hpb-rev-item__actions">
                <a
                  href={`/admin/information/editor/${encodeURIComponent(documentId)}/preview?revision=${encodeURIComponent(rev.id)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hpb-lc-btn"
                >
                  Preview
                </a>
                <button
                  type="button"
                  className="hpb-lc-btn"
                  disabled={isRestoring}
                  onClick={() => onRestoreToDraft(rev.id)}
                >
                  {isRestoring ? "Restoring…" : "Restore to draft"}
                </button>
                {canPublish && !rev.isCurrentPublished && (
                  <button
                    type="button"
                    className="hpb-lc-btn is-danger-outline"
                    disabled={isRestoring}
                    onClick={() => {
                      if (window.confirm(`Rollback live page immediately to Revision #${rev.revisionNumber}?`)) {
                        void onRollbackPublish(rev.id);
                      }
                    }}
                  >
                    Rollback live
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="hpb-rev-pagination">
          <button type="button" className="hpb-lc-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </button>
          <span>Page {page} / {totalPages}</span>
          <button type="button" className="hpb-lc-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </aside>
  );
}

