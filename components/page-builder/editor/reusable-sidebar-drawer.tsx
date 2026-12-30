"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createUsePuck } from "@puckeditor/core";
import { SearchableComponentDrawer } from "./searchable-drawer";
import { cloneNodesWithNewIds, type PuckNode } from "@/lib/page-builder/reusable-utils";

type ReusableCard = {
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
  thumbnailUrl: string | null;
};

type Tab = "components" | "saved" | "global";
const usePagePuck = createUsePuck();

export function ReusableSidebarDrawer({
  children,
  onAfterInsertGlobal,
  onOpenUsage,
}: {
  children: ReactNode;
  onAfterInsertGlobal?: (globalSectionId: string) => void;
  onOpenUsage?: (globalSectionId: string) => void;
}) {
  const appState = usePagePuck((state) => state.appState);
  const dispatch = usePagePuck((state) => state.dispatch);
  const [tab, setTab] = useState<Tab>("components");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ReusableCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    if (tab === "components") return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const kind = tab === "saved" ? "SAVED_SECTION" : "GLOBAL_SECTION";
        const sp = new URLSearchParams({
          kind,
          page: String(page),
          limit: "10",
          ...(query.trim() ? { q: query.trim() } : {}),
        });
        const res = await fetch(`/api/v1/admin/information/reusable?${sp.toString()}`, {
          cache: "no-store",
          signal: ctrl.signal,
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error?.message || `Load failed (${res.status})`);
        if (!ctrl.signal.aborted) {
          setItems(Array.isArray(body?.data?.items) ? body.data.items : []);
          setTotalPages(body?.data?.totalPages ?? 1);
        }
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load library items.");
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [tab, query, page]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const insertSavedSection = async (card: ReusableCard) => {
    setBusyId(card.id);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(card.id)}`, {
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Failed to load saved section.");
      const rawNodes = (body?.data?.workingData?.content ?? []) as PuckNode[];
      const cloned = cloneNodesWithNewIds(rawNodes, "saved");
      if (cloned.length === 0) {
        showToast("Section has no blocks to insert.");
        return;
      }
      const nextContent = [...(appState.data.content ?? []), ...cloned];
      dispatch({
        type: "setData",
        data: { ...appState.data, content: nextContent },
      });
      showToast(`Inserted copy of "${card.title}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Insert failed.");
    } finally {
      setBusyId(null);
    }
  };

  const insertGlobalSection = (card: ReusableCard) => {
    const suffix = globalThis.crypto.randomUUID().slice(0, 6);
    const id = `global-section-${card.id.slice(-6)}-${suffix}`;
    const node = {
      type: "GlobalSection",
      props: {
        id,
        globalSectionId: card.id,
        label: card.title,
        showSyncBadge: true,
      },
    } as PuckNode;
    dispatch({
      type: "setData",
      data: {
        ...appState.data,
        content: [...(appState.data.content ?? []), node],
      },
    });
    onAfterInsertGlobal?.(card.id);
    showToast(`Linked global section "${card.title}"`);
  };

  return (
    <div className="hpb-reusable-sidebar">
      <div className="hpb-reusable-tabs" role="tablist" aria-label="Editor library">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "components"}
          className={tab === "components" ? "is-active" : ""}
          onClick={() => setTab("components")}
        >
          Blocks
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "saved"}
          className={tab === "saved" ? "is-active" : ""}
          onClick={() => {
            setTab("saved");
            setPage(1);
          }}
        >
          Saved
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "global"}
          className={tab === "global" ? "is-active" : ""}
          onClick={() => {
            setTab("global");
            setPage(1);
          }}
        >
          Global
        </button>
      </div>

      {toast && <div className="hpb-reusable-toast">{toast}</div>}

      {tab === "components" ? (
        <SearchableComponentDrawer>{children}</SearchableComponentDrawer>
      ) : (
        <div className="hpb-reusable-lib">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={tab === "saved" ? "Search saved sections…" : "Search global sections…"}
            className="hpb-reusable-lib__search"
          />
          <p className="hpb-reusable-lib__hint">
            {tab === "saved"
              ? "Independent copies with fresh IDs — editing won't affect the original."
              : "Synchronized references — published updates sync across all linked pages."}
          </p>

          {error && <p className="hpb-reusable-lib__error">{error}</p>}

          {loading ? (
            <div className="hpb-reusable-lib__skeleton">
              <div />
              <div />
              <div />
            </div>
          ) : items.length === 0 ? (
            <p className="hpb-reusable-lib__empty">
              {query.trim() ? `No matches for "${query.trim()}".` : `No ${tab === "saved" ? "saved" : "global"} sections yet.`}
            </p>
          ) : (
            <ul className="hpb-reusable-lib__list">
              {items.map((card) => (
                <li key={card.id} className="hpb-reusable-lib__card">
                  <div className="hpb-reusable-lib__card-head">
                    <strong>{card.title}</strong>
                    <span className={`hpb-reusable-badge is-${card.status.toLowerCase()}`}>
                      {card.status === "PUBLISHED" ? "Live" : card.status}
                    </span>
                  </div>
                  {card.description && <p className="hpb-reusable-lib__desc">{card.description}</p>}
                  <div className="hpb-reusable-lib__meta">
                    <span>{card.category}</span>
                    {tab === "global" && <span>· {card.usageCount} ref(s)</span>}
                  </div>
                  <div className="hpb-reusable-lib__actions">
                    <button
                      type="button"
                      className="is-primary"
                      disabled={busyId === card.id}
                      onClick={() => (tab === "saved" ? void insertSavedSection(card) : insertGlobalSection(card))}
                    >
                      {busyId === card.id ? "Inserting…" : tab === "saved" ? "+ Insert copy" : "+ Link global"}
                    </button>
                    {tab === "global" && (
                      <>
                        <a href={`/admin/information/reusable/${encodeURIComponent(card.id)}`}>Edit</a>
                        {onOpenUsage && (
                          <button type="button" onClick={() => onOpenUsage(card.id)}>Usage</button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 && (
            <div className="hpb-reusable-lib__pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
              <span>{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          )}

          <div className="hpb-reusable-lib__footer">
            <a href={`/admin/information/reusable?kind=${tab === "saved" ? "SAVED_SECTION" : "GLOBAL_SECTION"}`}>
              Manage all {tab === "saved" ? "Saved" : "Global"} Sections →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
