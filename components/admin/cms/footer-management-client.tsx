"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import {
  DEFAULT_FOOTER_CONFIG,
  FooterConfigPayloadSchema,
  HOMYZ_INTERNAL_ROUTES,
  type FooterConfigPayload,
} from "@/lib/cms/footer-config";
import { useFooter } from "@/components/footer/footer-provider";
import { toast } from "@/components/ui/toast";
import { FooterManagementSkeleton } from "@/app/(protected)/admin/cms/footer/loading";
import type {
  ConfirmState,
  FooterAdminResponse,
  FooterAdminTab,
  FooterVersionItem,
} from "./footer/types";
import { ConfirmDialog } from "./footer/route-picker-popover";
import { SectionsLinksTab } from "./footer/sections-links-tab";
import { LegalCopyrightTab, SocialMediaTab } from "./footer/social-legal-tabs";
import {
  DisplaySettingsTab,
  OverviewTab,
  PreviewPublishTab,
  VersionHistoryTab,
} from "./footer/display-preview-tabs";
import { PersistentFooterPreviewPanel } from "./footer/persistent-preview-panel";

const LOCALE_OPTIONS = [
  { code: "en", label: "English (en)" },
  { code: "ar", label: "العربية (ar)" },
  { code: "es", label: "Español (es)" },
  { code: "fr", label: "Français (fr)" },
  { code: "de", label: "Deutsch (de)" },
  { code: "hi", label: "हिन्दी (hi)" },
];

const TABS: Array<{ id: FooterAdminTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "sections", label: "Sections & Links" },
  { id: "social", label: "Social Media" },
  { id: "legal", label: "Legal & Copyright" },
  { id: "display", label: "Display Settings" },
  { id: "preview", label: "Preview & Publish" },
  { id: "history", label: "Version History" },
];

function extractApiErrorMessage(json: unknown, fallback: string): string {
  if (!json || typeof json !== "object") return fallback;
  const obj = json as Record<string, unknown>;
  if (typeof obj.error === "string" && obj.error.trim()) return obj.error;
  if (obj.error && typeof obj.error === "object") {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.message === "string" && nested.message.trim()) {
      return nested.message;
    }
  }
  if (typeof obj.message === "string" && obj.message.trim()) return obj.message;
  return fallback;
}

function normalizeAdminResponse(
  raw: Partial<FooterAdminResponse> | null | undefined
): FooterAdminResponse {
  const parsedDraft = raw?.payload ? FooterConfigPayloadSchema.safeParse(raw.payload) : null;
  const payload =
    parsedDraft && parsedDraft.success ? parsedDraft.data : DEFAULT_FOOTER_CONFIG;

  const parsedPublished = raw?.publishedPayload
    ? FooterConfigPayloadSchema.safeParse(raw.publishedPayload)
    : null;
  const publishedPayload =
    parsedPublished && parsedPublished.success ? parsedPublished.data : payload;

  return {
    contentId: raw?.contentId ?? null,
    status: raw?.status ?? "DRAFT",
    versionNumber: raw?.versionNumber ?? 0,
    draftVersionId: raw?.draftVersionId ?? null,
    publishedVersionId: raw?.publishedVersionId ?? null,
    publishedVersionNumber: raw?.publishedVersionNumber ?? null,
    hasUnpublishedChanges: Boolean(raw?.hasUnpublishedChanges),
    updatedAt: raw?.updatedAt ? String(raw.updatedAt) : null,
    publishedAt: raw?.publishedAt ? String(raw.publishedAt) : null,
    updatedBy: raw?.updatedBy ?? null,
    payload,
    publishedPayload,
    versions: Array.isArray(raw?.versions) ? raw.versions : [],
    linkTargets: {
      internalRoutes: Array.isArray(raw?.linkTargets?.internalRoutes)
        ? raw.linkTargets.internalRoutes
        : HOMYZ_INTERNAL_ROUTES,
      cmsPages: Array.isArray(raw?.linkTargets?.cmsPages) ? raw.linkTargets.cmsPages : [],
    },
  };
}

