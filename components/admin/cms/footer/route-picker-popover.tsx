"use client";

import React, { useMemo, useState } from "react";
import { HOMYZ_INTERNAL_ROUTES } from "@/lib/cms/footer-config";
import type { ConfirmState, FooterLinkTargets } from "./types";

export function SearchablePageSelector({
  linkType,
  currentHref,
  linkTargets,
  disabled,
  onSelect,
}: {
  linkType: "INTERNAL" | "CMS_PAGE";
  currentHref: string;
  linkTargets?: FooterLinkTargets | null;
  disabled?: boolean;
  onSelect: (selection: { label?: string; href: string; targetPageSlug?: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const safeCmsPages = Array.isArray(linkTargets?.cmsPages) ? linkTargets.cmsPages : [];
    const safeInternalRoutes = Array.isArray(linkTargets?.internalRoutes)
      ? linkTargets.internalRoutes
      : HOMYZ_INTERNAL_ROUTES;

    if (linkType === "CMS_PAGE") {
      return safeCmsPages
        .map((p) => ({
          key: `cms-${p.slug}`,
          label: p.title,
          href: p.href,
          slug: p.slug,
          category: p.source === "information" ? "Approved information page" : "Published CMS Page",
        }))
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.href.toLowerCase().includes(q) ||
            item.slug.toLowerCase().includes(q)
        );
    }

    const internalItems = safeInternalRoutes.map((r) => ({
      key: `int-${r.path}`,
      label: r.label,
      href: r.path,
      slug: undefined as string | undefined,
      category: r.category,
    }));

    return internalItems.filter(
      (item) =>
        !q ||
        item.label.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [linkType, linkTargets, query]);

  return (
    <div className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-left text-zinc-700 hover:bg-zinc-50 flex items-center justify-between gap-2 disabled:opacity-50"
      >
        <span className="truncate">
          {currentHref || (linkType === "CMS_PAGE" ? "Select published page..." : "Select Homyz page...")}
        </span>
        <span className="text-[10px] text-zinc-400 shrink-0">{open ? "▲" : "▼"}</span>
      </button>

      {open && !disabled && (
        <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-xl border border-zinc-200 bg-white p-2 shadow-lg">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              linkType === "CMS_PAGE" ? "Search published pages..." : "Search Homyz routes..."
            }
            className="w-full px-2.5 py-1.5 text-xs border border-zinc-200 rounded-lg bg-zinc-50 focus:outline-none focus:bg-white"
            autoFocus
          />
          <div className="mt-1.5 max-h-56 overflow-y-auto divide-y divide-zinc-100">
            {options.length === 0 ? (
              <div className="px-2 py-4 text-center text-xs text-zinc-500">
                No matching pages found.
              </div>
            ) : (
              options.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onSelect({
                      label: opt.label,
                      href: opt.href,
                      targetPageSlug: opt.slug,
                    });
                    setOpen(false);
                    setQuery("");
                  }}
                  className="w-full px-2.5 py-2 text-left hover:bg-zinc-50 rounded-lg transition flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-900 truncate">{opt.label}</div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{opt.href}</div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 shrink-0">
                    {opt.category}
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="mt-1 pt-1 border-t border-zinc-100 flex justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-800"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  confirm,
  busy,
  onClose,
}: {
  confirm: ConfirmState | null;
  busy?: boolean;
  onClose: () => void;
}) {
  if (!confirm) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 shadow-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-medium text-zinc-900">{confirm.title}</h3>
          <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">{confirm.description}</p>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              await confirm.onConfirm();
              onClose();
            }}
            className={`px-4 py-2 text-xs font-medium rounded-xl text-white transition disabled:opacity-50 ${
              confirm.tone === "danger"
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-zinc-900 hover:bg-zinc-800"
            }`}
          >
            {busy ? "Processing..." : confirm.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
