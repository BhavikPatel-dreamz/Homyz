"use client";

import { Puck } from "@puckeditor/core";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  readLocalDraft,
  readLocalRecovery,
  removeLocalRecovery,
  writeLocalDraft,
  writeLocalRecovery,
} from "../adapters/local-draft-adapter";
import { pageBuilderConfig } from "../config/page-builder-config";
import { getSampleTemplateData, type SampleTemplateId } from "../config/sample-templates";
import type { PageBuilderData } from "../types/data";
import type { PageBuilderRootProps } from "../types/schema";
import { PuckEditorBoundary } from "./puck-editor-boundary";
import { ReusableSidebarDrawer } from "./reusable-sidebar-drawer";
import { GlobalSectionResolutionProvider } from "../components/global-section-context";
import { CmsResolutionProvider } from "../components/cms-resolution-context";
import { PageSettingsPanel } from "./page-settings-panel";
import { LifecyclePublishModal, type LifecycleSummary } from "./lifecycle-publish-modal";
import { RevisionHistoryDrawer } from "./revision-history-drawer";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";

type Props = { draftId: string | null; templateId?: SampleTemplateId };
type LoadState =
  | { status: "loading" }
  | { status: "ready"; data: PageBuilderData }
  | { status: "recovery"; savedData: PageBuilderData; recoveredData: PageBuilderData }
  | { status: "missing" }
  | { status: "invalid" }
  | { status: "unavailable"; reason: string };

function serialize(data: PageBuilderData): string {
  return JSON.stringify(data);
}

const emptyDraftFallback: PageBuilderData = {
  root: { props: { title: "Untitled page", description: "", background: "white" } },
  content: [],
};

type DatabaseDraft = {
  documentId: string;
  slug?: string | null;
  title?: string;
  status?: string;
  data: PageBuilderData;
  version: number;
  latestRevisionNumber?: number;
  updatedAt?: string;
};

type PageSettingsData = {
  internalName?: string;
  publicTitle?: string;
  slug?: string;
  description?: string;
  pageType?: "LANDING" | "ARTICLE" | "POLICY" | "CATEGORY" | "HELP_CENTER" | "HOSTING_RESOURCES" | "CUSTOM";
  parentDocumentId?: string;
  categoryId?: string;
  featuredMediaAssetId?: string;
  statusDisplay?: string;
  seoTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  searchVisibility?: boolean;
  breadcrumbTitle?: string;
  structuredData?: Record<string, unknown>;
  ogTitle?: string;
  ogDescription?: string;
  ogImageAssetId?: string;
  ogUrl?: string;
  twitterCard?: "SUMMARY" | "SUMMARY_LARGE_IMAGE" | "APP" | "PLAYER";
  twitterSite?: string;
  twitterCreator?: string;
  headerVisible?: boolean;
  footerVisible?: boolean;
  breadcrumbVisible?: boolean;
  contentWidth?: "NARROW" | "STANDARD" | "WIDE" | "FULL";
  fullWidthLayout?: boolean;
  pageBackground?: string;
  sectionSpacing?: "COMPACT" | "COMFORTABLE" | "SPACIOUS";
  themeSettings?: Record<string, unknown>;
  defaultLocale?: string;
  availableLocales?: string[];
  localizedSlugs?: Record<string, string>;
  customCss?: string;
  customHeadScripts?: string;
  customBodyScripts?: string;
  sitemapEnabled?: boolean;
  sitemapPriority?: number;
  sitemapChangeFreq?: "ALWAYS" | "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "NEVER";
  noindex?: boolean;
  nofollow?: boolean;
};

class DraftRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestDraft(url: string, init?: RequestInit): Promise<DatabaseDraft> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new DraftRequestError(
      body?.error?.message ?? `Draft request failed (${response.status})`,
      response.status,
    );
  }
  return body.data as DatabaseDraft;
}

