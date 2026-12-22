"use client";

import { Puck } from "@puckeditor/core";
import { useRouter } from "next/navigation";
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
import { PuckEditorBoundary } from "./puck-editor-boundary";
import { SearchableComponentDrawer } from "./searchable-drawer";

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

type RevisionItem = {
  id: string;
  revisionNumber: number;
  action?: string;
  createdAt: string;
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
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [activeDraftId, setActiveDraftId] = useState(draftId);
  const [isLocalDraft, setIsLocalDraft] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string>("DRAFT");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [revisions, setRevisions] = useState<RevisionItem[] | null>(null);
  const [saveEpoch, setSaveEpoch] = useState(0);
  const [editorEpoch, setEditorEpoch] = useState(0);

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
    [activeDraftId, clearAutosaveTimer, router, templateId],
  );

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

  const handleBackToDrafts = () => {
    if (!confirmLeave()) return;
    clearAutosaveTimer();
    router.push("/admin/information/editor");
  };

  const handleBackToInformation = () => {
    if (!confirmLeave()) return;
    clearAutosaveTimer();
    router.push("/admin/information");
  };

  const handlePreview = async () => {
    try {
      const id = await persistDraft(currentData.current, true);
      router.push(`/admin/information/editor/${id}/preview`);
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

  const openHistory = async () => {
    if (!activeDraftId || localMode.current) return;
    setSaveError(null);
    try {
      const response = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(activeDraftId)}/revisions`,
        { cache: "no-store" },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? "Could not load revision history");
      setRevisions(Array.isArray(body?.data) ? body.data : []);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not load revision history.");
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
      setRevisions(null);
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
            onClick={handleBackToDrafts}
            aria-label="Back to Visual Page Builder drafts"
          >
            ← <span>Drafts</span>
          </button>
          <button
            type="button"
            className="homyz-puck-back homyz-puck-back--secondary"
            onClick={handleBackToInformation}
            aria-label="Back to Information Management"
          >
            Information
          </button>
        </div>

        <div className="homyz-puck-workspace__status" aria-live="polite">
          <span className={dotClass} />
          <span className="homyz-puck-draft-badge">
            {draftStatus === "DRAFT" ? "Draft · Not published" : draftStatus}
          </span>
          <span className="homyz-puck-status-text">
            {message || (activeDraftId ? (isLocalDraft ? "Local test draft" : "Saved in database") : "New visual draft")}
          </span>
          {formattedUpdated ? (
            <span className="homyz-puck-updated-at">· Updated {formattedUpdated}</span>
          ) : null}
        </div>

        <div className="homyz-puck-workspace__actions">
          <button type="button" className="homyz-puck-preview-button" onClick={handlePreview}>
            Save and preview
          </button>
          {isDirty ? (
            <button type="button" onClick={discardChanges}>
              Discard changes
            </button>
          ) : null}
          {activeDraftId && !isLocalDraft ? (
            <button type="button" disabled={isDuplicating} onClick={duplicateDraft}>
              {isDuplicating ? "Duplicating…" : "Duplicate"}
            </button>
          ) : null}
          {activeDraftId && !isLocalDraft ? (
            <button type="button" onClick={openHistory}>
              History
            </button>
          ) : null}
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

      {revisions ? (
        <div className="homyz-puck-history" role="dialog" aria-label="Revision history">
          <button type="button" onClick={() => setRevisions(null)}>
            Close
          </button>
          <h2>Revision history</h2>
          {revisions.length === 0 ? (
            <p>No manual save checkpoints yet. Click Save draft to create revision 1.</p>
          ) : (
            revisions.map((revision) => (
              <div key={revision.id}>
                <span>
                  Revision {revision.revisionNumber} ({revision.action === "RESTORE" ? "Restored" : "Saved"}) ·{" "}
                  {new Date(revision.createdAt).toLocaleString()}
                </span>
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => void restoreRevision(revision.id)}
                >
                  {isRestoring ? "Restoring…" : "Restore"}
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}

      <PuckEditorBoundary key={`${draftId ?? "new"}-${editorEpoch}`}>
        <div className="homyz-puck-editor">
          <Puck
            config={pageBuilderConfig}
            data={loadState.data}
            onChange={handleChange}
            onPublish={handlePublish}
            headerTitle="Homyz page draft"
            headerPath={activeDraftId ? `draft/${activeDraftId}` : "draft/new"}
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
