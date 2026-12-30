"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import { SAMPLE_TEMPLATE_LABELS } from "../config/sample-templates";

type DraftSummary = {
  id: string;
  documentId: string;
  slug: string;
  title: string;
  templateId: string;
  status: string;
  approvalStatus: string;
  publishedAt: string | null;
  version: number;
  latestRevisionNumber: number;
  revisionCount: number;
  blockCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string | null; email: string | null } | null;
  updatedBy: { id: string; name: string | null; email: string | null } | null;
};

function formatTemplateLabel(templateId: string): string {
  if (templateId === "sample") return "Sample template";
  const match = SAMPLE_TEMPLATE_LABELS.find((tpl) => tpl.id === templateId);
  if (match) return match.label;
  return "Blank page";
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadgeLabel(status: string): string {
  if (status === "DRAFT") return "Draft · Not published";
  if (status === "IN_REVIEW") return "In review";
  if (status === "PUBLISHED") return "Published";
  if (status === "ARCHIVED") return "Archived";
  return status;
}

function statusBadgeClass(status: string): string {
  if (status === "DRAFT") return "bg-amber-50 text-amber-900 border-amber-200";
  if (status === "IN_REVIEW") return "bg-sky-50 text-sky-900 border-sky-200";
  if (status === "PUBLISHED") return "bg-emerald-50 text-emerald-900 border-emerald-200";
  return "bg-zinc-100 text-zinc-700 border-zinc-200";
}

export function PuckDraftsClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;

  const canCreate = hasPermission(user, PERMISSIONS.CMS_CREATE);
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPreview = hasPermission(user, PERMISSIONS.CMS_PREVIEW);

  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; documentId: string } | null>(null);

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/admin/information/page-layouts", {
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error?.message ?? `Could not load visual page drafts (${response.status})`);
      }
      setDrafts(Array.isArray(body?.data) ? body.data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load visual page drafts from the database.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDrafts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDrafts]);

  const filteredDrafts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return drafts;
    return drafts.filter((draft) =>
      draft.title.toLowerCase().includes(normalized)
      || draft.slug.toLowerCase().includes(normalized)
      || draft.templateId.toLowerCase().includes(normalized)
      || formatTemplateLabel(draft.templateId).toLowerCase().includes(normalized)
    );
  }, [drafts, query]);

  const handleDuplicate = async (draft: DraftSummary) => {
    if (!canCreate || duplicatingId) return;
    setDuplicatingId(draft.documentId);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/v1/admin/information/page-layouts/${encodeURIComponent(draft.documentId)}/duplicate`,
        { method: "POST" },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error?.message ?? `Could not duplicate draft (${response.status})`);
      }
      const created = body?.data as { documentId: string; title?: string } | undefined;
      await loadDrafts();
      if (created?.documentId) {
        setNotice({
          title: created.title || `${draft.title} copy`,
          documentId: created.documentId,
        });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not duplicate draft.");
    } finally {
      setDuplicatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Link
              href="/admin/information"
              className="inline-flex items-center gap-1.5 font-medium text-zinc-700 hover:text-zinc-950 hover:underline"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Information Management</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium uppercase tracking-[0.12em] text-emerald-700">Visual Page Builder</span>
          </div>
          <h1 className="mt-2 text-2xl font-medium tracking-tight text-zinc-950 sm:text-3xl">
            Visual Page Builder Drafts
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Create, open, duplicate, and preview database-backed Puck visual page drafts. All drafts remain unpublished and isolated from live Help Center, Hosting Resources, policies, and authoritative source documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDrafts()}
            disabled={loading}
            className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
          >
            Refresh
          </button>
          {canCreate && (
            <>
              <Link
                href="/admin/information/reusable"
                className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50"
              >
                Templates &amp; Global Sections
              </Link>
              <Link
                href="/admin/information/editor/new?template=sample"
                className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50"
              >
                New from sample template
              </Link>
              <Link
                href="/admin/information/editor/new"
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-800"
              >
                + New visual draft
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-700">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-900">
            Database-backed drafts
          </span>
          <span>
            {loading ? "Loading drafts…" : `${drafts.length} ${drafts.length === 1 ? "draft" : "drafts"} stored`}
          </span>
        </div>
        <div className="w-full sm:w-80">
          <label htmlFor="puck-draft-search" className="sr-only">
            Search visual page drafts
          </label>
          <input
            id="puck-draft-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by title, slug, or template…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100"
          />
        </div>
      </div>

      {canCreate && (
        <section aria-label="Starter templates" className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-zinc-900">Start from a Phase 1.3 template</h2>
            <span className="text-xs text-zinc-500">Creates an isolated unpublished draft</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_TEMPLATE_LABELS.filter((tpl) => tpl.id !== "blank").map((tpl) => (
              <Link
                key={tpl.id}
                href={`/admin/information/editor/new?template=${tpl.id}`}
                className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-left transition hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                <p className="text-sm font-medium text-zinc-900">{tpl.label}</p>
                <p className="mt-1 text-xs leading-5 text-zinc-600">{tpl.description}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
        >
          <span>
            Duplicated draft created: <strong>{notice.title}</strong>
          </span>
          <div className="flex items-center gap-3">
            {canEdit && (
              <Link
                href={`/admin/information/editor/${notice.documentId}`}
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Open duplicated draft
              </Link>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-medium text-emerald-900 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDrafts()}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        {loading ? (
          <div className="space-y-3 p-6">
            <div className="h-10 animate-pulse rounded-xl bg-zinc-100" />
            <div className="h-10 animate-pulse rounded-xl bg-zinc-100" />
            <div className="h-10 animate-pulse rounded-xl bg-zinc-100" />
          </div>
        ) : filteredDrafts.length === 0 ? (
          <div className="p-10 text-center">
            <h2 className="text-lg font-medium text-zinc-950">
              {drafts.length === 0 ? "No visual page drafts yet" : "No drafts match your search"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600">
              {drafts.length === 0
                ? "Create a blank page draft or start from the sample template to test components, layouts, revisions, and previews in the database."
                : "Try clearing the search query or create a new visual draft."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Clear search
                </button>
              ) : null}
              {canCreate && (
                <>
                  <Link
                    href="/admin/information/editor/new"
                    className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                  >
                    + New visual draft
                  </Link>
                  <Link
                    href="/admin/information/editor/new?template=sample"
                    className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                  >
                    Start from sample template
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Page draft</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Structure</th>
                    <th className="px-4 py-3 font-medium">Last updated</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredDrafts.map((draft) => (
                    <tr key={draft.documentId} className="hover:bg-zinc-50/70">
                      <td className="px-5 py-4">
                        {canEdit ? (
                          <Link
                            href={`/admin/information/editor/${draft.documentId}`}
                            className="font-medium text-zinc-950 hover:underline"
                          >
                            {draft.title}
                          </Link>
                        ) : (
                          <span className="font-medium text-zinc-950">{draft.title}</span>
                        )}
                        <p className="mt-1 font-mono text-xs text-zinc-500">/{draft.slug}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(draft.status)}`}
                        >
                          {statusBadgeLabel(draft.status)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-zinc-600">
                        <p className="font-medium text-zinc-800">
                          {formatTemplateLabel(draft.templateId)} · {draft.blockCount}{" "}
                          {draft.blockCount === 1 ? "block" : "blocks"}
                        </p>
                        <p className="mt-1">
                          Version {draft.version} · {draft.revisionCount}{" "}
                          {draft.revisionCount === 1 ? "checkpoint" : "checkpoints"}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-xs text-zinc-600">
                        <p className="font-medium text-zinc-800">{formatTimestamp(draft.updatedAt)}</p>
                        <p className="mt-1 truncate max-w-[200px]">
                          {draft.updatedBy?.name || draft.updatedBy?.email || "Administrator"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => router.push(`/admin/information/editor/${draft.documentId}`)}
                              className="rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                            >
                              Open editor
                            </button>
                          )}
                          {canPreview && (
                            <Link
                              href={`/admin/information/editor/${draft.documentId}/preview`}
                              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                            >
                              Preview
                            </Link>
                          )}
                          {canCreate && (
                            <button
                              type="button"
                              disabled={duplicatingId === draft.documentId}
                              onClick={() => void handleDuplicate(draft)}
                              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                            >
                              {duplicatingId === draft.documentId ? "Duplicating…" : "Duplicate"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tablet & mobile cards */}
            <div className="divide-y divide-zinc-100 lg:hidden">
              {filteredDrafts.map((draft) => (
                <article key={draft.documentId} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      {canEdit ? (
                        <Link
                          href={`/admin/information/editor/${draft.documentId}`}
                          className="text-base font-medium text-zinc-950 hover:underline"
                        >
                          {draft.title}
                        </Link>
                      ) : (
                        <p className="text-base font-medium text-zinc-950">{draft.title}</p>
                      )}
                      <p className="mt-0.5 truncate font-mono text-xs text-zinc-500">/{draft.slug}</p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(draft.status)}`}
                    >
                      {statusBadgeLabel(draft.status)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
                    <span>{formatTemplateLabel(draft.templateId)}</span>
                    <span>{draft.blockCount} {draft.blockCount === 1 ? "block" : "blocks"}</span>
                    <span>v{draft.version}</span>
                    <span>{draft.revisionCount} checkpoints</span>
                    <span>Updated {formatTimestamp(draft.updatedAt)}</span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {canEdit && (
                      <Link
                        href={`/admin/information/editor/${draft.documentId}`}
                        className="rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Open editor
                      </Link>
                    )}
                    {canPreview && (
                      <Link
                        href={`/admin/information/editor/${draft.documentId}/preview`}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800"
                      >
                        Preview
                      </Link>
                    )}
                    {canCreate && (
                      <button
                        type="button"
                        disabled={duplicatingId === draft.documentId}
                        onClick={() => void handleDuplicate(draft)}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 disabled:opacity-50"
                      >
                        {duplicatingId === draft.documentId ? "Duplicating…" : "Duplicate"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

