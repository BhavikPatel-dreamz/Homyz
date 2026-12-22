"use client";

import { Render } from "@puckeditor/core";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { readLocalDraft, isValidPageBuilderData } from "../adapters/local-draft-adapter";
import { pageBuilderConfig } from "../config/page-builder-config";
import type { PageBuilderData } from "../types/data";
import { PuckEditorBoundary } from "../editor/puck-editor-boundary";

type PreviewState =
  | { status: "loading" }
  | { status: "ready"; data: PageBuilderData; title: string; statusLabel: string; updatedAt: string | null }
  | { status: "missing" }
  | { status: "error"; message: string };

export function PuckPreviewClient({ draftId }: { draftId: string }) {
  const router = useRouter();
  const [state, setState] = useState<PreviewState>({ status: "loading" });
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    Promise.resolve().then(async () => {
      if (cancelled) return;
      setState({ status: "loading" });
      try {
        const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(draftId)}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error?.message || `Database preview unavailable (${response.status})`);
        }
        const body = await response.json();
        if (!isValidPageBuilderData(body.data?.data)) throw new Error("Invalid saved draft");
        if (!cancelled) {
          const payload = body.data as {
            data: PageBuilderData;
            title?: string;
            status?: string;
            updatedAt?: string;
          };
          setState({
            status: "ready",
            data: payload.data,
            title: payload.title || payload.data.root.props?.title || "Untitled draft",
            statusLabel: payload.status === "DRAFT" || !payload.status ? "Draft preview · Not published" : `${payload.status} preview`,
            updatedAt: payload.updatedAt ?? null,
          });
        }
      } catch (error) {
        const isLegacyLocal = /^[a-f0-9]{16}$/i.test(draftId);
        const result = isLegacyLocal ? readLocalDraft(draftId) : { status: "missing" as const };
        if (!cancelled) {
          if (result.status === "found") {
            setState({
              status: "ready",
              data: result.draft.data,
              title: result.draft.data.root.props?.title || "Local test draft",
              statusLabel: "Local test preview · Not published",
              updatedAt: result.draft.savedAt,
            });
          } else if (isLegacyLocal) {
            setState({ status: "missing" });
          } else {
            setState({
              status: "error",
              message: error instanceof Error ? error.message : "Preview unavailable",
            });
          }
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [draftId, reloadNonce]);

  if (state.status === "loading") {
    return (
      <main className="homyz-puck-message">
        <div>
          <p className="homyz-puck-eyebrow">Draft preview</p>
          <h1>Loading preview…</h1>
        </div>
      </main>
    );
  }

  if (state.status === "missing" || state.status === "error") {
    return (
      <main className="homyz-puck-message" role="status">
        <div>
          <p className="homyz-puck-eyebrow">Draft preview</p>
          <h1>{state.status === "error" ? "Preview unavailable" : "Test draft not found"}</h1>
          <p>{state.status === "error" ? state.message : "The requested draft is unavailable or invalid."}</p>
          <div className="homyz-puck-message__actions">
            {state.status === "error" ? (
              <button type="button" onClick={() => setReloadNonce((n) => n + 1)}>
                Retry
              </button>
            ) : (
              <button type="button" onClick={() => router.push("/admin/information/editor/new")}>
                Open a new page draft
              </button>
            )}
            <button
              type="button"
              className="homyz-puck-button--quiet"
              onClick={() => router.push("/admin/information/editor")}
            >
              All visual drafts
            </button>
            <button
              type="button"
              className="homyz-puck-button--quiet"
              onClick={() => router.push("/admin/information")}
            >
              Back to Information Management
            </button>
          </div>
        </div>
      </main>
    );
  }

  const formattedUpdated = state.updatedAt
    ? new Date(state.updatedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <PuckEditorBoundary>
      <main className="homyz-puck-preview">
        <div className="homyz-puck-preview__bar">
          <div className="homyz-puck-workspace__nav">
            <button type="button" onClick={() => router.push(`/admin/information/editor/${draftId}`)}>
              ← Back to editor
            </button>
            <button type="button" onClick={() => router.push("/admin/information/editor")}>
              All drafts
            </button>
            <button type="button" onClick={() => router.push("/admin/information")}>
              Information
            </button>
          </div>
          <span>
            {state.title} · {state.statusLabel}
            {formattedUpdated ? ` · Updated ${formattedUpdated}` : ""}
          </span>
        </div>
        <div className="homyz-puck-preview__canvas">
          <Render config={pageBuilderConfig} data={state.data} />
        </div>
      </main>
    </PuckEditorBoundary>
  );
}
