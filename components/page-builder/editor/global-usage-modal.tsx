"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type UsagePayload = {
  item: { id: string; title: string; kind: string; status: string; usageCount: number };
  summary: { totalRecords: number; uniquePages: number; draftCount: number; publishedCount: number };
  usages: Array<{
    id: string;
    refType: string;
    usageScope: string;
    documentId: string | null;
    pageTitle: string | null;
    pageStatus: string | null;
    editorHref: string | null;
    updatedAt: string;
  }>;
};

export function GlobalUsageModal({
  reusableId,
  onClose,
}: {
  reusableId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<UsagePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(reusableId)}/usage`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error?.message || "Could not load usage");
        if (active) setData(body.data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load usage");
      });
    return () => {
      active = false;
    };
  }, [reusableId]);

  const modal = (
    <div className="hpb-lc-backdrop" role="dialog" aria-modal="true" aria-label="Reusable asset usage">
      <div className="hpb-lc-modal" style={{ maxWidth: 620 }}>
        <div className="hpb-lc-modal__header">
          <div>
            <h2>{data?.item.title || "Usage details"}</h2>
            <p className="hpb-lc-muted">Pages and templates referencing this reusable asset.</p>
          </div>
          <button type="button" className="hpb-lc-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="hpb-lc-modal__body">

        {error && <div className="hpb-lc-alert is-error">{error}</div>}
        {!data && !error && <p className="hpb-lc-muted">Loading usage records…</p>}

        {data && (
          <>
            <div className="hpb-usage-stats">
              <div><strong>{data.summary.uniquePages}</strong><span>Unique pages</span></div>
              <div><strong>{data.summary.publishedCount}</strong><span>Published refs</span></div>
              <div><strong>{data.summary.draftCount}</strong><span>Draft refs</span></div>
            </div>

            {data.usages.length === 0 ? (
              <p className="hpb-lc-muted">No pages currently reference this item.</p>
            ) : (
              <ul className="hpb-usage-list">
                {data.usages.map((u) => (
                  <li key={u.id}>
                    <div>
                      <strong>{u.pageTitle || u.documentId || "Template"}</strong>
                      <span className="hpb-usage-badges">
                        <span className={`hpb-reusable-badge is-${u.usageScope.toLowerCase()}`}>{u.usageScope}</span>
                        {u.pageStatus && <span className="hpb-reusable-badge">{u.pageStatus}</span>}
                        <span className="hpb-lc-muted">{u.refType}</span>
                      </span>
                    </div>
                    {u.editorHref && (
                      <a href={u.editorHref} className="hpb-lc-btn">Open page</a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(modal, document.body);
}

