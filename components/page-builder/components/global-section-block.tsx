"use client";

import { Render } from "@puckeditor/core";
import { useEffect, useState } from "react";
import { useGlobalSectionContext, type ResolvedGlobalSectionClient } from "./global-section-context";
import type { PageBuilderData } from "../types/data";
import { BlockShell } from "./block-helpers";
import type { ResponsiveVisibility } from "../types/style-tokens";

export function GlobalSectionBlock({
  id,
  globalSectionId,
  label,
  showSyncBadge = true,
  visibility,
}: {
  id?: string;
  globalSectionId: string;
  label?: string;
  showSyncBadge?: boolean;
  visibility?: ResponsiveVisibility;
}) {
  const ctx = useGlobalSectionContext();
  const [fetched, setFetched] = useState<ResolvedGlobalSectionClient | null>(null);
  const [loading, setLoading] = useState(false);

  const fromCtx = globalSectionId ? ctx?.sections?.[globalSectionId] : undefined;
  const resolved = fromCtx ?? fetched;
  const isPublic = ctx?.mode === "public";

  // In editor / admin preview when not already pre-fetched in batch context, fetch once safely.
  useEffect(() => {
    if (isPublic || !globalSectionId || fromCtx) return;
    const ctrl = new AbortController();
    Promise.resolve().then(() => setLoading(true));
    fetch("/api/v1/admin/information/reusable/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [globalSectionId], locale: "en" }),
      signal: ctrl.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const hit = body?.data?.[globalSectionId] ?? null;
        if (!ctrl.signal.aborted) setFetched(hit);
      })
      .catch(() => {
        // Silent cancel or offline state
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [isPublic, globalSectionId, fromCtx]);

  // Public rendering: clean synchronized output only, never leaks unpublished drafts or admin UI.
  if (isPublic) {
    if (!resolved || !resolved.nodes.length) return null;
    if (!ctx?.config) return null;
    const data: PageBuilderData = {
      root: { props: { title: resolved.title, description: "", background: "white" } },
      content: resolved.nodes,
    };
    return (
      <BlockShell visibility={visibility} className="hpb-global-section--public">
        <Render config={ctx.config} data={data} />
      </BlockShell>
    );
  }

  // Empty placeholder when newly dropped without a chosen global section.
  if (!globalSectionId) {
    return (
      <BlockShell visibility={visibility} className="hpb-global-section hpb-global-section--empty">
        <div className="hpb-global-section__bar">
          <span className="hpb-global-section__pill">Global Section</span>
          <span className="hpb-global-section__meta">Select or insert a synchronized global section from the Global tab</span>
        </div>
      </BlockShell>
    );
  }

  const innerData: PageBuilderData = {
    root: { props: { title: resolved?.title || label || "Global Section", description: "", background: "white" } },
    content: resolved?.nodes ?? [],
  };

  return (
    <BlockShell visibility={visibility} className="hpb-global-section">
      {showSyncBadge !== false && (
        <div className="hpb-global-section__bar" contentEditable={false}>
          <div className="hpb-global-section__left">
            <span className="hpb-global-section__pill">Global · Synchronized</span>
            <strong className="hpb-global-section__title">{resolved?.title || label || globalSectionId}</strong>
            {resolved?.isDraftPreview && (
              <span className="hpb-global-section__draft">Draft changes pending publish</span>
            )}
            {resolved && !resolved.isDraftPreview && (
              <span className="hpb-global-section__live">Live · v{resolved.version}</span>
            )}
          </div>
          <div className="hpb-global-section__actions">
            <a
              href={`/admin/information/reusable/${encodeURIComponent(globalSectionId)}`}
              className="hpb-global-section__btn"
            >
              Edit Global
            </a>
            {ctx?.onViewUsage && (
              <button
                type="button"
                className="hpb-global-section__btn"
                onClick={() => ctx.onViewUsage?.(globalSectionId)}
              >
                Usage
              </button>
            )}
            {ctx?.onDetach && id && (
              <button
                type="button"
                className="hpb-global-section__btn is-warn"
                onClick={() => ctx.onDetach?.(id, globalSectionId)}
              >
                Detach
              </button>
            )}
          </div>
        </div>
      )}
      <div className="hpb-global-section__body">
        {loading && !resolved ? (
          <p className="hpb-global-section__loading">Loading synchronized global section…</p>
        ) : resolved && resolved.nodes.length > 0 && ctx?.config ? (
          <Render config={ctx.config} data={innerData} />
        ) : (
          <p className="hpb-global-section__loading">
            {resolved ? "This global section has no blocks yet." : "Global section unavailable or archived."}
          </p>
        )}
      </div>
    </BlockShell>
  );
}

