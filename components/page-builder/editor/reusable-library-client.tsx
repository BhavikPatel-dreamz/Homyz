"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { GlobalUsageModal } from "./global-usage-modal";

type ReusableKind = "PAGE_TEMPLATE" | "SAVED_SECTION" | "GLOBAL_SECTION";

type ReusableSummary = {
  id: string;
  kind: ReusableKind;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  tags: string[];
  thumbnailUrl: string | null;
  status: string;
  isStarter: boolean;
  version: number;
  latestRevisionNumber: number;
  hasUnpublishedChanges: boolean;
  lastPublishedAt: string | null;
  scheduledPublishAt: string | null;
  scheduledStatus: string | null;
  usageCount: number;
  updatedAt: string;
  updatedBy: { id: string; name: string | null; email: string | null } | null;
};

const TABS: Array<{ kind: ReusableKind; label: string; blurb: string }> = [
  { kind: "PAGE_TEMPLATE", label: "Page Templates", blurb: "Reusable full-page layouts. Creating a page from a template starts an independent draft." },
  { kind: "SAVED_SECTION", label: "Saved Sections", blurb: "Reusable standalone sections. Inserting creates an independent copy with fresh component IDs." },
  { kind: "GLOBAL_SECTION", label: "Global Sections", blurb: "Centrally synchronized sections. Publishing updates all linked live pages atomically." },
];

