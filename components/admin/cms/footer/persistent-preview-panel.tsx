"use client";

import React, { useState } from "react";
import { Footer } from "@/components/dashboard/footer";
import {
  shouldRenderFooterForContext,
  type FooterConfigPayload,
} from "@/lib/cms/footer-config";
import type { FooterVersionItem } from "./types";
import { useInformationNavigation } from "@/components/information/information-navigation";

export function PersistentFooterPreviewPanel({
  draftPayload,
  publishedPayload,
  hasLocalUnsavedEdits,
  hasUnpublishedChanges,
  sourceMode,
  onSourceModeChange,
  viewport,
  onViewportChange,
  surface,
  onSurfaceChange,
  authState,
  onAuthStateChange,
  previewRevision,
  onClearPreviewRevision,
}: {
  draftPayload: FooterConfigPayload;
  publishedPayload: FooterConfigPayload;
  hasLocalUnsavedEdits: boolean;
  hasUnpublishedChanges: boolean;
  sourceMode: "draft" | "published";
  onSourceModeChange: (mode: "draft" | "published") => void;
  viewport: "desktop" | "tablet" | "mobile";
  onViewportChange: (vp: "desktop" | "tablet" | "mobile") => void;
  surface: "CLIENT" | "HOST";
  onSurfaceChange: (s: "CLIENT" | "HOST") => void;
  authState: "GUEST" | "AUTHENTICATED";
  onAuthStateChange: (a: "GUEST" | "AUTHENTICATED") => void;
  previewRevision: FooterVersionItem | null;
  onClearPreviewRevision: () => void;
}) {
  const [minimized, setMinimized] = useState(false);
  const draftInformationLinks = useInformationNavigation("FOOTER", undefined, undefined, true);

  const activeConfig = previewRevision
    ? previewRevision.payload
    : sourceMode === "draft"
      ? draftPayload
      : publishedPayload;

  const isVisibleForContext = shouldRenderFooterForContext(activeConfig, {
    surface,
    isAuthenticated: authState === "AUTHENTICATED",
    pathname: surface === "HOST" ? "/host/today" : "/",
  });

  const widthClass =
    viewport === "mobile"
      ? "max-w-[390px]"
      : viewport === "tablet"
        ? "max-w-[768px]"
        : "w-full";

  const statusBadge = previewRevision
    ? {
        label: `Previewing Revision #${previewRevision.versionNumber}`,
        cls: "bg-sky-50 border-sky-200 text-sky-800",
      }
    : sourceMode === "published"
      ? {
          label: "Live Published Website Preview",
          cls: "bg-emerald-50 border-emerald-200 text-emerald-700",
        }
      : hasLocalUnsavedEdits || hasUnpublishedChanges
        ? {
            label: "Live Draft Preview (Unpublished)",
            cls: "bg-amber-50 border-amber-200 text-amber-800",
          }
        : {
            label: "Live Draft Preview (Matches Published)",
            cls: "bg-zinc-100 border-zinc-200 text-zinc-700",
          };

  return (
    <section
      aria-label="Persistent Live Footer Preview"
      className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden"
    >
      {/* Preview Toolbar */}
      <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50/90 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-xs font-medium text-zinc-900 uppercase tracking-wider">
            Live Footer Preview
          </div>
          <span
            className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full border ${statusBadge.cls}`}
          >
            {statusBadge.label}
          </span>
          {previewRevision && (
            <button
              type="button"
              onClick={onClearPreviewRevision}
              className="px-2.5 py-1 text-[11px] font-medium border border-sky-200 bg-white text-sky-700 rounded-lg hover:bg-sky-50"
            >
              Return to Active Draft
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!previewRevision && (
            <div className="inline-flex p-0.5 rounded-xl bg-zinc-200/70">
              <button
                type="button"
                onClick={() => onSourceModeChange("draft")}
                className={`px-2.5 py-1 rounded-lg font-medium transition ${
                  sourceMode === "draft"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Draft
              </button>
              <button
                type="button"
                onClick={() => onSourceModeChange("published")}
                className={`px-2.5 py-1 rounded-lg font-medium transition ${
                  sourceMode === "published"
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Live Published
              </button>
            </div>
          )}

          <div className="inline-flex p-0.5 rounded-xl bg-zinc-200/70" role="group" aria-label="Preview viewport">
            {(["desktop", "tablet", "mobile"] as const).map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => onViewportChange(vp)}
                className={`px-2.5 py-1 rounded-lg font-medium capitalize transition ${
                  viewport === vp
                    ? "bg-white text-zinc-900 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                {vp}
              </button>
            ))}
          </div>

          <select
            aria-label="Preview surface"
            value={surface}
            onChange={(e) => onSurfaceChange(e.target.value as "CLIENT" | "HOST")}
            className="px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-white text-zinc-700"
          >
            <option value="CLIENT">Surface: Client</option>
            <option value="HOST">Surface: Host</option>
          </select>

          <select
            aria-label="Preview visitor state"
            value={authState}
            onChange={(e) => onAuthStateChange(e.target.value as "GUEST" | "AUTHENTICATED")}
            className="px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-white text-zinc-700"
          >
            <option value="GUEST">Visitor: Guest</option>
            <option value="AUTHENTICATED">Visitor: Signed-in</option>
          </select>

          <button
            type="button"
            onClick={() => setMinimized((prev) => !prev)}
            className="px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-white text-zinc-700 hover:bg-zinc-100"
          >
            {minimized ? "Show Preview" : "Minimize"}
          </button>
        </div>
      </div>

      {/* Rendered Real Footer Component */}
      {!minimized && (
        <div className="p-4 bg-zinc-100/90 space-y-3">
          {!isVisibleForContext && (
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
              <span>
                The footer is currently hidden for{" "}
                <span className="font-medium">
                  {surface === "CLIENT" ? "Client" : "Host"} /{" "}
                  {authState === "GUEST" ? "Guest" : "Signed-in"}
                </span>{" "}
                visitors by your Display Settings. Showing raw layout preview below for editing
                convenience.
              </span>
            </div>
          )}

          <div
            className={`mx-auto transition-all duration-300 border border-zinc-300 rounded-xl overflow-hidden bg-white shadow-xs ${widthClass}`}
          >
            <Footer
              configOverride={activeConfig}
              surface={surface}
              previewDevice={viewport}
              previewAuthState={authState}
              disableVisibilityFilter={!isVisibleForContext}
              informationLinksOverride={draftInformationLinks}
            />
          </div>
        </div>
      )}
    </section>
  );
}