export function FooterManagementClient({
  initialState,
}: {
  initialState?: Partial<FooterAdminResponse> | null;
} = {}) {
  const router = useRouter();
  const { data: session } = useSession();
  const { refreshFooter } = useFooter();
  const user = session?.user;
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH);
  const canRollback = hasPermission(user, PERMISSIONS.CMS_ROLLBACK);

  const normalizedInitial = useMemo(
    () => (initialState ? normalizeAdminResponse(initialState) : null),
    [initialState]
  );

  const [locale, setLocale] = useState("en");
  const [activeTab, setActiveTab] = useState<FooterAdminTab>("overview");
  const [state, setState] = useState<FooterAdminResponse | null>(() => normalizedInitial);
  const [draftPayload, setDraftPayload] = useState<FooterConfigPayload | null>(
    () => normalizedInitial?.payload ?? null
  );
  const [loadedSerialized, setLoadedSerialized] = useState<string>(() =>
    normalizedInitial ? JSON.stringify(normalizedInitial.payload) : ""
  );
  const [changeSummary, setChangeSummary] = useState("Updated footer configuration");
  const [loading, setLoading] = useState(() => !normalizedInitial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // Persistent Live Preview state shared across all 7 tabs
  const [previewSourceMode, setPreviewSourceMode] = useState<"draft" | "published">("draft");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [previewSurface, setPreviewSurface] = useState<"CLIENT" | "HOST">("CLIENT");
  const [previewAuthState, setPreviewAuthState] = useState<"GUEST" | "AUTHENTICATED">("GUEST");
  const [previewRevision, setPreviewRevision] = useState<FooterVersionItem | null>(null);

  const handleDraftChange = (next: FooterConfigPayload) => {
    setDraftPayload(next);
    if (previewRevision) setPreviewRevision(null);
    if (previewSourceMode !== "draft") setPreviewSourceMode("draft");
  };

  const fetchFooterState = useCallback(async (targetLocale: string) => {
    setLoading(true);
    setError(null);
    setConflictWarning(null);
    try {
      const res = await fetch(`/api/v1/admin/cms/footer?locale=${encodeURIComponent(targetLocale)}`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(extractApiErrorMessage(errJson, "Failed to load footer configuration"));
      }
      const json = await res.json();
      const data = normalizeAdminResponse((json.data || json) as Partial<FooterAdminResponse>);
      setState(data);
      setDraftPayload(data.payload);
      setLoadedSerialized(JSON.stringify(data.payload));
      setPreviewRevision(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load footer configuration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (locale === "en" && normalizedInitial) {
      return;
    }
    let cancelled = false;
    fetch(`/api/v1/admin/cms/footer?locale=${encodeURIComponent(locale)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(extractApiErrorMessage(json, "Failed to load footer configuration"));
        }
        return normalizeAdminResponse((json.data || json) as Partial<FooterAdminResponse>);
      })
      .then((data) => {
        if (cancelled) return;
        setState(data);
        setDraftPayload(data.payload);
        setLoadedSerialized(JSON.stringify(data.payload));
        setPreviewRevision(null);
        setError(null);
        setConflictWarning(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load footer configuration");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, normalizedInitial]);

  const hasLocalUnsavedEdits = useMemo(() => {
    if (!draftPayload || !loadedSerialized) return false;
    return JSON.stringify(draftPayload) !== loadedSerialized;
  }, [draftPayload, loadedSerialized]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasLocalUnsavedEdits) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasLocalUnsavedEdits]);

  const validationError = useMemo(() => {
    if (!draftPayload) return null;
    const res = FooterConfigPayloadSchema.safeParse(draftPayload);
    if (res.success) return null;
    return res.error.issues[0]?.message || "Please resolve validation errors before saving.";
  }, [draftPayload]);

  const applyServerResponse = (rawNext: Partial<FooterAdminResponse>) => {
    const next = normalizeAdminResponse(rawNext);
    setState(next);
    setDraftPayload(next.payload);
    setLoadedSerialized(JSON.stringify(next.payload));
    setConflictWarning(null);
  };

  const handleSaveDraft = async (): Promise<FooterAdminResponse | null> => {
    if (!draftPayload) return null;
    if (validationError) {
      toast.error(validationError);
      return null;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/cms/footer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          locale,
          payload: draftPayload,
          changeSummary: changeSummary.trim() || "Updated footer configuration draft",
          expectedDraftVersionId: state?.draftVersionId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409) {
        const msg = extractApiErrorMessage(
          json,
          "Another administrator modified this footer configuration. Reload the latest version before saving."
        );
        setConflictWarning(msg);
        toast.error(msg);
        return null;
      }
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(json, "Failed to save draft"));
      }
      const next = (json.data || json) as FooterAdminResponse;
      applyServerResponse(next);
      toast.success("Footer draft saved (live site unchanged until published).");
      return next;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save draft";
      setError(msg);
      toast.error(msg);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!draftPayload) return;
    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const pubRes = await fetch("/api/v1/admin/cms/footer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          locale,
          ...(hasLocalUnsavedEdits
            ? {
                payload: draftPayload,
                changeSummary: changeSummary.trim() || "Updated & published footer configuration",
                expectedDraftVersionId: state?.draftVersionId,
              }
            : {
                versionId: state?.draftVersionId,
              }),
          expectedPublishedVersionId: state?.publishedVersionId,
        }),
      });
      const pubJson = await pubRes.json().catch(() => ({}));
      if (pubRes.status === 409) {
        const msg = extractApiErrorMessage(
          pubJson,
          "Another administrator published a newer revision. Refresh to review changes."
        );
        setConflictWarning(msg);
        toast.error(msg);
        return;
      }
      if (!pubRes.ok) {
        throw new Error(extractApiErrorMessage(pubJson, "Failed to publish footer"));
      }

      const next = (pubJson.data || pubJson) as FooterAdminResponse;
      applyServerResponse(next);
      await refreshFooter(locale);
      router.refresh();
      toast.success("Footer published live and cache refreshed!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to publish footer";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const performDiscardDraft = () => {
    setConfirmState({
      title: "Discard Changes?",
      description: state?.hasUnpublishedChanges
        ? "All unpublished draft edits will be discarded and the editor will revert to the currently published live configuration."
        : "Your unsaved local edits will be discarded and restored to the last saved configuration.",
      confirmLabel: "Discard Changes",
      tone: "danger",
      onConfirm: async () => {
        if (!state?.hasUnpublishedChanges && state?.payload) {
          setDraftPayload(state.payload);
          setLoadedSerialized(JSON.stringify(state.payload));
          setPreviewRevision(null);
          toast.success("Unsaved local changes discarded.");
          return;
        }
        if (!state?.contentId) {
          if (state?.publishedPayload) {
            setDraftPayload(state.publishedPayload);
            setLoadedSerialized(JSON.stringify(state.publishedPayload));
          }
          setPreviewRevision(null);
          toast.success("Local draft changes discarded.");
          return;
        }
        setSaving(true);
        try {
          const res = await fetch("/api/v1/admin/cms/footer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "discard_draft",
              locale,
              expectedDraftVersionId: state.draftVersionId,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(extractApiErrorMessage(json, "Failed to discard draft"));
          applyServerResponse((json.data || json) as FooterAdminResponse);
          setPreviewRevision(null);
          toast.success("Draft reverted to published version.");
        } catch (err: unknown) {
          toast.error(err instanceof Error ? err.message : "Failed to discard draft");
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const performRestoreDefaults = (mode: "draft" | "publish") => {
    setConfirmState({
      title:
        mode === "publish"
          ? "Restore & Publish Original Default Footer?"
          : "Restore Original Default Footer into Draft?",
      description:
        mode === "publish"
          ? "This replaces the live footer on the website with the original Homyz default configuration."
          : "Loads the original Homyz default footer into your draft without changing the live website until published.",
      confirmLabel: mode === "publish" ? "Restore & Publish" : "Load Defaults into Draft",
      tone: "default",
      onConfirm: async () => {
        setSaving(true);
        try {
          const res = await fetch("/api/v1/admin/cms/footer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "restore_defaults",
              mode,
              locale,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(extractApiErrorMessage(json, "Failed to restore defaults"));
          applyServerResponse((json.data || json) as FooterAdminResponse);
          if (mode === "publish") {
            await refreshFooter(locale);
            router.refresh();
          }
          toast.success(
            mode === "publish"
              ? "Original default footer restored and published."
              : "Original default footer loaded into draft."
          );
        } catch (err: unknown) {
          toast.error(err instanceof Error ? err.message : "Failed to restore defaults");
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleLocaleSwitch = (nextLocale: string) => {
    if (nextLocale === locale) return;
    if (hasLocalUnsavedEdits) {
      setConfirmState({
        title: "Switch Language with Unsaved Changes?",
        description:
          "You have unsaved edits in the current footer configuration. Switching languages will discard unsaved local changes.",
        confirmLabel: "Switch Language",
        tone: "danger",
        onConfirm: () => setLocale(nextLocale),
      });
      return;
    }
    setLocale(nextLocale);
  };

  if (loading && !state) {
    return <FooterManagementSkeleton />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500 uppercase tracking-wider mb-1">
            <span>CMS</span>
            <span>/</span>
            <span>Footer Management</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-medium text-zinc-900 tracking-tight">
              Footer Management
            </h1>
            {state && (
              <span
                className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${
                  hasLocalUnsavedEdits || state.hasUnpublishedChanges
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                }`}
              >
                {hasLocalUnsavedEdits
                  ? "Unsaved Local Edits"
                  : state.hasUnpublishedChanges
                    ? `Draft v${state.versionNumber} Pending`
                    : `Published v${state.publishedVersionNumber ?? state.versionNumber}`}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-500 mt-1">
            Manage footer sections, navigation links, social icons, legal/CR details, visibility,
            and live preview without editing code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Footer locale"
            value={locale}
            onChange={(e) => handleLocaleSwitch(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-xl bg-white text-zinc-800"
          >
            {LOCALE_OPTIONS.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.label}
              </option>
            ))}
          </select>

          {canEdit && (hasLocalUnsavedEdits || state?.hasUnpublishedChanges) && (
            <button
              type="button"
              disabled={saving}
              onClick={performDiscardDraft}
              className="px-3.5 py-2 text-xs font-medium border border-rose-200 bg-rose-50 text-rose-700 rounded-xl hover:bg-rose-100 disabled:opacity-50"
            >
              {saving ? "Discarding..." : "Discard Changes"}
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              disabled={saving || !!validationError}
              onClick={handleSaveDraft}
              className="px-4 py-2 text-xs font-medium border border-zinc-300 bg-white text-zinc-900 rounded-xl hover:bg-zinc-50 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Draft"}
            </button>
          )}

          {canPublish && (
            <button
              type="button"
              disabled={saving || !!validationError}
              onClick={handlePublish}
              className="px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50"
            >
              {saving ? "Publishing..." : "Publish Changes"}
            </button>
          )}
        </div>
      </div>

      {/* Banners: Conflict / Validation / Error */}
      {conflictWarning && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="font-medium">Concurrent Edit Conflict Detected</div>
            <p className="mt-0.5">{conflictWarning}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchFooterState(locale)}
            className="px-3.5 py-1.5 text-xs font-medium bg-rose-700 text-white rounded-xl hover:bg-rose-800 shrink-0"
          >
            Reload Latest Version
          </button>
        </div>
      )}

      {validationError && (
        <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs">
          <span className="font-medium">Validation check:</span> {validationError}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs">
          {error}
        </div>
      )}

      {/* 7-Tab Navigation */}
      <div className="flex items-center gap-1 border-b border-zinc-200 overflow-x-auto">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition ${
                isActive
                  ? "border-zinc-900 text-zinc-900"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Persistent Management & Preview Layout */}
      {state && draftPayload && (
        <div className="space-y-5">
          {/* Independent Scrollable Management Panel Above Preview */}
          <div className="max-h-[48vh] min-h-[260px] overflow-y-auto pr-1 space-y-6">
            {activeTab === "overview" && (
              <OverviewTab
                state={state}
                payload={draftPayload}
                onNavigateTab={(t) => setActiveTab(t)}
              />
            )}

            {activeTab === "sections" && (
              <SectionsLinksTab
                payload={draftPayload}
                canEdit={canEdit}
                linkTargets={state.linkTargets}
                onChange={handleDraftChange}
                onRequestConfirm={setConfirmState}
              />
            )}

            {activeTab === "social" && (
              <SocialMediaTab
                payload={draftPayload}
                canEdit={canEdit}
                onChange={handleDraftChange}
                onRequestConfirm={setConfirmState}
              />
            )}

            {activeTab === "legal" && (
              <LegalCopyrightTab
                payload={draftPayload}
                canEdit={canEdit}
                linkTargets={state.linkTargets}
                onChange={handleDraftChange}
                onRequestConfirm={setConfirmState}
              />
            )}

            {activeTab === "display" && (
              <DisplaySettingsTab
                payload={draftPayload}
                canEdit={canEdit}
                onChange={handleDraftChange}
                onRequestConfirm={setConfirmState}
              />
            )}

            {activeTab === "preview" && (
              <PreviewPublishTab
                state={state}
                draftPayload={draftPayload}
                changeSummary={changeSummary}
                canEdit={canEdit}
                canPublish={canPublish}
                saving={saving}
                hasValidationError={!!validationError}
                hasLocalUnsavedEdits={hasLocalUnsavedEdits}
                onChangeSummary={setChangeSummary}
                onSaveDraft={handleSaveDraft}
                onPublish={handlePublish}
                onDiscardDraft={performDiscardDraft}
                onRestoreDefaults={performRestoreDefaults}
                onPreviewModeSwitch={(mode) => {
                  setPreviewRevision(null);
                  setPreviewSourceMode(mode);
                }}
              />
            )}

            {activeTab === "history" && (
              <VersionHistoryTab
                versions={state.versions}
                canRollback={canRollback}
                saving={saving}
                activePreviewVersionId={previewRevision?.id ?? null}
                onPreviewVersion={(v) => setPreviewRevision(v)}
                onRestoreVersion={(v) =>
                  setConfirmState({
                    title: `Restore Revision #${v.versionNumber}?`,
                    description: `This will restore revision #${v.versionNumber} ("${v.changeSummary || "Footer update"}") as a new published version immediately.`,
                    confirmLabel: "Restore & Publish",
                    onConfirm: async () => {
                      setSaving(true);
                      try {
                        const res = await fetch("/api/v1/admin/cms/footer", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "rollback",
                            versionId: v.id,
                            locale,
                          }),
                        });
                        const json = await res.json().catch(() => ({}));
                        if (!res.ok) throw new Error(extractApiErrorMessage(json, "Rollback failed"));
                        applyServerResponse((json.data || json) as FooterAdminResponse);
                        setPreviewRevision(null);
                        await refreshFooter(locale);
                        router.refresh();
                        toast.success(`Restored footer to revision #${v.versionNumber}.`);
                      } catch (err: unknown) {
                        toast.error(err instanceof Error ? err.message : "Rollback failed");
                      } finally {
                        setSaving(false);
                      }
                    },
                  })
                }
              />
            )}
          </div>

          {/* Shared Persistent Live Footer Preview (Always Mounted Across All Tabs) */}
          <PersistentFooterPreviewPanel
            draftPayload={draftPayload}
            publishedPayload={state.publishedPayload}
            hasLocalUnsavedEdits={hasLocalUnsavedEdits}
            hasUnpublishedChanges={state.hasUnpublishedChanges}
            sourceMode={previewSourceMode}
            onSourceModeChange={setPreviewSourceMode}
            viewport={previewViewport}
            onViewportChange={setPreviewViewport}
            surface={previewSurface}
            onSurfaceChange={setPreviewSurface}
            authState={previewAuthState}
            onAuthStateChange={setPreviewAuthState}
            previewRevision={previewRevision}
            onClearPreviewRevision={() => setPreviewRevision(null)}
          />
        </div>
      )}

      <ConfirmDialog
        confirm={confirmState}
        busy={saving}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}