export function ReusableLibraryClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const initialKind = (sp.get("kind") as ReusableKind) || "PAGE_TEMPLATE";

  const [kind, setKind] = useState<ReusableKind>(
    initialKind === "SAVED_SECTION" || initialKind === "GLOBAL_SECTION" ? initialKind : "PAGE_TEMPLATE",
  );
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("updated_desc");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<ReusableSummary[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [usageId, setUsageId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCat, setNewCat] = useState("general");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        kind,
        page: String(page),
        limit: "12",
        sort,
        ...(status !== "ALL" ? { status } : { status: "ALL" }),
        ...(category !== "all" ? { category } : {}),
        ...(query.trim() ? { q: query.trim() } : {}),
      });
      const res = await fetch(`/api/v1/admin/information/reusable?${qs.toString()}`, { cache: "no-store", signal });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || `Failed to load library (${res.status})`);
      if (!signal?.aborted) {
        setItems(body.data.items ?? []);
        setCategories(body.data.categories ?? []);
        setTotal(body.data.total ?? 0);
        setTotalPages(body.data.totalPages ?? 1);
      }
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : "Could not load library.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [kind, page, sort, status, category, query]);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => void load(ctrl.signal), 180);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [load]);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setBusyId("create");
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/information/reusable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          title: newTitle.trim(),
          description: newDesc.trim() || undefined,
          category: newCat.trim() || "general",
          data: {
            root: { props: { title: newTitle.trim(), description: newDesc.trim(), background: "white" } },
            content: [],
          },
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Create failed");
      router.push(`/admin/information/reusable/${body.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setBusyId(null);
    }
  };

  const runAction = async (id: string, payload: Record<string, unknown>, successMsg: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Action failed");
      setNotice(successMsg);
      if (payload.action === "instantiate" && body?.data?.documentId) {
        router.push(`/admin/information/editor/${body.data.documentId}`);
        return;
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ReusableSummary) => {
    if (!window.confirm(`Delete "${item.title}"? Referenced global sections are protected.`)) return;
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/information/reusable/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message || "Delete blocked");
      setNotice(`Deleted "${item.title}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  const activeMeta = TABS.find((t) => t.kind === kind)!;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Link href="/admin/information" className="font-medium text-zinc-700 hover:underline">← Pages</Link>
            <span>/</span>
            <span className="font-medium uppercase tracking-[0.12em] text-emerald-700">Reusable Library</span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
            Templates, Saved &amp; Global Sections
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-600">{activeMeta.blurb}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === "grid" ? "list" : "grid"))}
            className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            {viewMode === "grid" ? "List view" : "Grid view"}
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-800"
          >
            + New {kind === "PAGE_TEMPLATE" ? "Template" : kind === "SAVED_SECTION" ? "Saved Section" : "Global Section"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={kind === t.kind}
            onClick={() => {
              setKind(t.kind);
              setCategory("all");
              setPage(1);
            }}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
              kind === t.kind ? "bg-emerald-700 text-white shadow-sm" : "bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm">
        <input
          type="search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
          placeholder={`Search ${activeMeta.label.toLowerCase()}…`}
          className="min-w-[220px] flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-sm"
        />
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm">
          <option value="ALL">All statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm">
          <option value="updated_desc">Newest updated</option>
          <option value="updated_asc">Oldest updated</option>
          <option value="title_asc">Title A–Z</option>
          <option value="usage_desc">Most used</option>
        </select>
        <span className="text-xs font-medium text-zinc-500">{total} item(s)</span>
      </div>

      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {notice && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</div>}

      {/* Create dialog */}
      {showCreate && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-3">
          <h2 className="text-base font-semibold text-zinc-950">Create new {activeMeta.label.slice(0, -1)}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title (e.g. Support CTA Banner)" className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm" />
            <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Category (e.g. support)" className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm" />
            <input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Short description (optional)" className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm" />
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={!newTitle.trim() || busyId === "create"} onClick={() => void handleCreate()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {busyId === "create" ? "Creating…" : "Create & open editor"}
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700">Cancel</button>
          </div>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-52 animate-pulse rounded-2xl border border-zinc-200 bg-zinc-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500">
          No reusable items match your filters.
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <div className="relative h-36 bg-zinc-100">
                {item.thumbnailUrl ? (
                  <Image src={item.thumbnailUrl} alt={item.title} fill unoptimized loading="lazy" className="object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center bg-gradient-to-br from-emerald-50 to-zinc-100 text-xs font-medium uppercase tracking-widest text-emerald-800/60">
                    {item.kind === "PAGE_TEMPLATE" ? "Template Layout" : item.kind === "GLOBAL_SECTION" ? "Synchronized Section" : "Saved Section"}
                  </div>
                )}
                <div className="absolute top-3 inset-inline-end-3 flex gap-1.5">
                  {item.isStarter && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-zinc-700 shadow-sm">Starter</span>}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    item.status === "PUBLISHED" ? "bg-emerald-700 text-white" : item.status === "ARCHIVED" ? "bg-zinc-600 text-white" : "bg-amber-100 text-amber-900"
                  }`}>
                    {item.status === "PUBLISHED" ? "Live" : item.status}
                  </span>
                </div>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div>
                  <h3 className="text-base font-semibold text-zinc-950">{item.title}</h3>
                  {item.description && <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{item.description}</p>}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-[11px] text-zinc-500">
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">{item.category}</span>
                  <span>v{item.version}</span>
                  <span>· {item.usageCount} use(s)</span>
                  {item.hasUnpublishedChanges && item.status === "PUBLISHED" && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 font-medium text-amber-900">Draft edits</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
                  {item.kind === "PAGE_TEMPLATE" && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void runAction(item.id, { action: "instantiate" }, `Created independent draft from "${item.title}".`)}
                      className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Use Template
                    </button>
                  )}
                  <Link href={`/admin/information/reusable/${item.id}`} className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">Edit</Link>
                  <button type="button" onClick={() => setUsageId(item.id)} className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">Usage</button>
                  <button type="button" disabled={busyId === item.id} onClick={() => void runAction(item.id, { action: "duplicate" }, `Duplicated "${item.title}".`)} className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Duplicate</button>
                  {item.status !== "ARCHIVED" && (
                    <button type="button" disabled={busyId === item.id} onClick={() => void runAction(item.id, { action: "archive" }, `Archived "${item.title}".`)} className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100">Archive</button>
                  )}
                  <button type="button" disabled={busyId === item.id} onClick={() => void handleDelete(item)} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100">Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3 text-start">Name</th>
                <th className="px-4 py-3 text-start">Category</th>
                <th className="px-4 py-3 text-start">Status</th>
                <th className="px-4 py-3 text-start">Usage</th>
                <th className="px-4 py-3 text-start">Updated</th>
                <th className="px-4 py-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium text-zinc-950">{item.title}</td>
                  <td className="px-4 py-3 text-zinc-600">{item.category}</td>
                  <td className="px-4 py-3">{item.status}{item.hasUnpublishedChanges && item.status === "PUBLISHED" ? " · Draft edits" : ""}</td>
                  <td className="px-4 py-3">{item.usageCount}</td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{new Date(item.updatedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-end space-x-2">
                    {item.kind === "PAGE_TEMPLATE" && (
                      <button type="button" onClick={() => void runAction(item.id, { action: "instantiate" }, "Draft created.")} className="text-xs font-semibold text-emerald-700 hover:underline">Use</button>
                    )}
                    <Link href={`/admin/information/reusable/${item.id}`} className="text-xs font-semibold text-zinc-800 hover:underline">Edit</Link>
                    <button type="button" onClick={() => setUsageId(item.id)} className="text-xs text-zinc-700 hover:underline">Usage</button>
                    <button type="button" onClick={() => void handleDelete(item)} className="text-xs text-rose-700 hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-zinc-600">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 disabled:opacity-40">Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 disabled:opacity-40">Next</button>
        </div>
      )}

      {usageId && <GlobalUsageModal reusableId={usageId} onClose={() => setUsageId(null)} />}
    </div>
  );
}
