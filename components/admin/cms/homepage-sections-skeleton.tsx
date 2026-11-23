"use client";

import React from "react";

export function AdminSectionRowSkeleton({
  showMatchingCount = true,
}: {
  showMatchingCount?: boolean;
}) {
  return (
    <article
      className="rounded-xl border transition-all border-zinc-200 p-4 animate-pulse"
      aria-hidden="true"
    >
      <div className="flex items-start gap-3">
        <div className="cursor-grab p-1">
          <div className="w-5 h-5 bg-zinc-200 rounded" />
        </div>
        <div className="mt-1.5 w-6">
          <div className="h-4 w-full bg-zinc-200 rounded text-center" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="h-5 w-48 bg-zinc-200 rounded" />
            <div className="h-5 w-20 bg-zinc-200 rounded-full" />
            <div className="h-5 w-36 bg-zinc-200 rounded-full" />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <div className="h-4 w-28 bg-zinc-200 rounded" />
            <div className="h-4 w-24 bg-zinc-200 rounded" />
            <div className="h-4 w-36 bg-zinc-200 rounded" />
            {showMatchingCount && (
              <div className="h-4 w-40 bg-zinc-200 rounded flex items-center gap-1">
                <div className="w-3 h-3 bg-zinc-300 rounded" />
                <div className="flex-1 bg-zinc-200 rounded" />
              </div>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1">
            <div className="h-5 w-12 bg-zinc-200 rounded" />
            <div className="h-5 w-10 bg-zinc-200 rounded" />
            <div className="h-5 w-8 bg-zinc-200 rounded" />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-8 h-8 bg-zinc-200 rounded-lg" />
          <div className="w-8 h-8 bg-zinc-200 rounded-lg" />
          <div className="w-8 h-8 bg-zinc-200 rounded-lg" />
          <div className="w-8 h-8 bg-zinc-200 rounded-lg" />
          <div className="w-24 h-8 bg-zinc-200 rounded-lg" />
        </div>
      </div>
    </article>
  );
}

export function AdminPageHeaderSkeleton() {
  return (
    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-start sm:justify-between animate-pulse" aria-hidden="true">
      <div>
        <div className="h-8 w-56 bg-zinc-200 rounded" />
        <div className="mt-1 h-4 w-80 bg-zinc-200 rounded" />
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="h-10 w-24 bg-zinc-200 rounded-xl" />
        <div className="h-10 w-24 bg-zinc-200 rounded-xl" />
        <div className="h-10 w-32 bg-zinc-200 rounded-xl" />
      </div>
    </header>
  );
}

export function AdminSectionsPanelSkeleton({
  rowCount = 5,
}: {
  rowCount?: number;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white shadow-xs animate-pulse" aria-hidden="true">
      <div className="p-5 border-b border-zinc-200">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="h-5 w-40 bg-zinc-200 rounded" />
            <div className="mt-1 h-3 w-72 bg-zinc-200 rounded" />
          </div>
          <div className="h-10 w-32 bg-zinc-200 rounded-xl" />
        </div>
      </div>
      <div className="divide-y divide-zinc-200">
        {Array.from({ length: rowCount }).map((_, i) => (
          <AdminSectionRowSkeleton key={i} showMatchingCount />
        ))}
      </div>
    </section>
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-hidden="true">
      <AdminPageHeaderSkeleton />
      <AdminSectionsPanelSkeleton rowCount={6} />
      <div className="h-4 w-96 bg-zinc-200 rounded" />
    </div>
  );
}

export function ModalFieldSkeleton({ label = true, type = "input" }: { label?: boolean; type?: "input" | "select" | "textarea" }) {
  return (
    <div className="space-y-2 animate-pulse" aria-hidden="true">
      {label && <div className="h-4 w-32 bg-zinc-200 rounded" />}
      {type === "select" ? (
        <div className="h-10 w-full bg-zinc-200 rounded-lg border border-zinc-200" />
      ) : type === "textarea" ? (
        <div className="h-24 w-full bg-zinc-200 rounded-lg border border-zinc-200" />
      ) : (
        <div className="h-10 w-full bg-zinc-200 rounded-lg border border-zinc-200" />
      )}
    </div>
  );
}

export function ModalTabSkeleton() {
  return (
    <div className="flex flex-wrap gap-1 animate-pulse" aria-hidden="true">
      {["Basic", "Selection", "Filters", "Advanced", "Preview"].map((_, i) => (
        <div key={i} className="h-8 w-28 bg-zinc-200 rounded-lg" />
      ))}
    </div>
  );
}

export function PreviewListingSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white animate-pulse" aria-hidden="true">
      <div className="aspect-[4/3] w-full bg-zinc-200" />
      <div className="p-3 space-y-2">
        <div className="h-5 w-3/4 bg-zinc-200 rounded" />
        <div className="h-4 w-1/2 bg-zinc-200 rounded" />
        <div className="h-4 w-1/3 bg-zinc-200 rounded" />
        <div className="flex justify-between pt-1">
          <div className="h-4 w-20 bg-zinc-200 rounded" />
          <div className="h-4 w-16 bg-zinc-200 rounded" />
        </div>
      </div>
    </div>
  );
}

export function PreviewListingsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <PreviewListingSkeleton key={i} />
      ))}
    </div>
  );
}

export function EditorModalSkeleton() {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="editor-title" aria-busy="true">
      <div className="fixed inset-0 bg-black/50" aria-hidden="true" />
      <div className="relative w-full max-w-[950px] max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-zinc-200 bg-white px-6 py-4 flex-shrink-0 animate-pulse">
          <div>
            <div className="h-6 w-48 bg-zinc-200 rounded" />
            <div className="mt-1 h-4 w-72 bg-zinc-200 rounded" />
          </div>
          <div className="w-10 h-10 bg-zinc-200 rounded-lg" />
        </header>
        <nav className="z-10 flex-none border-b border-zinc-200 bg-white px-4 py-2 sm:px-6 animate-pulse" aria-label="Editor tabs">
          <ModalTabSkeleton />
        </nav>
        <div className="flex-1 overflow-y-auto p-6 animate-pulse space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ModalFieldSkeleton label type="input" />
            <ModalFieldSkeleton label type="input" />
            <ModalFieldSkeleton label type="select" />
            <ModalFieldSkeleton label type="select" />
          </div>
          <div className="space-y-4">
            <ModalFieldSkeleton label type="input" />
            <ModalFieldSkeleton label type="select" />
            <ModalFieldSkeleton label type="textarea" />
          </div>
          <PreviewListingsSkeleton count={4} />
        </div>
        <footer className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-zinc-200 bg-white/95 backdrop-blur-sm px-6 py-4 flex-shrink-0 animate-pulse">
          <div className="w-20 h-10 bg-zinc-200 rounded-lg" />
          <div className="w-28 h-10 bg-zinc-900 rounded-lg" />
        </footer>
      </div>
    </div>
  );
}