async function requestPageSettings(documentId: string): Promise<PageSettingsData | null> {
  const response = await fetch(`/api/v1/admin/information/page-settings?documentId=${encodeURIComponent(documentId)}`, {
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body = await response.json().catch(() => null);
  return body?.data ?? null;
}

async function savePageSettings(documentId: string, settings: PageSettingsData): Promise<void> {
  const response = await fetch(`/api/v1/admin/information/page-settings?documentId=${encodeURIComponent(documentId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error?.message ?? "Failed to save page settings");
  }
}

function formatUpdatedAt(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isLegacyLocalId(id: string | null): boolean {
  return Boolean(id && /^[a-f0-9]{16}$/i.test(id));
}

export function PuckEditorWorkspace({ draftId, templateId = "blank" }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [activeDraftId, setActiveDraftId] = useState(draftId);
  const [isLocalDraft, setIsLocalDraft] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string>("DRAFT");
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [showLifecycle, setShowLifecycle] = useState(false);
  const [saveEpoch, setSaveEpoch] = useState(0);
  const [editorEpoch, setEditorEpoch] = useState(0);

  // Page Settings
  const [showSettings, setShowSettings] = useState(false);
  const [pageSettings, setPageSettings] = useState<PageSettingsData | null>(null);
  const [activeLocale, setActiveLocale] = useState<SupportedLocale>("en");
  const [localeFallback, setLocaleFallback] = useState(false);
  const [localeStatus, setLocaleStatus] = useState("MISSING");
  const [localeBusy, setLocaleBusy] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);

  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const savedSnapshot = useRef("");
  const currentData = useRef<PageBuilderData>(emptyDraftFallback);
  const dirtyRef = useRef(false);
  const versionRef = useRef<number | null>(null);
  const saveInFlight = useRef<Promise<string> | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const localMode = useRef(false);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadState({ status: "loading" });
      setPageSettings(null);
      setSettingsLoading(false);
      setSaveError(null);
      setHasConflict(false);
      if (!draftId) {
        const { data: initial } = getSampleTemplateData(templateId);
        currentData.current = initial;
        savedSnapshot.current = serialize(initial);
        setDraftStatus("DRAFT");
        setLastUpdatedAt(null);
        setIsDirty(false);
        dirtyRef.current = false;
        const recoveredData = readLocalRecovery(null);
        setLoadState(
          recoveredData && serialize(recoveredData) !== savedSnapshot.current
            ? { status: "recovery", savedData: initial, recoveredData }
            : { status: "ready", data: initial },
        );
        return;
      }

      requestDraft(`/api/v1/admin/information/page-layouts/${encodeURIComponent(draftId)}`)
        .then((draft) => {
          if (cancelled) return;
          versionRef.current = draft.version;
          setDraftVersion(draft.version);
          localMode.current = false;
          setIsLocalDraft(false);
          setDraftStatus(draft.status ?? "DRAFT");
          setLastUpdatedAt(draft.updatedAt ?? null);
          const data = draft.data;
          currentData.current = data;
          savedSnapshot.current = serialize(data);
          setIsDirty(false);
          dirtyRef.current = false;
          const recoveredData = readLocalRecovery(draftId);
          setLoadState(
            recoveredData && serialize(recoveredData) !== savedSnapshot.current
              ? { status: "recovery", savedData: data, recoveredData }
              : { status: "ready", data },
          );
        })
        .catch((error) => {
          if (cancelled) return;
          // Phase 1.1 local test drafts (16-char hex IDs) remain readable only when not in database.
          if (isLegacyLocalId(draftId)) {
            const result = readLocalDraft(draftId);
            if (result.status === "found") {
              localMode.current = true;
              setIsLocalDraft(true);
              const data = result.draft.data;
              currentData.current = data;
              savedSnapshot.current = serialize(data);
              setLastUpdatedAt(result.draft.savedAt);
              setLoadState({ status: "ready", data });
              return;
            }
            if (result.status === "invalid") {
              setLoadState({ status: "invalid" });
              return;
            }
            setLoadState({ status: "missing" });
            return;
          }
          setLoadState({
            status: "unavailable",
            reason: error instanceof Error ? error.message : "Database draft could not be loaded.",
          });
        });
    });

    return () => {
      cancelled = true;
    };
  }, [draftId, templateId, reloadNonce]);

  const rootDirection = loadState.status === "ready" ? loadState.data.root.props?.direction : undefined;

  // Mirror host font CSS variables (Poppins, Geist Mono, Caveat), body font class,
  // lang, and direction into Puck's isolated preview iframe so the editor canvas
  // matches Preview typography and RTL layout identically.
  useEffect(() => {
    if (loadState.status !== "ready") return;
    const host = editorHostRef.current;
    if (!host) return;

    const resolvedDir =
      rootDirection === "rtl" || rootDirection === "ltr"
        ? rootDirection
        : activeLocale === "ar"
          ? "rtl"
          : "ltr";

    const syncIframeDocument = () => {
      const iframe = host.querySelector<HTMLIFrameElement>("iframe#preview-frame, iframe");
      const frameDoc = iframe?.contentDocument;
      if (!frameDoc?.documentElement) return;

      const hostHtmlClasses = document.documentElement.className;
      if (frameDoc.documentElement.className !== hostHtmlClasses) {
        frameDoc.documentElement.className = hostHtmlClasses;
      }
      if (frameDoc.documentElement.lang !== activeLocale) {
        frameDoc.documentElement.lang = activeLocale;
      }
      if (frameDoc.documentElement.dir !== resolvedDir) {
        frameDoc.documentElement.dir = resolvedDir;
      }
      if (frameDoc.body) {
        const bodyClasses = document.body.className
          .split(/\s+/)
          .filter((cls) => cls && cls !== "overflow-hidden" && !cls.startsWith("puck-"))
          .join(" ");
        if (frameDoc.body.className !== bodyClasses) {
          frameDoc.body.className = bodyClasses;
        }
      }
    };

    const attached = new WeakSet<HTMLIFrameElement>();
    const bindIframe = () => {
      const iframe = host.querySelector<HTMLIFrameElement>("iframe#preview-frame, iframe");
      if (!iframe) return;
      if (!attached.has(iframe)) {
        attached.add(iframe);
        iframe.addEventListener("load", syncIframeDocument);
      }
      syncIframeDocument();
    };

    bindIframe();
    const observer = new MutationObserver(bindIframe);
    observer.observe(host, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      const iframe = host.querySelector<HTMLIFrameElement>("iframe#preview-frame, iframe");
      iframe?.removeEventListener("load", syncIframeDocument);
    };
  }, [loadState.status, rootDirection, activeLocale, editorEpoch]);

  // Load page settings when draft is ready
  useEffect(() => {
    if (!activeDraftId || isLocalDraft || loadState.status !== "ready") return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (cancelled) return;
        setSettingsLoading(true);
        return requestPageSettings(activeDraftId);
      })
      .then(async (settings) => {
        if (!cancelled && settings) {
          setPageSettings(settings);
          if (settings?.defaultLocale) {
            const locale = settings.defaultLocale as SupportedLocale;
            setActiveLocale(locale);
            if (locale !== "en") {
              const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/locales?locale=${locale}`, { cache: "no-store" });
              const body = await response.json().catch(() => null);
              if (!response.ok || !body?.data?.data) throw new Error(body?.error?.message ?? `Could not load ${locale} content`);
              const localizedData = body.data.data as PageBuilderData;
              currentData.current = localizedData;
              savedSnapshot.current = serialize(localizedData);
              setLocaleFallback(Boolean(body.data.isFallback));
          setLocaleStatus(body.data.translationStatus ?? "MISSING");
              setLoadState({ status: "ready", data: localizedData });
              setEditorEpoch(value => value + 1);
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setPageSettings(null);
      })
      .finally(() => {
        if (!cancelled) setSettingsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDraftId, isLocalDraft, loadState.status]);

  useEffect(() => {
    const guardUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guardUnload);
    return () => window.removeEventListener("beforeunload", guardUnload);
  }, []);

  const confirmLeave = useCallback(() => {
    if (!dirtyRef.current) return true;
    return window.confirm("This draft has unsaved changes. Leave the editor?");
  }, []);

  const persistDraft = useCallback(
    async (data: PageBuilderData, checkpoint = false): Promise<string> => {
      clearAutosaveTimer();
      if (saveInFlight.current) await saveInFlight.current;
      const snapshot = serialize(data);
      const save = (async () => {
        setMessage("Saving…");
        setSaveError(null);
        if (localMode.current && activeDraftId) {
          const savedLocal = writeLocalDraft(activeDraftId, data);
          savedSnapshot.current = snapshot;
          setLastUpdatedAt(savedLocal.savedAt);
          removeLocalRecovery(activeDraftId);
          dirtyRef.current = serialize(currentData.current) !== snapshot;
          setIsDirty(dirtyRef.current);
          setMessage(dirtyRef.current ? "Unsaved changes" : "Saved locally");
          return activeDraftId;
        }

        if (activeDraftId && activeLocale !== "en") {
          if (localeStatus === "MISSING" && !dirtyRef.current) throw new Error(`Translate to ${activeLocale.toUpperCase()} or edit this page before saving a localized draft.`);
          const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/locales`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ locale: activeLocale, data }),
          });
          const body = await response.json().catch(() => null);
          if (!response.ok) throw new Error(body?.error?.message ?? `Could not save ${activeLocale} Puck content`);
          savedSnapshot.current = snapshot;
          const stillDirty = serialize(currentData.current) !== snapshot;
          dirtyRef.current = stillDirty;
          setIsDirty(stillDirty);
          setMessage(stillDirty ? "Unsaved changes" : checkpoint ? "Localized draft saved" : "Localized draft saved");
          setSaveError(null);
          setLocaleFallback(false);
          setLocaleStatus(body?.data?.translationStatus ?? "DRAFT");
          return activeDraftId;
        }
        const draft = activeDraftId
          ? await requestDraft(`/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}`, {
              method: "PUT",
              body: JSON.stringify({ version: versionRef.current, data, checkpoint }),
            })
          : await requestDraft("/api/v1/admin/information/page-layouts", {
              method: "POST",
              body: JSON.stringify({
                title: String(data.root.props?.title || "Untitled page"),
                templateId,
                data,
                checkpoint,
              }),
            });

        versionRef.current = draft.version;
        savedSnapshot.current = snapshot;
        setDraftStatus(draft.status ?? "DRAFT");
        setLastUpdatedAt(draft.updatedAt ?? new Date().toISOString());
        setHasConflict(false);
        setSaveError(null);
        removeLocalRecovery(activeDraftId);
        const stillDirty = serialize(currentData.current) !== snapshot;
        dirtyRef.current = stillDirty;
        setIsDirty(stillDirty);
        if (stillDirty) setSaveEpoch((value) => value + 1);
        setMessage(stillDirty ? "Unsaved changes" : checkpoint ? "Checkpoint saved" : "Saved to database");
        if (!activeDraftId) {
          setActiveDraftId(draft.documentId);
          router.replace(`/admin/information/editor/${draft.documentId}`);
        }
        return draft.documentId;
      })();

      saveInFlight.current = save;
      try {
        return await save;
      } catch (error) {
        const isConflict =
          (error instanceof DraftRequestError && error.status === 409)
          || (error instanceof Error && /changed in another session/i.test(error.message));
        const errMessage = error instanceof Error ? error.message : "Save failed.";
        setHasConflict(isConflict);
        setSaveError(errMessage);
        setMessage(isConflict ? "Revision conflict" : "Save failed");
        throw error;
      } finally {
        if (saveInFlight.current === save) saveInFlight.current = null;
      }
    },
    [activeDraftId, activeLocale, localeStatus, clearAutosaveTimer, router, templateId],
  );

  const handleLocaleChange = async (nextLocale: SupportedLocale) => {
    if (nextLocale === activeLocale || !activeDraftId || localMode.current) { setActiveLocale(nextLocale); return; }
    setSettingsLoading(true);
    try {
      if (dirtyRef.current) await persistDraft(currentData.current, false);
      const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/locales?locale=${nextLocale}`, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.data?.data) throw new Error(body?.error?.message ?? `Could not load ${nextLocale} content`);
      const data = body.data.data as PageBuilderData;
      setActiveLocale(nextLocale);
      setLocaleFallback(Boolean(body.data.isFallback));
      setLocaleStatus(body.data.translationStatus ?? "MISSING");
      currentData.current = data;
      savedSnapshot.current = serialize(data);
      dirtyRef.current = false;
      setIsDirty(false);
      setLoadState({ status: "ready", data });
      setEditorEpoch(value => value + 1);
      setMessage(body.data.isFallback ? `Showing English fallback for ${nextLocale}` : `${nextLocale} translation loaded`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not switch page language");
    } finally { setSettingsLoading(false); }
  };

  const runLocaleAction = async (action: "generate" | "submit_review" | "request_changes" | "publish" | "unpublish") => {
    if (!activeDraftId || localeBusy) return;
    if (action === "publish" && !window.confirm(`Publish the reviewed ${activeLocale.toUpperCase()} version to the public website?`)) return;
    setLocaleBusy(true);
    setSaveError(null);
    try {
      if (dirtyRef.current) await persistDraft(currentData.current, true);
      const response = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/locales/actions`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: activeLocale, action }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? `${activeLocale.toUpperCase()} ${action} failed`);
      if (action === "generate" && body?.data?.data) {
        const data = body.data.data as PageBuilderData;
        currentData.current = data;
        savedSnapshot.current = serialize(data);
        setLoadState({ status: "ready", data });
        setEditorEpoch((value) => value + 1);
        setLocaleFallback(false);
      }
      setLocaleStatus(action === "generate" || action === "request_changes" ? "DRAFT" : action === "submit_review" ? "NEEDS_REVIEW" : action === "publish" ? "PUBLISHED" : "DRAFT");
      setMessage(`${activeLocale} ${action.replace("_", " ")} complete`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : `${activeLocale.toUpperCase()} action failed`);
    } finally { setLocaleBusy(false); }
  };

  const handleChange = useCallback(
    (data: PageBuilderData) => {
      currentData.current = data;
      const changed = serialize(data) !== savedSnapshot.current;
      dirtyRef.current = changed;
      setIsDirty(changed);
      if (changed) writeLocalRecovery(activeDraftId, data);
      else removeLocalRecovery(activeDraftId);
      setMessage(changed ? "Unsaved changes" : "All changes saved");
    },
    [activeDraftId],
  );

  const handlePublish = useCallback(
    async (data: PageBuilderData) => {
      try {
        await persistDraft(data, true);
      } catch {
        // Error banner and status indicator display the failure details.
      }
    },
    [persistDraft],
  );

  const handleSettingsChange = useCallback((settings: PageSettingsData) => {
    setPageSettings(settings);
  }, []);

  const handleRootPropsChange = useCallback((props: Partial<PageBuilderRootProps>) => {
    const prev = currentData.current.root.props;
    currentData.current = {
      ...currentData.current,
      root: {
        ...currentData.current.root,
        props: {
          title: props.title ?? prev?.title ?? "Untitled page",
          description: props.description ?? prev?.description ?? "",
          background: props.background ?? prev?.background ?? "white",
          ...prev,
          ...props,
        },
      },
    };
  }, []);

  const handleSettingsSave = useCallback(async (settings: PageSettingsData, rootProps: PageBuilderRootProps) => {
    if (!activeDraftId) return;
    if (activeLocale !== "en") {
      if (settings.localizedSlugs) await savePageSettings(activeDraftId, { localizedSlugs: settings.localizedSlugs });
      const localizedRoot = { ...rootProps, seoTitle: settings.seoTitle, metaDescription: settings.metaDescription, ogTitle: settings.ogTitle, ogDescription: settings.ogDescription };
      const data = { ...currentData.current, root: { ...currentData.current.root, props: localizedRoot } };
      currentData.current = data;
      await persistDraft(data, true);
      setMessage(`${activeLocale.toUpperCase()} page settings saved`);
      return;
    }
    await savePageSettings(activeDraftId, settings);
    // Also update the root props in the current data
    currentData.current = {
      ...currentData.current,
      root: { ...currentData.current.root, props: rootProps },
    };
    setMessage("Page settings saved");
  }, [activeDraftId, activeLocale, persistDraft]);

  const handleOpenSettings = useCallback(() => {
    setShowSettings(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setShowSettings(false);
  }, []);

  useEffect(() => {
    if (!isDirty || !activeDraftId || loadState.status !== "ready" || hasConflict || localMode.current) {
      return;
    }
    clearAutosaveTimer();
    autosaveTimerRef.current = window.setTimeout(() => {
      persistDraft(currentData.current, false).catch(() => {
        /* visible save state and alert banner remain */
      });
    }, 4000);
    return () => clearAutosaveTimer();
  }, [isDirty, activeDraftId, loadState.status, hasConflict, persistDraft, saveEpoch, clearAutosaveTimer]);

  const handleBackToInformation = () => {
    if (!confirmLeave()) return;
    clearAutosaveTimer();
    router.push("/admin/information");
  };

  const handlePreview = async () => {
    try {
      const id = await persistDraft(currentData.current, true);
      router.push(`/admin/information/editor/${id}/preview?locale=${activeLocale}`);
    } catch {
      // Error banner displays the exact failure reason.
    }
  };

  const reloadLatestFromDatabase = async () => {
    if (!activeDraftId || localMode.current) return;
    clearAutosaveTimer();
    try {
      if (saveInFlight.current) await saveInFlight.current.catch(() => null);
      const latest = await requestDraft(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}`,
      );
      versionRef.current = latest.version;
      currentData.current = latest.data;
      savedSnapshot.current = serialize(latest.data);
      setDraftStatus(latest.status ?? "DRAFT");
      setLastUpdatedAt(latest.updatedAt ?? null);
      dirtyRef.current = false;
      setIsDirty(false);
      setHasConflict(false);
      setSaveError(null);
      removeLocalRecovery(activeDraftId);
      setLoadState({ status: "ready", data: latest.data });
      setEditorEpoch((value) => value + 1);
      setMessage("Reloaded latest draft");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not reload the saved draft.");
    }
  };

  const discardChanges = async () => {
    if (!dirtyRef.current || !window.confirm("Discard unsaved changes and reopen the saved draft?")) return;
    clearAutosaveTimer();
    try {
      if (saveInFlight.current) await saveInFlight.current.catch(() => null);
      if (activeDraftId && !localMode.current) {
        const saved = await requestDraft(
          `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}`,
        );
        versionRef.current = saved.version;
        setDraftStatus(saved.status ?? "DRAFT");
        setLastUpdatedAt(saved.updatedAt ?? null);
        currentData.current = saved.data;
        savedSnapshot.current = serialize(saved.data);
      } else {
        const saved = JSON.parse(savedSnapshot.current) as PageBuilderData;
        currentData.current = saved;
      }
      dirtyRef.current = false;
      setIsDirty(false);
      setHasConflict(false);
      setSaveError(null);
      removeLocalRecovery(activeDraftId);
      setLoadState({ status: "ready", data: currentData.current });
      setEditorEpoch((value) => value + 1);
      setMessage("Unsaved changes discarded");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not reopen the saved draft.");
    }
  };

  const duplicateDraft = async () => {
    if (!activeDraftId || localMode.current || isDuplicating) return;
    clearAutosaveTimer();
    setIsDuplicating(true);
    setSaveError(null);
    try {
      if (dirtyRef.current) await persistDraft(currentData.current, false);
      if (dirtyRef.current) {
        setSaveError("Newer edits are still unsaved. Save them before duplicating.");
        return;
      }
      const duplicate = await requestDraft(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/duplicate`,
        { method: "POST" },
      );
      router.push(`/admin/information/editor/${duplicate.documentId}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not duplicate draft.");
    } finally {
      setIsDuplicating(false);
    }
  };

  const openHistory = () => {
    if (!activeDraftId || localMode.current) return;
    setSaveError(null);
    setDraftVersion(versionRef.current ?? 1);
    setShowHistory(true);
  };

  const handleRollbackPublish = async (revisionId: string) => {
    if (!activeDraftId || localMode.current || isRestoring) return;
    clearAutosaveTimer();
    setIsRestoring(true);
    setSaveError(null);
    try {
      const response = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/lifecycle`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "rollback_publish", revisionId, version: versionRef.current ?? undefined }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Rollback publish failed");
      setShowHistory(false);
      setMessage("Rolled back & published");
      setReloadNonce((n) => n + 1);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Rollback publish failed.");
    } finally {
      setIsRestoring(false);
    }
  };

  const ensureSavedForLifecycle = async (): Promise<number> => {
    if (!activeDraftId) throw new Error("Save the draft first.");
    if (dirtyRef.current) {
      await persistDraft(currentData.current, false);
    }
    return versionRef.current ?? 1;
  };

  const handleLifecycleUpdated = (summary: LifecycleSummary, label: string) => {
    versionRef.current = summary.version;
    setDraftVersion(summary.version);
    setDraftStatus(summary.effectiveState);
    setMessage(label);
    if (label === "Discarded working draft") {
      setReloadNonce((n) => n + 1);
    }
  };

  const restoreRevision = async (revisionId: string) => {
    if (
      !activeDraftId
      || localMode.current
      || isRestoring
      || !window.confirm("Restore this saved checkpoint as the current working draft?")
    ) {
      return;
    }
    clearAutosaveTimer();
    setIsRestoring(true);
    setSaveError(null);
    try {
      const response = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/revisions/${encodeURIComponent(revisionId)}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: versionRef.current }),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const isConflict = response.status === 409;
        setHasConflict(isConflict);
        throw new Error(body?.error?.message ?? "Restore failed");
      }
      const restored = body.data as DatabaseDraft;
      versionRef.current = restored.version;
      currentData.current = restored.data;
      savedSnapshot.current = serialize(restored.data);
      setDraftStatus(restored.status ?? "DRAFT");
      setLastUpdatedAt(restored.updatedAt ?? null);
      dirtyRef.current = false;
      setIsDirty(false);
      setHasConflict(false);
      removeLocalRecovery(activeDraftId);
      setLoadState({ status: "ready", data: restored.data });
      setEditorEpoch((value) => value + 1);
      setShowHistory(false);
      setMessage("Restored saved revision");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Restore failed.");
    } finally {
      setIsRestoring(false);
    }
  };

  if (loadState.status === "loading") {
    return (
      <main className="homyz-puck-message">
        <div>
          <p className="homyz-puck-eyebrow">Visual Page Builder</p>
          <h1>Loading draft…</h1>
          <p>Fetching your saved visual page draft from the database.</p>
        </div>
      </main>
    );
  }

  if (loadState.status === "recovery") {
    const { savedData, recoveredData } = loadState;
    return (
      <main className="homyz-puck-message" role="status">
        <div>
          <p className="homyz-puck-eyebrow">Unsaved session edits found</p>
          <h1>Restore unsaved changes?</h1>
          <p>
            This browser tab has unsaved edits from your previous editing session. The saved database draft is intact.
          </p>
          <div className="homyz-puck-message__actions">
            <button
              type="button"
              onClick={() => {
                currentData.current = recoveredData;
                dirtyRef.current = true;
                setIsDirty(true);
                setMessage("Recovered unsaved changes");
                setLoadState({ status: "ready", data: recoveredData });
              }}
            >
              Restore unsaved edits
            </button>
            <button
              type="button"
              className="homyz-puck-button--quiet"
              onClick={() => {
                removeLocalRecovery(draftId);
                currentData.current = savedData;
                dirtyRef.current = false;
                setIsDirty(false);
                setLoadState({ status: "ready", data: savedData });
              }}
            >
              Open saved draft
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (loadState.status === "missing" || loadState.status === "invalid" || loadState.status === "unavailable") {
    const unavailable = loadState.status === "unavailable";
    const eyebrow = unavailable ? "Database draft" : "Legacy test draft";
    const heading =
      loadState.status === "invalid"
        ? "Invalid draft data"
        : unavailable
          ? "Draft could not be loaded"
          : "Draft not found";
    const messageText =
      loadState.status === "missing"
        ? "This browser does not contain that legacy local test draft."
        : loadState.status === "invalid"
          ? "The saved draft data could not be validated. Existing saved content has not been overwritten."
          : loadState.reason;

    return (
      <main className="homyz-puck-message" role="status">
        <div>
          <p className="homyz-puck-eyebrow">{eyebrow}</p>
          <h1>{heading}</h1>
          <p>{messageText}</p>
          <div className="homyz-puck-message__actions">
            {unavailable && draftId ? (
              <button type="button" onClick={() => setReloadNonce((n) => n + 1)}>
                Retry
              </button>
            ) : (
              <button type="button" onClick={() => router.push("/admin/information/editor/new")}>
                Create new visual draft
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

  const formattedUpdated = formatUpdatedAt(lastUpdatedAt);
  const dotClass = hasConflict || saveError
    ? "homyz-puck-status-dot is-error"
    : isDirty
      ? "homyz-puck-status-dot is-dirty"
      : "homyz-puck-status-dot";

  return (
    <main className="homyz-puck-workspace">
      <div className="homyz-puck-workspace__bar">
        <div className="homyz-puck-workspace__nav">
          <button
            type="button"
            className="homyz-puck-back"
            onClick={handleBackToInformation}
            aria-label="Back to Pages"
          >
            ← <span>Pages</span>
          </button>
        </div>

        <div className="homyz-puck-workspace__status" aria-live="polite">
          <span className={dotClass} />
          <span className="homyz-puck-draft-badge">
            {activeLocale !== "en" ? `${activeLocale.toUpperCase()} · ${localeStatus.replace("_", " ")}` : draftStatus === "DRAFT" ? "English draft · Not published" : `English · ${draftStatus}`}
          </span>
          <span className="homyz-puck-status-text">
            {message || (activeDraftId ? (isLocalDraft ? "Local test draft" : "Saved in database") : "New visual draft")}
          </span>
          {formattedUpdated ? (
            <span className="homyz-puck-updated-at">· Updated {formattedUpdated}</span>
          ) : null}
        </div>

        <div className="homyz-puck-workspace__actions">
          {activeLocale !== "en" && activeDraftId && !isLocalDraft && (
            <div className="flex items-center gap-2" role="group" aria-label={`${activeLocale} translation workflow`}>
              {localeStatus === "MISSING" && <button type="button" disabled={localeBusy} onClick={() => void runLocaleAction("generate")}>{localeBusy ? "Translating…" : `Translate to ${activeLocale.toUpperCase()}`}</button>}
              {localeStatus === "DRAFT" && <button type="button" disabled={localeBusy} onClick={() => void runLocaleAction("submit_review")}>Send {activeLocale.toUpperCase()} to review</button>}
              {localeStatus === "NEEDS_REVIEW" && <button type="button" disabled={localeBusy} onClick={() => void runLocaleAction("request_changes")}>Request changes</button>}
              {localeStatus === "NEEDS_REVIEW" && hasPermission(session?.user, PERMISSIONS.CMS_PUBLISH) && <button type="button" disabled={localeBusy} onClick={() => void runLocaleAction("publish")}>Publish {activeLocale.toUpperCase()}</button>}
              {localeStatus === "PUBLISHED" && hasPermission(session?.user, PERMISSIONS.CMS_UNPUBLISH) && <button type="button" disabled={localeBusy} onClick={() => void runLocaleAction("unpublish")}>Unpublish {activeLocale.toUpperCase()}</button>}
            </div>
          )}
          <button type="button" className="homyz-puck-preview-button" onClick={handlePreview}>
            Save and preview
          </button>
          {isDirty ? (
            <button type="button" onClick={discardChanges}>
              Discard changes
            </button>
          ) : null}
          {activeLocale === "en" && activeDraftId && !isLocalDraft ? (
            <button type="button" disabled={isDuplicating} onClick={duplicateDraft}>
              {isDuplicating ? "Duplicating…" : "Duplicate"}
            </button>
          ) : null}
          {activeLocale === "en" && activeDraftId && !isLocalDraft ? (
            <button type="button" onClick={openHistory}>
              History
            </button>
          ) : null}
          {activeLocale === "en" && activeDraftId && !isLocalDraft ? (
            <button
              type="button"
              className="homyz-puck-publish-btn"
              onClick={() => {
                setDraftVersion(versionRef.current ?? 1);
                setShowLifecycle(true);
              }}
            >
              Publish
            </button>
          ) : null}
          <div className="homyz-puck-workspace__divider" aria-hidden="true" />
          <button
            type="button"
            className="homyz-puck-settings-button"
            onClick={handleOpenSettings}
            aria-label="Page settings"
            title="Page Settings"
          >
            ⚙️
          </button>
          <div className="homyz-puck-language-selector">
            <select
              value={activeLocale}
              onChange={(e) => void handleLocaleChange(e.target.value as SupportedLocale)}
              className="homyz-puck-language-select"
              aria-label="Page language"
              disabled={settingsLoading}
            >
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} {l.direction === "rtl" && "📖"}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {saveError ? (
        <div
          role="alert"
          className={`homyz-puck-alert ${hasConflict ? "is-conflict" : "is-error"}`}
        >
          <span>{saveError}</span>
          <div className="homyz-puck-alert__actions">
            {hasConflict && activeDraftId ? (
              <button type="button" onClick={() => void reloadLatestFromDatabase()}>
                Reload latest saved draft
              </button>
            ) : (
              <button type="button" onClick={() => void persistDraft(currentData.current, false).catch(() => {})}>
                Retry save
              </button>
            )}
            <button type="button" onClick={() => setSaveError(null)}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      {localeFallback && activeLocale !== "en" ? <p className="homyz-puck-notice" role="status">This page has no saved {activeLocale} Puck draft yet. English is shown as the starting point; saving creates only the {activeLocale} translation.</p> : null}

      {showHistory && activeDraftId && !isLocalDraft ? (
        <RevisionHistoryDrawer
          documentId={activeDraftId}
          version={draftVersion}
          isRestoring={isRestoring}
          onRestoreToDraft={(id) => void restoreRevision(id)}
          onRollbackPublish={handleRollbackPublish}
          onClose={() => setShowHistory(false)}
        />
      ) : null}


      {showLifecycle && activeDraftId && !isLocalDraft ? (
        <LifecyclePublishModal
          documentId={activeDraftId}
          version={draftVersion}
          onClose={() => setShowLifecycle(false)}
          onUpdated={handleLifecycleUpdated}
          onEnsureSaved={ensureSavedForLifecycle}
        />
      ) : null}

      {showSettings && activeDraftId && loadState.status === "ready" && (
        <PageSettingsPanel
          draftId={activeDraftId}
          documentId={activeDraftId}
          activeLocale={activeLocale}
          onLocaleChange={(locale) => void handleLocaleChange(locale)}
          isDirty={isDirty}
          initialSettings={activeLocale !== "en" ? { ...pageSettings, seoTitle: loadState.data.root.props?.seoTitle ?? "", metaDescription: loadState.data.root.props?.metaDescription ?? "", ogTitle: loadState.data.root.props?.ogTitle ?? "", ogDescription: loadState.data.root.props?.ogDescription ?? "" } : pageSettings}
          initialRootProps={loadState.data.root.props ?? { title: "Untitled page", description: "", background: "white" }}
          onSettingsChange={handleSettingsChange}
          onRootPropsChange={handleRootPropsChange}
          onSave={handleSettingsSave}
          onClose={handleCloseSettings}
        />
      )}

      <PuckEditorBoundary key={`${draftId ?? "new"}-${editorEpoch}`}>
        <div className="homyz-puck-editor" ref={editorHostRef}>
          <CmsResolutionProvider value={{ mode: "admin", sources: {} }}>
          <GlobalSectionResolutionProvider
            value={{
              mode: "admin_preview",
              sections: {},
              config: pageBuilderConfig,
              onViewUsage: (gid) => setUsageModalId(gid),
              onDetach: async (nodeId, globalSectionId) => {
                if (!activeDraftId || isLocalDraft) return;
                if (!window.confirm("Detach this global section into an independent local copy on this page?")) return;
                try {
                  const res = await fetch("/api/v1/admin/information/reusable/from-page", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      mode: "detach_global",
                      documentId: activeDraftId,
                      nodeId,
                      globalSectionId,
                      expectedVersion: versionRef.current ?? undefined,
                    }),
                  });
                  const body = await res.json().catch(() => null);
                  if (!res.ok) throw new Error(body?.error?.message || "Detach failed");
                  versionRef.current = body.data.version;
                  setDraftVersion(body.data.version);
                  currentData.current = body.data.data;
                  savedSnapshot.current = serialize(body.data.data);
                  setLoadState({ status: "ready", data: body.data.data });
                  setEditorEpoch((n) => n + 1);
                  setMessage("Detached global section into an independent copy");
                } catch (err) {
                  setSaveError(err instanceof Error ? err.message : "Could not detach global section");
                }
              },
            }}
          >
            <Puck
              config={pageBuilderConfig}
              data={loadState.data}
              onChange={handleChange}
              onPublish={handlePublish}
              headerTitle={loadState.data.root.props?.title || "Homyz page"}
              headerPath={activeDraftId ? `pages/${activeDraftId}` : "pages/new"}
              dictionary={{ "header-publish": "Save draft" }}
              overrides={{
                drawer: ({ children }) => (
                  <ReusableSidebarDrawer>
                    {children}
                  </ReusableSidebarDrawer>
                ),
              }}
              viewports={[
                { width: "100%", label: "Desktop", icon: "Monitor" },
                { width: 768, label: "Tablet", icon: "Tablet" },
                { width: 390, label: "Mobile", icon: "Smartphone" },
              ]}
              iframe={{ enabled: true, waitForStyles: true, syncHostStyles: true }}
              height="100%"
            />
          </GlobalSectionResolutionProvider>
          </CmsResolutionProvider>
        </div>
      </PuckEditorBoundary>
    </main>
  );
}
