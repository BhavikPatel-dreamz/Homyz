"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";

type PageRow = {
  id: string;
  slug: string;
  title: string;
  kind: string;
  audience: string;
  status: string;
  approvalStatus: string;
  sourceDocumentNumber: string | null;
  updatedAt: string;
  hasPuckLayout: boolean;
  hasUnpublishedChanges: boolean;
  locales: string[];
  editorHref: string;
  previewHref: string;
  publicHref: string | null;
  enStatus: string;
  arStatus: string;
};

type TemplateOption = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function contentTypeLabel(row: PageRow): string {
  if (row.hasPuckLayout) return "Visual page";
  if (row.kind === "POLICY") return "Policy";
  if (row.kind === "LANDING") return "Landing";
  return "Article";
}

function statusPill(status: string): { label: string; className: string } {
  if (status === "MISSING") return { label: "Missing", className: "bg-zinc-100 text-zinc-600 border-zinc-200" };
  if (status === "NEEDS_REVIEW") return { label: "Needs review", className: "bg-sky-50 text-sky-800 border-sky-200" };
  if (status === "PUBLISHED") return { label: "Published", className: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  if (status === "IN_REVIEW") return { label: "In review", className: "bg-sky-50 text-sky-800 border-sky-200" };
  if (status === "ARCHIVED") return { label: "Archived", className: "bg-zinc-100 text-zinc-600 border-zinc-200" };
  return { label: "Draft", className: "bg-amber-50 text-amber-800 border-amber-200" };
}

export function PagesManagementClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPreview = hasPermission(user, PERMISSIONS.CMS_PREVIEW);
  const canCreate = hasPermission(user, PERMISSIONS.CMS_CREATE) && canEdit;
  const canArchive = hasPermission(user, PERMISSIONS.CMS_UNPUBLISH);
  const canDelete = hasPermission(user, PERMISSIONS.CMS_MANAGE);

  const [items, setItems] = useState<PageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sort, setSort] = useState("updated_desc");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<{ row: PageRow; top: number; left: number } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  // Add New Page modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("blank");
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const loadPages = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({
        page: String(page),
        limit: "20",
        type: typeFilter,
        status: statusFilter,
        sort,
        ...(query.trim() ? { q: query.trim() } : {}),
      });
      const res = await fetch(`/api/v1/admin/information/pages?${sp.toString()}`, {
        cache: "no-store",
        signal,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || `Failed to load pages (${res.status})`);
      if (!signal?.aborted) {
        setItems(Array.isArray(body?.data?.items) ? body.data.items : []);
        setTotal(body?.data?.total ?? 0);
        setTotalPages(body?.data?.totalPages ?? 1);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : "Could not load pages.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, typeFilter, statusFilter, sort, query]);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => void loadPages(ctrl.signal), 180);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [loadPages]);

  const openAddModal = () => {
    setShowAddModal(true);
    setNewTitle("");
    setSelectedTemplateId("blank");
    setTemplatesLoading(true);
    fetch("/api/v1/admin/information/reusable?kind=PAGE_TEMPLATE&status=PUBLISHED&limit=24", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        setTemplates(Array.isArray(body?.data?.items) ? body.data.items : []);
      })
      .catch(() => {
        setTemplates([]);
      })
      .finally(() => setTemplatesLoading(false));
  };

  const handleCreatePage = async () => {
    if (creating) return;
    const title = newTitle.trim() || "Untitled page";
    setCreating(true);
    setError(null);
    try {
      if (selectedTemplateId !== "blank") {
        const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(selectedTemplateId)}/actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "instantiate", title }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error?.message || "Could not create page from template.");
        router.push(`/admin/information/editor/${body.data.documentId}`);
        return;
      }

      const res = await fetch("/api/v1/admin/information/page-layouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          templateId: "blank",
          checkpoint: true,
          data: {
            root: { props: { title, description: "", background: "white", showPageIntro: false } },
            content: [],
          },
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not create blank page.");
      router.push(`/admin/information/editor/${body.data.documentId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create page.");
      setCreating(false);
    }
  };

  const handleDuplicate = async (row: PageRow) => {
    setOpenMenu(null);
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const endpoint = row.hasPuckLayout
        ? `/api/v1/admin/information/page-layouts/${encodeURIComponent(row.id)}/duplicate`
        : `/api/v1/admin/information/${encodeURIComponent(row.id)}/duplicate`;
      const res = await fetch(endpoint, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not duplicate page.");
      setNotice(`Duplicated "${row.title}".`);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not duplicate page.");
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (row: PageRow) => {
    setOpenMenu(null);
    if (
      !window.confirm(
        `Archive "${row.title}"? It will be removed from public availability, while keeping its content and revision history.`,
      )
    ) {
      return;
    }
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const res = row.hasPuckLayout
        ? await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(row.id)}/lifecycle`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "archive" }),
          })
        : await fetch(`/api/v1/admin/information/${encodeURIComponent(row.id)}/workflow`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ entity: "document", action: "archive" }),
          });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not archive page.");
      setNotice(`Archived "${row.title}".`);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive page.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (row: PageRow) => {
    setOpenMenu(null);
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/information/${encodeURIComponent(row.id)}/workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "document", action: "restore" }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not restore page.");
      setNotice(`Restored "${row.title}" to draft.`);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore page.");
    } finally {
      setBusyId(null);
    }
  };

  const handleUnpublish = async (row: PageRow) => {
    setOpenMenu(null);
    if (!window.confirm(`Unpublish "${row.title}"? It will be removed from public view until published again.`)) {
      return;
    }
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(row.id)}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unpublish" }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not unpublish page.");
      setNotice(`Unpublished "${row.title}".`);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unpublish page.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (row: PageRow) => {
    setOpenMenu(null);
    if (
      !window.confirm(
        `Permanently delete "${row.title}" from the database? All layouts, revisions, sections, translations, and settings for this page will be removed forever. This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusyId(row.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/information/page-layouts/${encodeURIComponent(row.id)}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete" }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Could not delete page.");
      setNotice(`Permanently deleted "${row.title}".`);
      await loadPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete page.");
    } finally {
      setBusyId(null);
    }
  };

  const startIdx = total === 0 ? 0 : (page - 1) * 20 + 1;
  const endIdx = Math.min(total, page * 20);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Pages</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            Manage all Homyz help, hosting, policy, and custom pages in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canCreate && (
            <button
              type="button"
              onClick={openAddModal}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-800"
            >
              + Add New Page
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm md:flex-row md:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Search pages by title, slug, or source #…"
          className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by content type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700"
          >
            <option value="ALL">All types</option>
            <option value="PUCK">Visual pages</option>
            <option value="LANDING">Landing</option>
            <option value="ARTICLE">Article</option>
            <option value="POLICY">Policy</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700"
          >
            <option value="ALL">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="IN_REVIEW">In review</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <select
            aria-label="Sort pages"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700"
          >
            <option value="updated_desc">Recently updated</option>
            <option value="updated_asc">Oldest updated</option>
            <option value="title_asc">Title A–Z</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {/* Pages Table */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-start text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3 text-start">Title</th>
                <th className="px-4 py-3 text-start">Slug</th>
                <th className="px-4 py-3 text-start">Type</th>
                <th className="px-4 py-3 text-start">English</th>
                <th className="px-4 py-3 text-start">Arabic</th>
                <th className="px-4 py-3 text-start">Last updated</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-4 py-4">
                      <div className="h-4 w-full animate-pulse rounded bg-zinc-100" />
                    </td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-14 text-center text-sm text-zinc-500">
                    {query.trim() || typeFilter !== "ALL" || statusFilter !== "ALL"
                      ? "No pages match your current search or filters."
                      : "No pages found."}
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const enPill = statusPill(row.enStatus);
                  const arPill = statusPill(row.arStatus);
                  return (
                    <tr key={row.id} className="transition hover:bg-zinc-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-0.5">
                          {canEdit ? <Link href={row.editorHref} className="font-medium text-zinc-950 hover:text-emerald-700 hover:underline">{row.title}</Link> : <span className="font-medium text-zinc-950">{row.title}</span>}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                            {row.sourceDocumentNumber !== null && (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-600">
                                Source #{row.sourceDocumentNumber}
                              </span>
                            )}
                            {!row.hasPuckLayout && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                                Legacy content
                              </span>
                            )}
                            {row.hasUnpublishedChanges && row.status === "PUBLISHED" && (
                              <span className="text-amber-700">· Unpublished draft edits</span>
                            )}
                            {row.locales.length > 1 && (
                              <span>· {row.locales.map((l) => l.toUpperCase()).join(", ")}</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-zinc-600">
                        {row.publicHref ?? "Route not assigned"}
                      </td>
                      <td className="px-4 py-3.5 text-zinc-700">
                        {contentTypeLabel(row)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${enPill.className}`}>
                          {enPill.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5"><span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${arPill.className}`}>{arPill.label}</span></td>
                      <td className="px-4 py-3.5 text-xs text-zinc-500">
                        {formatDate(row.updatedAt)}
                      </td>
                      <td className="relative px-4 py-3.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && <Link href={row.editorHref} className="whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-50">Edit</Link>}
                          {canPreview && <Link
                            href={row.previewHref}
                            className="whitespace-nowrap rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                          >
                            Preview
                          </Link>}
                          {(canCreate || canArchive || canDelete || canEdit) && (
                            <button
                              type="button"
                              aria-label={`More actions for ${row.title}`}
                              aria-expanded={openMenu?.row.id === row.id}
                              disabled={busyId === row.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (openMenu?.row.id === row.id) {
                                  setOpenMenu(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuWidth = 188;
                                const menuHeight = 196;
                                const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
                                const top = rect.bottom + menuHeight + 8 > window.innerHeight
                                  ? Math.max(8, rect.top - menuHeight - 6)
                                  : rect.bottom + 6;
                                setOpenMenu({ row, top, left });
                              }}
                              className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
                            >
                              ⋯
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        <div className="flex flex-col items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/60 px-4 py-3 text-xs text-zinc-600 sm:flex-row">
          <span>
            Showing {startIdx}–{endIdx} of {total} page{total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1 font-medium text-zinc-700 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1 font-medium text-zinc-700 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add New Page modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add New Page"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
        >
          <div className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 className="text-base font-semibold text-zinc-950">Add New Page</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg px-2 py-1 text-zinc-500 hover:bg-zinc-100"
              >
                ×
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <label htmlFor="new-page-title" className="block text-xs font-medium text-zinc-700">
                  Page title
                </label>
                <input
                  id="new-page-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Seasonal Hosting Guide"
                  className="mt-1.5 w-full rounded-xl border border-zinc-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <p className="text-xs font-medium text-zinc-700">Starting layout</p>
                <div className="mt-2 grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTemplateId("blank")}
                    className={`rounded-xl border p-3 text-start transition ${
                      selectedTemplateId === "blank"
                        ? "border-emerald-600 bg-emerald-50"
                        : "border-zinc-200 bg-white hover:bg-zinc-50"
                    }`}
                  >
                    <p className="text-sm font-medium text-zinc-950">Blank page</p>
                    <p className="mt-0.5 text-xs text-zinc-500">Start with an empty canvas.</p>
                  </button>

                  {templatesLoading ? (
                    <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
                  ) : (
                    templates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplateId(tpl.id)}
                        className={`rounded-xl border p-3 text-start transition ${
                          selectedTemplateId === tpl.id
                            ? "border-emerald-600 bg-emerald-50"
                            : "border-zinc-200 bg-white hover:bg-zinc-50"
                        }`}
                      >
                        <p className="text-sm font-medium text-zinc-950">{tpl.title}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">
                          {tpl.description || tpl.category}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreatePage()}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {creating ? "Creating…" : "Create page"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Row actions menu (portaled to body so table overflow never clips it) */}
      {openMenu && typeof document !== "undefined" && createPortal(
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", top: openMenu.top, left: openMenu.left, width: 188, zIndex: 9999 }}
          className="rounded-xl border border-zinc-200 bg-white p-1 shadow-lg"
        >
          {canCreate && (
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleDuplicate(openMenu.row)}
              className="w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Duplicate
            </button>
          )}
          <Link
            role="menuitem"
            href={openMenu.row.previewHref}
            onClick={() => setOpenMenu(null)}
            className="block w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Open preview
          </Link>
          {openMenu.row.id !== "homepage" && (
            <>
              {(canArchive || (openMenu.row.status === "ARCHIVED" && canEdit) || (canDelete && !openMenu.row.sourceDocumentNumber)) && (
                <div className="my-1 border-t border-zinc-100" />
              )}
              {openMenu.row.hasPuckLayout && openMenu.row.status === "PUBLISHED" && canArchive && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleUnpublish(openMenu.row)}
                  className="w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-amber-800 hover:bg-amber-50"
                >
                  Unpublish
                </button>
              )}
              {openMenu.row.status === "ARCHIVED" ? (
                canEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleRestore(openMenu.row)}
                    className="w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    Restore to draft
                  </button>
                )
              ) : (
                canArchive && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleArchive(openMenu.row)}
                    className="w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    Archive
                  </button>
                )
              )}
              {canDelete && !openMenu.row.sourceDocumentNumber && (
                openMenu.row.status === "PUBLISHED" ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled
                    title="Unpublish this page before deleting it"
                    className="w-full cursor-not-allowed rounded-lg px-3 py-1.5 text-start text-xs font-medium text-zinc-400"
                  >
                    Delete (unpublish first)
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleDelete(openMenu.row)}
                    className="w-full rounded-lg px-3 py-1.5 text-start text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Delete
                  </button>
                )
              )}
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

