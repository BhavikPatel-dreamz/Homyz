"use client";

import { Render } from "@puckeditor/core";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { readLocalDraft, isValidPageBuilderData } from "../adapters/local-draft-adapter";
import { pageBuilderConfig } from "../config/page-builder-config";
import type { PageBuilderData } from "../types/data";
import { PuckEditorBoundary } from "../editor/puck-editor-boundary";
import { GlobalSectionResolutionProvider } from "../components/global-section-context";

type PreviewViewport = "desktop" | "tablet" | "mobile";
type PreviewState =
  | { status: "loading" }
  | { status: "ready"; data: PageBuilderData; title: string; statusLabel: string; updatedAt: string | null }
  | { status: "missing" }
  | { status: "error"; message: string };

export function PuckPreviewClient({ draftId }: { draftId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const revisionId = searchParams.get("revision");
  const mode = searchParams.get("mode");
  const initialLocale = searchParams.get("locale") === "ar" ? "ar" : "en";

  const [state, setState] = useState<PreviewState>({ status: "loading" });
  const [reloadNonce, setReloadNonce] = useState(0);
  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [locale, setLocale] = useState<"en" | "ar">(initialLocale);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.resolve().then(async () => {
      if (cancelled) return;
      setState({ status: "loading" });
      try {
        if (revisionId) {
          const response = await fetch(
            `/api/v1/admin/information/page-layouts/${encodeURIComponent(draftId)}/revisions/${encodeURIComponent(revisionId)}`,
            { cache: "no-store" },
          );
          const body = await response.json().catch(() => null);
          if (!response.ok) throw new Error(body?.error?.message || `Revision preview unavailable (${response.status})`);
          if (!isValidPageBuilderData(body.data?.data)) throw new Error("Invalid revision snapshot");
          if (!cancelled) {
            setState({
              status: "ready",
              data: body.data.data,
              title: body.data.title || "Historical revision",
              statusLabel: `Historical revision #${body.data.revisionNumber} · Read-only snapshot`,
              updatedAt: body.data.createdAt ?? null,
            });
          }
          return;
        }

        const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(draftId)}/locales?locale=${locale}`, {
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
            title: payload.data.root.props?.title || "Untitled draft",
            statusLabel: mode === "published"
              ? "Published version preview"
              : payload.status === "DRAFT" || !payload.status
                ? "Draft preview · Not published"
                : `${payload.status} preview`,
            updatedAt: payload.updatedAt ?? null,
          });
        }
      } catch (error) {
        const isLegacyLocal = !revisionId && /^[a-f0-9]{16}$/i.test(draftId);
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
  }, [draftId, revisionId, mode, reloadNonce, locale]);

  if (state.status === "loading") {
    return (
      <main className="homyz-puck-message">
        <div>
          <p className="homyz-puck-eyebrow">Protected preview</p>
          <h1>Loading preview…</h1>
        </div>
      </main>
    );
  }

  if (state.status === "missing" || state.status === "error") {
    return (
      <main className="homyz-puck-message" role="status">
        <div>
          <p className="homyz-puck-eyebrow">Protected preview</p>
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
            <button type="button" className="homyz-puck-button--quiet" onClick={() => router.push("/admin/information")}>
              All pages
            </button>
          </div>
        </div>
      </main>
    );
  }

  const formattedUpdated = state.updatedAt
    ? new Date(state.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;

  const viewportWidth = viewport === "mobile" ? 390 : viewport === "tablet" ? 768 : undefined;
  const renderData: PageBuilderData = {
    ...state.data,
    root: {
      ...state.data.root,
      props: {
        ...state.data.root.props!,
        direction: locale === "ar" ? "rtl" : "ltr",
      },
    },
  };

  return (
    <PuckEditorBoundary>
      <main className="homyz-puck-preview">
        {!fullscreen && (
          <div className="homyz-puck-preview__bar">
            <div className="homyz-puck-workspace__nav">
              <button type="button" onClick={() => router.push(`/admin/information/editor/${draftId}`)}>
                ← Back to editor
              </button>
              <button type="button" onClick={() => router.push("/admin/information")}>
                All pages
              </button>
            </div>
            <div className="hpb-preview-controls">
              <button type="button" className={viewport === "desktop" ? "is-active" : ""} onClick={() => setViewport("desktop")}>
                Desktop
              </button>
              <button type="button" className={viewport === "tablet" ? "is-active" : ""} onClick={() => setViewport("tablet")}>
                Tablet
              </button>
              <button type="button" className={viewport === "mobile" ? "is-active" : ""} onClick={() => setViewport("mobile")}>
                Mobile
              </button>
              <button type="button" className={locale === "ar" ? "is-active" : ""} onClick={() => setLocale((l) => (l === "en" ? "ar" : "en"))}>
                {locale === "ar" ? "AR · RTL" : "EN · LTR"}
              </button>
              <button type="button" onClick={() => setFullscreen(true)}>
                Full screen
              </button>
            </div>
            <span>
              {state.title} · {state.statusLabel}
              {formattedUpdated ? ` · ${formattedUpdated}` : ""}
            </span>
          </div>
        )}
        {fullscreen && (
          <button type="button" className="hpb-preview-exit-fs" onClick={() => setFullscreen(false)}>
            Exit full screen
          </button>
        )}
        <div
          className="homyz-puck-preview__canvas"
          lang={locale}
          dir={locale === "ar" ? "rtl" : "ltr"}
          style={viewportWidth ? { maxWidth: viewportWidth, marginInline: "auto", borderInline: "1px solid #e2e8f0" } : undefined}
        >
          <GlobalSectionResolutionProvider value={{ mode: "admin_preview", sections: {}, config: pageBuilderConfig }}>
            <Render config={pageBuilderConfig} data={renderData} />
          </GlobalSectionResolutionProvider>
        </div>
      </main>
    </PuckEditorBoundary>
  );
}
