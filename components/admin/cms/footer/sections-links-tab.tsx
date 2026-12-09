"use client";

import React, { useMemo, useState } from "react";
import {
  DEFAULT_FOOTER_CONFIG,
  isSafeFooterDestination,
  normalizeFooterDestination,
  type FooterAuthVisibility,
  type FooterColumnPayload,
  type FooterConfigPayload,
  type FooterLinkPayload,
  type FooterLinkType,
  type FooterPlacement,
} from "@/lib/cms/footer-config";
import {
  ACTION_KEY_OPTIONS,
  LINK_TYPE_OPTIONS,
  reorderList,
  type ConfirmState,
  type FooterLinkTargets,
} from "./types";
import { SearchablePageSelector } from "./route-picker-popover";

const DEFAULT_COLUMN_IDS = new Set(["col-support", "col-hosting", "col-homyz"]);

export function SectionsLinksTab({
  payload,
  canEdit,
  linkTargets,
  onChange,
  onRequestConfirm,
}: {
  payload: FooterConfigPayload;
  canEdit: boolean;
  linkTargets: FooterLinkTargets;
  onChange: (next: FooterConfigPayload) => void;
  onRequestConfirm: (confirm: ConfirmState) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [dragColIndex, setDragColIndex] = useState<number | null>(null);
  const [dragLink, setDragLink] = useState<{ colIdx: number; linkIdx: number } | null>(null);

  const columns = useMemo(() => payload.columns || [], [payload.columns]);

  const updateColumns = (nextColumns: FooterColumnPayload[]) => {
    const normalized = nextColumns.map((col, idx) => ({
      ...col,
      displayOrder: idx + 1,
      links: (col.links || []).map((lnk, lIdx) => ({
        ...lnk,
        displayOrder: lIdx + 1,
      })),
    }));
    onChange({ ...payload, columns: normalized });
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    columns.forEach((c, idx) => {
      next[c.id || `col-${idx}`] = collapsed;
    });
    setCollapsedIds(next);
  };

  const addSection = () => {
    const id = `col-${Date.now()}`;
    updateColumns([
      ...columns,
      {
        id,
        title: "New Section",
        internalName: `section_${columns.length + 1}`,
        displayOrder: columns.length + 1,
        enabled: true,
        placement: "ALL",
        authVisibility: "ALL",
        links: [],
      },
    ]);
  };

  const duplicateSection = (colIdx: number) => {
    const src = columns[colIdx];
    const cloned: FooterColumnPayload = {
      ...src,
      id: `col-${Date.now()}`,
      title: `${src.title} (Copy)`,
      internalName: `${src.internalName || src.title}_copy`.toLowerCase().replace(/\s+/g, "_"),
      links: (src.links || []).map((l, i) => ({
        ...l,
        id: `lnk-${Date.now()}-${i}`,
      })),
    };
    const next = [...columns];
    next.splice(colIdx + 1, 0, cloned);
    updateColumns(next);
  };

  const updateSection = (colIdx: number, patch: Partial<FooterColumnPayload>) => {
    const next = columns.map((c, idx) => (idx === colIdx ? { ...c, ...patch } : c));
    updateColumns(next);
  };

  const deleteSection = (colIdx: number) => {
    const col = columns[colIdx];
    onRequestConfirm({
      title: `Delete section "${col.title}"?`,
      description:
        "All links inside this section will be removed from the draft configuration. You can discard draft or restore defaults anytime before publishing.",
      confirmLabel: "Delete section",
      tone: "danger",
      onConfirm: () => {
        updateColumns(columns.filter((_, idx) => idx !== colIdx));
      },
    });
  };

  const moveSection = (colIdx: number, targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= columns.length) return;
    updateColumns(reorderList(columns, colIdx, targetIdx));
  };

  const addLink = (colIdx: number) => {
    const next = [...columns];
    const col = next[colIdx];
    const newLink: FooterLinkPayload = {
      id: `lnk-${Date.now()}`,
      label: "New Link",
      href: "/help",
      linkType: "INTERNAL",
      openInNewTab: false,
      enabled: true,
      displayOrder: (col.links?.length || 0) + 1,
      authVisibility: "ALL",
    };
    next[colIdx] = { ...col, links: [...(col.links || []), newLink] };
    updateColumns(next);
  };

  const duplicateLink = (colIdx: number, linkIdx: number) => {
    const next = [...columns];
    const links = [...(next[colIdx].links || [])];
    const src = links[linkIdx];
    links.splice(linkIdx + 1, 0, {
      ...src,
      id: `lnk-${Date.now()}`,
      label: `${src.label} (Copy)`,
    });
    next[colIdx] = { ...next[colIdx], links };
    updateColumns(next);
  };

  const updateLink = (colIdx: number, linkIdx: number, patch: Partial<FooterLinkPayload>) => {
    const next = [...columns];
    const links = (next[colIdx].links || []).map((l, idx) =>
      idx === linkIdx ? { ...l, ...patch } : l
    );
    next[colIdx] = { ...next[colIdx], links };
    updateColumns(next);
  };

  const deleteLink = (colIdx: number, linkIdx: number) => {
    const lnk = columns[colIdx].links[linkIdx];
    onRequestConfirm({
      title: `Remove link "${lnk.label}"?`,
      description: `Remove "${lnk.label}" (${lnk.href}) from the "${columns[colIdx].title}" section.`,
      confirmLabel: "Remove link",
      tone: "danger",
      onConfirm: () => {
        const next = [...columns];
        next[colIdx] = {
          ...next[colIdx],
          links: (next[colIdx].links || []).filter((_, idx) => idx !== linkIdx),
        };
        updateColumns(next);
      },
    });
  };

  const moveLink = (colIdx: number, linkIdx: number, targetIdx: number) => {
    const links = columns[colIdx].links || [];
    if (targetIdx < 0 || targetIdx >= links.length) return;
    const next = [...columns];
    next[colIdx] = { ...next[colIdx], links: reorderList(links, linkIdx, targetIdx) };
    updateColumns(next);
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredColumns = useMemo(() => {
    if (!normalizedSearch) {
      return columns.map((col, idx) => ({ col, colIdx: idx }));
    }
    return columns
      .map((col, idx) => ({ col, colIdx: idx }))
      .filter(({ col }) => {
        const matchCol =
          col.title.toLowerCase().includes(normalizedSearch) ||
          (col.internalName || "").toLowerCase().includes(normalizedSearch);
        const matchLinks = (col.links || []).some(
          (l) =>
            l.label.toLowerCase().includes(normalizedSearch) ||
            l.href.toLowerCase().includes(normalizedSearch)
        );
        return matchCol || matchLinks;
      });
  }, [columns, normalizedSearch]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="p-4 bg-white border border-zinc-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter sections or links by title, label, or URL..."
            className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl bg-zinc-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-900/10"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2 text-xs text-zinc-400 hover:text-zinc-700"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => expandAll(false)}
            className="px-2.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={() => expandAll(true)}
            className="px-2.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
          >
            Collapse All
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() =>
                  onRequestConfirm({
                    title: "Restore Default Sections & Links?",
                    description:
                      "This will reset all footer sections and column links back to the original Support, Hosting, and Homyz defaults in your draft.",
                    confirmLabel: "Restore Default Sections",
                    onConfirm: () => {
                      updateColumns(
                        JSON.parse(JSON.stringify(DEFAULT_FOOTER_CONFIG.columns))
                      );
                    },
                  })
                }
                className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
              >
                Restore Default Sections
              </button>
              <button
                type="button"
                onClick={addSection}
                className="px-3.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition"
              >
                + Add Section
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sections List */}
      {filteredColumns.length === 0 ? (
        <div className="p-10 bg-white border border-dashed border-zinc-300 rounded-2xl text-center space-y-3">
          <p className="text-sm font-medium text-zinc-800">
            {columns.length === 0
              ? "No footer sections configured yet"
              : "No sections match your search"}
          </p>
          <p className="text-xs text-zinc-500">
            {columns.length === 0
              ? "Create your first section or restore the original Homyz sections."
              : "Try clearing the search query to view all footer sections."}
          </p>
          {canEdit && columns.length === 0 && (
            <button
              type="button"
              onClick={addSection}
              className="px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-xl"
            >
              + Add Section
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredColumns.map(({ col, colIdx }) => {
            const colKey = col.id || `col-${colIdx}`;
            const isCollapsed = !!collapsedIds[colKey];
            const isDefaultSection = !!(col.id && DEFAULT_COLUMN_IDS.has(col.id));
            const matchingLinks = (col.links || [])
              .map((lnk, lIdx) => ({ lnk, lIdx }))
              .filter(({ lnk }) => {
                if (!normalizedSearch) return true;
                return (
                  lnk.label.toLowerCase().includes(normalizedSearch) ||
                  lnk.href.toLowerCase().includes(normalizedSearch) ||
                  col.title.toLowerCase().includes(normalizedSearch)
                );
              });

            return (
              <div
                key={colKey}
                draggable={canEdit && !normalizedSearch}
                onDragStart={() => setDragColIndex(colIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragColIndex !== null && dragColIndex !== colIdx) {
                    moveSection(dragColIndex, colIdx);
                  }
                  setDragColIndex(null);
                }}
                className="bg-white border border-zinc-200 rounded-2xl shadow-xs overflow-visible transition"
              >
                {/* Section Header */}
                <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 rounded-t-2xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                    {canEdit && !normalizedSearch && (
                      <span
                        title="Drag to reorder section"
                        className="cursor-grab text-zinc-400 hover:text-zinc-700 select-none px-1"
                      >
                        ⋮⋮
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleCollapse(colKey)}
                      className="px-2 py-1 text-xs rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100"
                      aria-label={isCollapsed ? "Expand section" : "Collapse section"}
                    >
                      {isCollapsed ? "▶" : "▼"}
                    </button>

                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={col.title}
                        onChange={(e) => updateSection(colIdx, { title: e.target.value })}
                        placeholder="Section heading"
                        className="px-2.5 py-1.5 text-sm font-medium border border-zinc-200 rounded-lg bg-white text-zinc-900 w-44 disabled:bg-zinc-100"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={col.internalName || ""}
                        onChange={(e) => updateSection(colIdx, { internalName: e.target.value })}
                        placeholder="Internal key"
                        className="px-2.5 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-600 w-32 disabled:bg-zinc-100"
                      />
                      <select
                        disabled={!canEdit}
                        value={col.placement || "ALL"}
                        onChange={(e) =>
                          updateSection(colIdx, {
                            placement: e.target.value as FooterPlacement,
                          })
                        }
                        className="px-2 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-700"
                      >
                        <option value="ALL">Client & Host</option>
                        <option value="CLIENT">Client only</option>
                        <option value="HOST">Host only</option>
                      </select>
                      <select
                        disabled={!canEdit}
                        value={col.authVisibility || "ALL"}
                        onChange={(e) =>
                          updateSection(colIdx, {
                            authVisibility: e.target.value as FooterAuthVisibility,
                          })
                        }
                        className="px-2 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-700"
                      >
                        <option value="ALL">All visitors</option>
                        <option value="GUEST">Guests only</option>
                        <option value="AUTHENTICATED">Signed-in users</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                      {(col.links || []).length} links
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer px-2 py-1 rounded-lg border border-zinc-200 bg-white">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={col.enabled !== false}
                        onChange={(e) => updateSection(colIdx, { enabled: e.target.checked })}
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      Visible
                    </label>

                    {canEdit && (
                      <>
                        <button
                          type="button"
                          disabled={colIdx === 0}
                          onClick={() => moveSection(colIdx, colIdx - 1)}
                          className="p-1.5 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                          title="Move section up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={colIdx === columns.length - 1}
                          onClick={() => moveSection(colIdx, colIdx + 1)}
                          className="p-1.5 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                          title="Move section down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateSection(colIdx)}
                          className="px-2.5 py-1 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-700 hover:bg-zinc-100"
                        >
                          Duplicate
                        </button>
                        {!isDefaultSection ? (
                          <button
                            type="button"
                            onClick={() => deleteSection(colIdx)}
                            className="px-2.5 py-1 text-xs border border-rose-200 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                          >
                            Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => deleteSection(colIdx)}
                            className="px-2.5 py-1 text-xs border border-zinc-200 rounded-lg bg-white text-zinc-500 hover:bg-rose-50 hover:text-rose-700"
                            title="Delete section"
                          >
                            Remove
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addLink(colIdx)}
                          className="px-2.5 py-1 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
                        >
                          + Add Link
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Section Body */}
                {!isCollapsed && (
                  <div className="p-4 space-y-2.5">
                    {!col.title.trim() && (
                      <div className="text-xs text-rose-600 px-2">
                        Section heading cannot be empty.
                      </div>
                    )}

                    {matchingLinks.length === 0 ? (
                      <div className="p-4 text-center text-xs text-zinc-500 bg-zinc-50 rounded-xl border border-dashed border-zinc-200">
                        No links in this section yet. Click &ldquo;+ Add Link&rdquo; to add one.
                      </div>
                    ) : (
                      matchingLinks.map(({ lnk, lIdx }) => {
                        const linkType = (lnk.linkType || "INTERNAL") as FooterLinkType;
                        const normalizedDest = normalizeFooterDestination(lnk.href, linkType);
                        const isDestValid =
                          Boolean(lnk.label.trim()) &&
                          isSafeFooterDestination(normalizedDest, linkType);

                        return (
                          <div
                            key={lnk.id || `lnk-${colIdx}-${lIdx}`}
                            draggable={canEdit && !normalizedSearch}
                            onDragStart={() => setDragLink({ colIdx, linkIdx: lIdx })}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (
                                dragLink &&
                                dragLink.colIdx === colIdx &&
                                dragLink.linkIdx !== lIdx
                              ) {
                                moveLink(colIdx, dragLink.linkIdx, lIdx);
                              }
                              setDragLink(null);
                            }}
                            className={`p-3 rounded-xl border text-xs space-y-2 ${
                              isDestValid
                                ? "bg-zinc-50/70 border-zinc-200"
                                : "bg-rose-50/40 border-rose-300"
                            }`}
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                              {/* Label */}
                              <div className="lg:col-span-3 flex items-center gap-1.5">
                                {canEdit && !normalizedSearch && (
                                  <span
                                    title="Drag link"
                                    className="cursor-grab text-zinc-400 select-none"
                                  >
                                    ⋮⋮
                                  </span>
                                )}
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={lnk.label}
                                  onChange={(e) =>
                                    updateLink(colIdx, lIdx, { label: e.target.value })
                                  }
                                  placeholder="Display label"
                                  className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-medium text-zinc-900 disabled:bg-zinc-100"
                                />
                              </div>

                              {/* Link Type */}
                              <div className="lg:col-span-2">
                                <select
                                  disabled={!canEdit}
                                  value={linkType}
                                  onChange={(e) => {
                                    const nextType = e.target.value as FooterLinkType;
                                    const patch: Partial<FooterLinkPayload> = {
                                      linkType: nextType,
                                    };
                                    if (nextType === "ACTION") {
                                      patch.actionKey = "open_cookie_preferences";
                                      patch.href = "#action-open_cookie_preferences";
                                    } else if (nextType === "EXTERNAL" && lnk.href.startsWith("/")) {
                                      patch.href = "https://";
                                      patch.openInNewTab = true;
                                    }
                                    updateLink(colIdx, lIdx, patch);
                                  }}
                                  className="w-full px-2 py-1.5 border border-zinc-200 rounded-lg bg-white text-zinc-700"
                                >
                                  {LINK_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Destination or Picker */}
                              <div className="lg:col-span-4">
                                {(linkType === "INTERNAL" || linkType === "CMS_PAGE") && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    <SearchablePageSelector
                                      linkType={linkType}
                                      currentHref={lnk.href}
                                      linkTargets={linkTargets}
                                      disabled={!canEdit}
                                      onSelect={(sel) =>
                                        updateLink(colIdx, lIdx, {
                                          href: sel.href,
                                          targetPageSlug: sel.targetPageSlug,
                                        })
                                      }
                                    />
                                    <input
                                      type="text"
                                      disabled={!canEdit}
                                      value={lnk.href}
                                      onChange={(e) =>
                                        updateLink(colIdx, lIdx, { href: e.target.value })
                                      }
                                      placeholder="/route-path"
                                      className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-mono text-zinc-800 disabled:bg-zinc-100"
                                    />
                                  </div>
                                )}

                                {linkType === "ACTION" && (
                                  <select
                                    disabled={!canEdit}
                                    value={lnk.actionKey || "open_cookie_preferences"}
                                    onChange={(e) =>
                                      updateLink(colIdx, lIdx, {
                                        actionKey: e.target.value as FooterLinkPayload["actionKey"],
                                        href: `#action-${e.target.value}`,
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white text-zinc-700"
                                  >
                                    {ACTION_KEY_OPTIONS.map((a) => (
                                      <option key={a.value} value={a.value}>
                                        {a.label}
                                      </option>
                                    ))}
                                  </select>
                                )}

                                {(linkType === "EXTERNAL" ||
                                  linkType === "EMAIL" ||
                                  linkType === "PHONE") && (
                                  <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={lnk.href}
                                    onChange={(e) =>
                                      updateLink(colIdx, lIdx, {
                                        href: e.target.value,
                                        targetPageSlug: undefined,
                                      })
                                    }
                                    placeholder={
                                      LINK_TYPE_OPTIONS.find((o) => o.value === linkType)
                                        ?.placeholder || ""
                                    }
                                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-mono text-zinc-800 disabled:bg-zinc-100"
                                  />
                                )}
                              </div>

                              {/* Controls */}
                              <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-1.5">
                                <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!canEdit || linkType === "ACTION"}
                                    checked={!!lnk.openInNewTab}
                                    onChange={(e) =>
                                      updateLink(colIdx, lIdx, { openInNewTab: e.target.checked })
                                    }
                                    className="rounded border-zinc-300 text-zinc-900"
                                  />
                                  New Tab
                                </label>

                                <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!canEdit}
                                    checked={lnk.enabled !== false}
                                    onChange={(e) =>
                                      updateLink(colIdx, lIdx, { enabled: e.target.checked })
                                    }
                                    className="rounded border-zinc-300 text-zinc-900"
                                  />
                                  Active
                                </label>

                                {canEdit && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={lIdx === 0}
                                      onClick={() => moveLink(colIdx, lIdx, lIdx - 1)}
                                      className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                                      title="Move link up"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={lIdx === (col.links || []).length - 1}
                                      onClick={() => moveLink(colIdx, lIdx, lIdx + 1)}
                                      className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                                      title="Move link down"
                                    >
                                      ↓
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => duplicateLink(colIdx, lIdx)}
                                      className="px-1.5 py-1 border border-zinc-200 rounded bg-white text-zinc-600 hover:bg-zinc-100"
                                      title="Duplicate link"
                                    >
                                      Copy
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteLink(colIdx, lIdx)}
                                      className="p-1 text-rose-600 hover:bg-rose-100 rounded"
                                      title="Delete link"
                                    >
                                      🗑
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Secondary Row: Auth rule & badge + inline validation */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200/70">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600">
                                <span>Audience:</span>
                                <select
                                  disabled={!canEdit}
                                  value={lnk.authVisibility || "ALL"}
                                  onChange={(e) =>
                                    updateLink(colIdx, lIdx, {
                                      authVisibility: e.target.value as FooterAuthVisibility,
                                    })
                                  }
                                  className="px-2 py-0.5 border border-zinc-200 rounded bg-white text-zinc-700"
                                >
                                  <option value="ALL">All visitors</option>
                                  <option value="GUEST">Guests only</option>
                                  <option value="AUTHENTICATED">Signed-in users</option>
                                </select>
                                <span>Badge:</span>
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={lnk.badge || ""}
                                  onChange={(e) =>
                                    updateLink(colIdx, lIdx, { badge: e.target.value })
                                  }
                                  placeholder="Optional (e.g. New)"
                                  className="px-2 py-0.5 border border-zinc-200 rounded bg-white w-28"
                                />
                              </div>

                              {!isDestValid && (
                                <span className="text-[11px] text-rose-600 font-medium">
                                  Enter a valid, safe label and destination ({linkType}). Unsafe protocols are blocked.
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

