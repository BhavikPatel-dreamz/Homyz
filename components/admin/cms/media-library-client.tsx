"use client";

/* eslint-disable @next/next/no-img-element -- media assets can be served by configured media origin URLs. */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { getPreferredVariantUrl, shouldContainThumbnail } from "@/lib/media/image-display";
import {
  MEDIA_CANVAS_CARD_CLASS,
  MEDIA_CONTROLS_CARD_CLASS,
  MEDIA_GRID_CLASS,
  MEDIA_HEADER_SHELL_CLASS,
  MEDIA_PAGE_CONTAINER_CLASS,
  MediaGridCardsSkeleton,
  MediaLibrarySkeleton,
} from "@/components/admin/cms/media-library-skeleton";

interface MediaAsset {
  id: string;
  key: string;
  url: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  title: string | null;
  altText: string | null;
  status: string;
  metadata?: { altTexts?: Record<string, string> } | null;
  createdAt: string;
  uploader?: { id: string; name: string | null; email: string | null };
  variants?: Array<{ variantName: string; url: string; width: number; height: number; size: number }>;
  usage?: {
    totalReferences: number;
    activeCount: number;
    livePublishedCount: number;
    currentDraftCount: number;
    historicalCount: number;
    scheduledCount: number;
    canPermanentlyDelete: boolean;
  };
  _count?: { references: number };
}

interface MediaUsageItem {
  contentId: string;
  contentTitle: string;
  contentType: string;
  versionId: string;
  versionNumber: number;
  isLivePublished: boolean;
  isCurrentDraft: boolean;
  isHistorical: boolean;
  isScheduled: boolean;
  locale: string;
}

interface MediaUsageSummary {
  assetId: string;
  originalFilename: string;
  url: string;
  totalReferences: number;
  livePublishedCount: number;
  currentDraftCount: number;
  historicalCount: number;
  scheduledCount: number;
  canPermanentlyDelete: boolean;
  canArchive: boolean;
  references: MediaUsageItem[];
}

interface BulkDeleteResult {
  deleted?: string[];
  blocked?: string[];
  failed?: string[];
}

const FORMAT_FILTERS = [
  { id: "all", label: "All Formats" },
  { id: "image/jpeg", label: "JPEG" },
  { id: "image/png", label: "PNG" },
  { id: "image/webp", label: "WebP" },
  { id: "image/avif", label: "AVIF" },
  { id: "image/svg+xml", label: "SVG" },
] as const;

const STATUS_FILTERS = [
  { id: "READY", label: "Active" },
  { id: "ARCHIVED", label: "Archived" },
  { id: "ALL", label: "All" },
] as const;

const PAGE_LIMIT = 24;

function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function buildPaginationWindow(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = new Set<number>([1, totalPages, current - 1, current, current + 1]);
  const valid = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const result: Array<number | "ellipsis"> = [];
  for (let i = 0; i < valid.length; i += 1) {
    if (i > 0 && valid[i] - valid[i - 1] > 1) {
      result.push("ellipsis");
    }
    result.push(valid[i]);
  }
  return result;
}

function SpinnerIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

export function MediaLibraryClient() {
  const { data: session } = useSession();
  const user = session?.user;

  const canUpload = hasPermission(user, PERMISSIONS.CMS_MEDIA_UPLOAD);
  const canDelete = hasPermission(user, PERMISSIONS.CMS_MEDIA_DELETE);
  const canEdit = hasPermission(user, PERMISSIONS.CMS_MEDIA_UPLOAD);

  // Listing State
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [initialLoading, setInitialLoading] = useState(true);
  const [gridLoading, setGridLoading] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"READY" | "ARCHIVED" | "ALL">("READY");
  const [error, setError] = useState<string | null>(null);

  // Selection & Bulk State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Uploading State
  const [uploading, setUploading] = useState(false);
  const [uploadFilename, setUploadFilename] = useState<string | null>(null);

  // Fallback for broken images
  const [brokenImageIds, setBrokenImageIds] = useState<Set<string>>(new Set());

  // Three-dot Dropdown & Clipboard State
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [viewAsset, setViewAsset] = useState<MediaAsset | null>(null);
  const [editAsset, setEditAsset] = useState<MediaAsset | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAltText, setEditAltText] = useState("");
  const [editAltTexts, setEditAltTexts] = useState<Record<string, string>>({
    ar: "",
    es: "",
    fr: "",
    de: "",
    hi: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Usage Modal
  const [usageAsset, setUsageAsset] = useState<MediaAsset | null>(null);
  const [usageData, setUsageData] = useState<MediaUsageSummary | null>(null);
  const [loadingUsage, setLoadingUsage] = useState(false);

  // Replace Modal
  const [replaceAsset, setReplaceAsset] = useState<MediaAsset | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacePreviewUrl, setReplacePreviewUrl] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);

  // Delete Modal
  const [deleteAsset, setDeleteAsset] = useState<MediaAsset | null>(null);
  const [deleteUsage, setDeleteUsage] = useState<MediaUsageSummary | null>(null);
  const [checkingDeleteUsage, setCheckingDeleteUsage] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Bulk Delete Modal
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkDeleteResult | null>(null);

  const hasLoadedOnceRef = useRef(false);
  const fetchRequestRef = useRef(0);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    return () => {
      if (replacePreviewUrl) {
        URL.revokeObjectURL(replacePreviewUrl);
      }
    };
  }, [replacePreviewUrl]);

  const fetchMedia = useCallback(
    async (options?: { silent?: boolean }) => {
      const requestId = ++fetchRequestRef.current;
      const isInitial = !hasLoadedOnceRef.current;
      const silent = Boolean(options?.silent);

      if (isInitial) {
        setInitialLoading(true);
      } else if (!silent) {
        setGridLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
          status: statusFilter,
        });
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        if (formatFilter !== "all") params.set("mimeType", formatFilter);

        const res = await fetch(`/api/v1/admin/cms/media?${params.toString()}`);
        if (!res.ok) {
          throw new Error("Failed to load media assets.");
        }
        const json = await res.json();
        if (requestId !== fetchRequestRef.current) return;

        const data = json.data || json;
        setAssets(Array.isArray(data.items) ? data.items : []);
        setTotal(Number(data.total) || 0);
        setTotalPages(Math.max(1, Number(data.totalPages) || 1));
        hasLoadedOnceRef.current = true;
      } catch (err) {
        if (requestId !== fetchRequestRef.current) return;
        const message = err instanceof Error ? err.message : "Failed to fetch media assets.";
        setError(message);
        if (hasLoadedOnceRef.current) {
          toast.error(message, { title: "Media Load Error" });
        }
      } finally {
        if (requestId === fetchRequestRef.current) {
          setInitialLoading(false);
          setGridLoading(false);
        }
      }
    },
    [page, searchQuery, formatFilter, statusFilter],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchMedia();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchMedia]);

  // Close three-dot menu on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".media-menu-container")) {
        setActiveMenuId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveMenuId(null);
      }
    };
    window.addEventListener("click", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("click", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadFilename(file.name);
    setError(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", file.name.replace(/\.[^/.]+$/, ""));

    try {
      const res = await fetch("/api/v1/admin/cms/media", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || errJson.error || "Upload failed");
      }

      toast.success(`Uploaded "${file.name}" to the media library.`, {
        title: "Upload Complete",
      });
      await fetchMedia({ silent: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed";
      setError(message);
      toast.error(message, { title: "Upload Failed" });
    } finally {
      setUploading(false);
      setUploadFilename(null);
      e.target.value = "";
    }
  };

  const handleCopyUrl = async (url: string, id: string) => {
    try {
      const fullUrl = url.startsWith("http") ? url : `${window.location.origin}${url}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(id);
      toast.success("Image URL copied to clipboard.", { title: "Copied" });
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      const message = "Failed to copy URL to clipboard.";
      setError(message);
      toast.error(message, { title: "Copy Failed" });
    }
  };

  const openEditModal = (asset: MediaAsset) => {
    setEditAsset(asset);
    setEditTitle(asset.title || asset.originalFilename);
    setEditAltText(asset.altText || "");
    const existingAlts = asset.metadata?.altTexts || {};
    setEditAltTexts({
      ar: existingAlts.ar || "",
      es: existingAlts.es || "",
      fr: existingAlts.fr || "",
      de: existingAlts.de || "",
      hi: existingAlts.hi || "",
    });
    setActiveMenuId(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAsset) return;

    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/cms/media/${editAsset.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          altText: editAltText.trim(),
          altTexts: editAltTexts,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || errJson.error || "Failed to update metadata");
      }

      toast.success(`Updated details for "${editAsset.originalFilename}".`, {
        title: "Saved",
      });
      setEditAsset(null);
      await fetchMedia({ silent: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update metadata";
      setError(message);
      toast.error(message, { title: "Update Failed" });
    } finally {
      setSavingEdit(false);
    }
  };

  const openUsageModal = async (asset: MediaAsset) => {
    setUsageAsset(asset);
    setUsageData(null);
    setLoadingUsage(true);
    setActiveMenuId(null);
    try {
      const res = await fetch(`/api/v1/admin/cms/media/${asset.id}`);
      if (res.ok) {
        const json = await res.json();
        setUsageData(json.data?.usage || null);
      }
    } catch (err) {
      console.warn("Failed to fetch usage:", err);
    } finally {
      setLoadingUsage(false);
    }
  };

  const closeReplaceModal = () => {
    if (replacing) return;
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
    setReplaceAsset(null);
    setReplaceFile(null);
    setReplacePreviewUrl(null);
  };

  const openReplaceModal = (asset: MediaAsset) => {
    if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
    setReplaceAsset(asset);
    setReplaceFile(null);
    setReplacePreviewUrl(null);
    setActiveMenuId(null);
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceAsset || !replaceFile) return;

    setReplacing(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", replaceFile);

    try {
      const res = await fetch(`/api/v1/admin/cms/media/${replaceAsset.id}/replace`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || errJson.error || "Replacement failed");
      }

      toast.success(`Replaced file for "${replaceAsset.originalFilename}".`, {
        title: "Image Replaced",
      });
      if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
      setReplaceAsset(null);
      setReplaceFile(null);
      setReplacePreviewUrl(null);
      await fetchMedia({ silent: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Replacement failed";
      setError(message);
      toast.error(message, { title: "Replace Failed" });
    } finally {
      setReplacing(false);
    }
  };

  const openDeleteModal = async (asset: MediaAsset) => {
    setDeleteAsset(asset);
    setDeleteUsage(null);
    setCheckingDeleteUsage(true);
    setActiveMenuId(null);

    try {
      const res = await fetch(`/api/v1/admin/cms/media/${asset.id}`);
      if (res.ok) {
        const json = await res.json();
        setDeleteUsage(json.data?.usage || null);
      }
    } catch (err) {
      console.warn("Failed to check delete usage:", err);
    } finally {
      setCheckingDeleteUsage(false);
    }
  };

  const handleConfirmDelete = async (forceArchive = false) => {
    if (!deleteAsset) return;

    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/cms/media/${deleteAsset.id}?forceArchive=${forceArchive}`,
        { method: "DELETE" },
      );

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || errJson.error || "Delete failed");
      }

      toast.success(
        forceArchive
          ? `Archived "${deleteAsset.originalFilename}" to preserve historical revisions.`
          : `Permanently deleted "${deleteAsset.originalFilename}".`,
        { title: forceArchive ? "Archived" : "Deleted" },
      );

      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deleteAsset.id);
        return next;
      });

      setDeleteAsset(null);
      await fetchMedia({ silent: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Delete failed";
      setError(message);
      toast.error(message, { title: "Delete Failed" });
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id: string, e: React.MouseEvent | React.ChangeEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOnPageSelected =
    assets.length > 0 && assets.every((asset) => selectedIds.has(asset.id));

  const handleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const asset of assets) next.delete(asset.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const asset of assets) next.add(asset.id);
        return next;
      });
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.size === 0) return;

    setBulkDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/cms/media/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error?.message || errJson.error || "Bulk delete failed");
      }

      const json = await res.json();
      const result = (json.data || json) as BulkDeleteResult;
      setBulkResult(result);

      if (result.deleted && result.deleted.length > 0) {
        toast.success(`Deleted ${result.deleted.length} unreferenced asset(s).`, {
          title: "Bulk Delete Complete",
        });
      }
      if (result.blocked && result.blocked.length > 0) {
        toast.warning(
          `${result.blocked.length} asset(s) were kept because they are actively referenced in CMS content.`,
          { title: "In-Use Assets Protected" },
        );
      }

      setSelectedIds(new Set());
      await fetchMedia({ silent: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Bulk delete failed";
      setError(message);
      toast.error(message, { title: "Bulk Delete Failed" });
    } finally {
      setBulkDeleting(false);
    }
  };

  const clearFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setFormatFilter("all");
    setPage(1);
  };

  const paginationWindow = useMemo(
    () => buildPaginationWindow(page, totalPages),
    [page, totalPages],
  );

  if (initialLoading) {
    return <MediaLibrarySkeleton />;
  }

  const hasActiveFilters = Boolean(searchInput.trim() || formatFilter !== "all");
  const startItem = total === 0 ? 0 : (page - 1) * PAGE_LIMIT + 1;
  const endItem = Math.min(total, page * PAGE_LIMIT);

  return (
    <div className={MEDIA_PAGE_CONTAINER_CLASS}>
      {/* Sticky Page Header */}
      <header className={MEDIA_HEADER_SHELL_CLASS}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-medium tracking-tight text-[var(--foreground)]">
                CMS Media Library
              </h1>
              <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--foreground)]">
                {total} {total === 1 ? "asset" : "assets"}
              </span>
              <Link
                href="/admin/information"
                className="inline-flex items-center rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
              >
                ← Information
              </Link>
              <Link
                href="/admin/information/editor"
                className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                Visual Page Builder
              </Link>
            </div>
            <p className="mt-1 max-w-2xl text-xs sm:text-sm font-normal text-[var(--muted-foreground)] leading-relaxed">
              Upload, organize, inspect usage references, and manage responsive imagery across Homyz storefronts.
            </p>
          </div>

          {canUpload && (
            <div className="shrink-0">
              <label
                className={`inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-xs sm:text-sm font-medium text-white shadow-xs transition hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 ${
                  uploading ? "pointer-events-none opacity-65" : "cursor-pointer"
                }`}
              >
                {uploading ? (
                  <SpinnerIcon className="size-4" />
                ) : (
                  <svg
                    className="size-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                    />
                  </svg>
                )}
                <span className="max-w-[200px] truncate">
                  {uploading ? `Uploading${uploadFilename ? ` ${uploadFilename}` : "…"}` : "Upload New Image"}
                </span>
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/svg+xml"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>
          )}
        </div>
      </header>

      {/* Dismissible Inline Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span className="break-words font-medium">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-lg p-1 text-rose-600 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50 cursor-pointer"
            aria-label="Dismiss error"
          >
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Search & Format Filters */}
      <div className={MEDIA_CONTROLS_CARD_CLASS}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-xl">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              placeholder="Search by filename, title, or alt text…"
              aria-label="Search media assets"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 pl-10 pr-9 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition focus:border-zinc-900 focus:bg-[var(--surface)] focus:outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:border-amber-400 dark:focus:ring-amber-400"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearchQuery("");
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by image format">
            {FORMAT_FILTERS.map((fmt) => {
              const active = formatFilter === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFormatFilter(fmt.id);
                    setPage(1);
                  }}
                  className={`h-9 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    active
                      ? "bg-zinc-900 text-white shadow-xs dark:bg-amber-400 dark:text-zinc-950"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {fmt.label}
                </button>
              );
            })}
            <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />
            {STATUS_FILTERS.map((st) => {
              const active = statusFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatusFilter(st.id);
                    setPage(1);
                  }}
                  className={`h-9 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-emerald-700 text-white shadow-xs"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Media Canvas */}
      <div className={MEDIA_CANVAS_CARD_CLASS}>
        {/* Selection & Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[var(--foreground)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allOnPageSelected}
                onChange={handleSelectAll}
                disabled={assets.length === 0}
                className="size-4 rounded border-[var(--border)] accent-zinc-900 dark:accent-amber-400 cursor-pointer disabled:opacity-40"
              />
              <span>Select All on Page ({assets.length})</span>
            </label>

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-900/15 bg-zinc-900 px-3 py-1.5 text-xs text-white shadow-xs dark:border-amber-400/30 dark:bg-zinc-800">
                <span className="font-medium tabular-nums">
                  {selectedIds.size} selected
                </span>
                <span className="text-zinc-500" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-zinc-300 hover:text-white underline-offset-2 hover:underline cursor-pointer"
                >
                  Clear
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkResult(null);
                      setShowBulkDeleteModal(true);
                    }}
                    className="ml-1 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-rose-700 cursor-pointer"
                  >
                    <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" />
                    </svg>
                    Delete Selected
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)] tabular-nums">
            {gridLoading && <SpinnerIcon className="size-3.5" />}
            <span>
              Showing Page {page} of {totalPages} · {total} {total === 1 ? "asset" : "assets"}
            </span>
          </div>
        </div>

        {/* Grid / Loading / Empty States */}
        {gridLoading ? (
          <MediaGridCardsSkeleton count={12} />
        ) : assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-secondary)]/35 px-6 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] shadow-2xs">
              {hasActiveFilters ? (
                <svg className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
              ) : (
                <svg className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              )}
            </div>
            <h2 className="mt-4 text-base font-medium text-[var(--foreground)]">
              {hasActiveFilters ? "No media assets match your filters" : "Your CMS media library is empty"}
            </h2>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-[var(--muted-foreground)]">
              {hasActiveFilters
                ? "Try adjusting your search keywords or switching the image format filter."
                : "Upload high-resolution JPEG, PNG, WebP, or AVIF assets for banners, campaigns, and destinations."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                canUpload && (
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="h-9 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
                  >
                    Upload First Image
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className={MEDIA_GRID_CLASS}>
            {assets.map((asset, index) => {
              const isSelected = selectedIds.has(asset.id);
              const isBroken = brokenImageIds.has(asset.id);
              const refCount = asset.usage?.totalReferences ?? asset._count?.references ?? 0;
              const activeCount = asset.usage?.activeCount ?? refCount;
              const historicalCount = asset.usage?.historicalCount ?? 0;
              const isReferenced = refCount > 0;
              const isContainThumb = shouldContainThumbnail(asset);
              const thumbUrl = getPreferredVariantUrl(asset, "thumbnail");
              const formatTag = asset.mimeType.split("/")[1]?.toUpperCase() || "IMG";
              const isMenuOpen = activeMenuId === asset.id;
              const displayName = asset.title || asset.originalFilename;
              const openDownward = index < 6;

              return (
                <div
                  key={asset.id}
                  className={`group relative flex flex-col rounded-2xl border bg-[var(--surface)] transition-all ${
                    isMenuOpen ? "z-30" : "z-0"
                  } ${
                    isSelected
                      ? "border-zinc-900 ring-2 ring-zinc-900/15 shadow-sm dark:border-amber-400 dark:ring-amber-400/20"
                      : "border-[var(--border)] hover:border-zinc-400 hover:shadow-sm dark:hover:border-zinc-600"
                  }`}
                >
                  {/* Thumbnail Area */}
                  <div
                    onClick={() => setViewAsset(asset)}
                    className={`relative aspect-[4/3] w-full overflow-hidden rounded-t-[15px] cursor-pointer ${
                      isContainThumb
                        ? "bg-[repeating-conic-gradient(#f4f4f5_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-4"
                        : "bg-[var(--surface-secondary)]"
                    }`}
                  >
                    {!isBroken ? (
                      <img
                        src={thumbUrl}
                        alt={asset.altText || displayName}
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                          setBrokenImageIds((prev) => new Set(prev).add(asset.id));
                        }}
                        className={`h-full w-full transition duration-300 ${
                          isContainThumb
                            ? "object-contain"
                            : "object-cover group-hover:scale-[1.03]"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center text-[var(--muted-foreground)]">
                        <svg className="size-7 opacity-60" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span className="text-[11px] font-medium">Image missing</span>
                      </div>
                    )}

                    {/* Subtle hover scrim */}
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      aria-hidden="true"
                    />

                    {/* Selection Checkbox (top-left) */}
                    <div
                      onClick={(e) => toggleSelect(asset.id, e)}
                      className={`absolute top-2.5 left-2.5 z-10 flex size-7 items-center justify-center rounded-lg border border-black/10 bg-white/95 shadow-xs backdrop-blur-xs transition dark:border-white/15 dark:bg-zinc-900/90 cursor-pointer ${
                        isSelected
                          ? "opacity-100"
                          : "opacity-90 sm:opacity-80 group-hover:opacity-100"
                      }`}
                      title={isSelected ? "Deselect asset" : "Select asset"}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        aria-label={`Select ${displayName}`}
                        className="size-3.5 rounded border-zinc-300 accent-zinc-900 dark:accent-amber-400 cursor-pointer"
                      />
                    </div>

                    {/* Usage Badge (top-right) */}
                    <div className="absolute top-2.5 right-2.5 z-10">
                      {isReferenced ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openUsageModal(asset);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-white shadow-xs backdrop-blur-xs transition cursor-pointer ${
                            activeCount > 0
                              ? "bg-sky-600/95 hover:bg-sky-700"
                              : "bg-amber-600/95 hover:bg-amber-700"
                          }`}
                          title={
                            activeCount > 0
                              ? `${activeCount} active reference(s)${historicalCount > 0 ? ` · ${historicalCount} historical revision(s)` : ""}`
                              : `Referenced by ${historicalCount} historical revision(s)`
                          }
                        >
                          <span className="size-1.5 rounded-full bg-white/90" aria-hidden="true" />
                          <span>
                            {activeCount > 0
                              ? `${activeCount} active${historicalCount > 0 ? ` · ${historicalCount} rev` : ""}`
                              : `${historicalCount} rev`}
                          </span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2 py-0.5 text-[10px] font-medium text-white shadow-xs backdrop-blur-xs">
                          <span className="size-1.5 rounded-full bg-white/90" aria-hidden="true" />
                          <span>Unused</span>
                        </span>
                      )}
                    </div>

                    {/* Quick Preview Pill on Hover */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewAsset(asset);
                      }}
                      className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-medium text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                      aria-label={`Quick preview ${displayName}`}
                    >
                      <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                      </svg>
                      <span>Preview</span>
                    </button>
                  </div>

                  {/* Card Footer */}
                  <div className="flex flex-1 items-start justify-between gap-2 border-t border-[var(--border-subtle)] p-3">
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-medium leading-snug text-[var(--foreground)]"
                        title={displayName}
                      >
                        {displayName}
                      </p>
                      <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-[var(--muted-foreground)]">
                        {formatTag} · {formatBytes(asset.size)}
                        {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
                      </p>
                    </div>

                    {/* Overflow Actions Menu */}
                    <div className="relative shrink-0 media-menu-container">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuId(isMenuOpen ? null : asset.id);
                        }}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        aria-label={`Actions for ${displayName}`}
                        className={`flex size-7 items-center justify-center rounded-lg border transition cursor-pointer ${
                          isMenuOpen
                            ? "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)]"
                            : "border-transparent text-[var(--muted-foreground)] hover:border-[var(--border)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        <svg className="size-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                        </svg>
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className={`absolute right-0 ${
                            openDownward ? "top-full mt-1.5" : "bottom-full mb-1.5"
                          } z-50 w-48 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 text-xs shadow-xl`}
                        >
                          <div className="py-0.5">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setViewAsset(asset);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                            >
                              <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                              <span>View Image</span>
                            </button>

                            {canEdit && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => openEditModal(asset)}
                                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                              >
                                <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                <span>Edit Details</span>
                              </button>
                            )}

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                void handleCopyUrl(asset.url, asset.id);
                                setActiveMenuId(null);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                            >
                              <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <rect x="9" y="9" width="13" height="13" rx="2" />
                                <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                              </svg>
                              <span>{copiedId === asset.id ? "Copied URL!" : "Copy Image URL"}</span>
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void openUsageModal(asset)}
                              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                            >
                              <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
                              </svg>
                              <span>View Usage ({refCount})</span>
                            </button>
                          </div>

                          {(canUpload || canDelete) && (
                            <div className="py-0.5">
                              {canUpload && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => openReplaceModal(asset)}
                                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                                >
                                  <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M23 4v6h-6M1 20v-6h6" />
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
                                  </svg>
                                  <span>Replace Image</span>
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void openDeleteModal(asset)}
                                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" />
                                  </svg>
                                  <span>Delete Image</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination & Range Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs">
          <span className="tabular-nums text-[var(--muted-foreground)]">
            Showing <span className="font-medium text-[var(--foreground)]">{startItem}</span>–
            <span className="font-medium text-[var(--foreground)]">{endItem}</span> of{" "}
            <span className="font-medium text-[var(--foreground)]">{total}</span> total assets
          </span>

          {totalPages > 1 && (
            <nav className="flex flex-wrap items-center gap-1.5" aria-label="Media pagination">
              <button
                type="button"
                disabled={page <= 1 || gridLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>

              <div className="hidden sm:flex items-center gap-1">
                {paginationWindow.map((entry, idx) =>
                  entry === "ellipsis" ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 text-[var(--muted-foreground)]"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => setPage(entry)}
                      disabled={gridLoading}
                      aria-current={entry === page ? "page" : undefined}
                      className={`inline-flex size-8 items-center justify-center rounded-xl text-xs font-medium tabular-nums transition cursor-pointer ${
                        entry === page
                          ? "bg-zinc-900 text-white dark:bg-amber-400 dark:text-zinc-950"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-secondary)]"
                      }`}
                    >
                      {entry}
                    </button>
                  ),
                )}
              </div>

              <span className="sm:hidden px-2 font-medium tabular-nums text-[var(--foreground)]">
                {page} / {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages || gridLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </nav>
          )}
        </div>
      </div>

      {/* MODAL 1: VIEW FULL IMAGE LIGHTBOX */}
      {viewAsset && (
        <ModalOverlay
          onClose={() => setViewAsset(null)}
          aria-labelledby="view-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div className="min-w-0">
                <h3 id="view-media-title" className="truncate text-base font-medium text-[var(--foreground)]">
                  {viewAsset.title || viewAsset.originalFilename}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)]">
                  {viewAsset.mimeType} · {formatBytes(viewAsset.size)}
                  {viewAsset.width && viewAsset.height ? ` · ${viewAsset.width}×${viewAsset.height}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewAsset(null)}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close preview"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex max-h-[60vh] items-center justify-center overflow-auto bg-zinc-950 p-6">
              <img
                src={viewAsset.url}
                alt={viewAsset.altText || viewAsset.title || "Full Media"}
                className="max-h-[55vh] max-w-full rounded-lg object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-secondary)]/60 p-4 text-xs">
              <div className="max-w-md truncate font-mono text-[var(--muted-foreground)]">
                Path: {viewAsset.url}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl(viewAsset.url, viewAsset.id)}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 font-medium text-[var(--foreground)] shadow-2xs transition hover:bg-[var(--surface-secondary)] cursor-pointer"
                >
                  {copiedId === viewAsset.id ? "Copied!" : "Copy URL"}
                </button>
                <a
                  href={viewAsset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center rounded-xl bg-zinc-900 px-3.5 font-medium text-white shadow-xs transition hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
                >
                  Open in New Tab
                </a>
              </div>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL 2: EDIT METADATA & MULTILINGUAL ALT TEXT */}
      {editAsset && (
        <ModalOverlay
          onClose={() => !savingEdit && setEditAsset(null)}
          aria-labelledby="edit-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 id="edit-media-title" className="text-base font-medium text-[var(--foreground)]">
                  Edit Media Details
                </h3>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Update image title and accessibility alt texts
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingEdit && setEditAsset(null)}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="mb-1.5 block font-medium text-[var(--foreground)]">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-medium text-[var(--foreground)]">
                  Primary Alt Text (English)
                </label>
                <textarea
                  rows={2}
                  value={editAltText}
                  onChange={(e) => setEditAltText(e.target.value)}
                  placeholder="Describe image for screen readers and SEO…"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <span className="block font-medium text-[var(--foreground)]">
                  Multilingual Alt Texts (Optional)
                </span>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--muted-foreground)]">
                    العربية (Arabic - RTL)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={editAltTexts.ar || ""}
                    onChange={(e) => setEditAltTexts({ ...editAltTexts, ar: e.target.value })}
                    placeholder="وصف الصورة بالعربية..."
                    className="h-9 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => setEditAsset(null)}
                  disabled={savingEdit}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 font-medium text-white shadow-xs transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
                >
                  {savingEdit && <SpinnerIcon />}
                  {savingEdit ? "Saving…" : "Save Details"}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL 3: VIEW USAGE DETAILS */}
      {usageAsset && (
        <ModalOverlay
          onClose={() => setUsageAsset(null)}
          aria-labelledby="usage-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[85vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="min-w-0 pr-3">
                <h3 id="usage-media-title" className="text-base font-medium text-[var(--foreground)]">
                  Media Usage Analysis
                </h3>
                <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
                  Referencing CMS items for &ldquo;{usageAsset.originalFilename}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUsageAsset(null)}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {loadingUsage ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted-foreground)]">
                <SpinnerIcon />
                <span>Scanning CMS revisions and publications…</span>
              </div>
            ) : !usageData || usageData.totalReferences === 0 ? (
              <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex items-center gap-1.5 font-medium">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  No Active References Found
                </div>
                <p>
                  This image is not currently referenced in any CMS content, banners, or pages. It is safe to delete.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/60 p-3">
                    <span className="block text-lg font-medium tabular-nums text-[var(--foreground)]">
                      {usageData.livePublishedCount}
                    </span>
                    <span className="text-[10px] font-medium uppercase text-[var(--muted-foreground)]">
                      Live Published
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/60 p-3">
                    <span className="block text-lg font-medium tabular-nums text-[var(--foreground)]">
                      {usageData.currentDraftCount}
                    </span>
                    <span className="text-[10px] font-medium uppercase text-[var(--muted-foreground)]">
                      Current Drafts
                    </span>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/60 p-3">
                    <span className="block text-lg font-medium tabular-nums text-[var(--foreground)]">
                      {usageData.historicalCount}
                    </span>
                    <span className="text-[10px] font-medium uppercase text-[var(--muted-foreground)]">
                      Historical
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    Referencing Items
                  </span>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {usageData.references.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/40 p-2.5 text-xs transition hover:bg-[var(--surface-secondary)]"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/admin/cms/${item.contentId}`}
                            className="block truncate font-medium text-[var(--foreground)] hover:underline"
                          >
                            {item.contentTitle}
                          </Link>
                          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                            {item.contentType} · Rev #{item.versionNumber} ({item.locale.toUpperCase()})
                          </span>
                        </div>

                        <div className="shrink-0">
                          {item.isLivePublished && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                              LIVE STOREFRONT
                            </span>
                          )}
                          {item.isCurrentDraft && !item.isLivePublished && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                              ACTIVE DRAFT
                            </span>
                          )}
                          {item.isHistorical && (
                            <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
                              HISTORICAL REV
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setUsageAsset(null)}
                className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL 4: REPLACE MEDIA ASSET */}
      {replaceAsset && (
        <ModalOverlay
          onClose={closeReplaceModal}
          aria-labelledby="replace-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 id="replace-media-title" className="text-base font-medium text-[var(--foreground)]">
                  Replace Media Asset
                </h3>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Swaps the image file while preserving all existing CMS references
                </p>
              </div>
              <button
                type="button"
                onClick={closeReplaceModal}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleReplaceSubmit} className="space-y-4 text-xs">
              <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <span className="block font-medium">Important Notice</span>
                <p>
                  Replacing this asset updates its image safely without breaking references across live banners or revisions.
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="size-20 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]">
                  <img
                    src={replacePreviewUrl || replaceAsset.url}
                    alt="Replacement preview"
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <label className="mb-1.5 block font-medium text-[var(--foreground)]">
                    Select Replacement Image
                  </label>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        if (replacePreviewUrl) URL.revokeObjectURL(replacePreviewUrl);
                        setReplaceFile(f);
                        setReplacePreviewUrl(URL.createObjectURL(f));
                      }
                    }}
                    className="w-full text-xs text-[var(--muted-foreground)] file:mr-2.5 file:rounded-lg file:border-0 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-zinc-800 dark:file:bg-amber-400 dark:file:text-zinc-950 cursor-pointer"
                  />
                  {replaceFile && (
                    <p className="mt-1.5 truncate text-[11px] text-[var(--muted-foreground)]">
                      New: {replaceFile.name} ({formatBytes(replaceFile.size)})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={closeReplaceModal}
                  disabled={replacing}
                  className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!replaceFile || replacing}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 font-medium text-white shadow-xs transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
                >
                  {replacing && <SpinnerIcon />}
                  {replacing ? "Replacing…" : "Confirm Replacement"}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL 5: DELETE CONFIRMATION & SAFETY GUARD */}
      {deleteAsset && (
        <ModalOverlay
          onClose={() => !deleting && setDeleteAsset(null)}
          aria-labelledby="delete-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="min-w-0 pr-3">
                <h3 id="delete-media-title" className="text-base font-medium text-[var(--foreground)]">
                  Delete Media Asset
                </h3>
                <p className="truncate text-xs text-[var(--muted-foreground)]">
                  {deleteAsset.originalFilename}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteAsset(null)}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {checkingDeleteUsage ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]">
                <SpinnerIcon />
                <span>Verifying CMS references and safety guardrails…</span>
              </div>
            ) : deleteUsage &&
              (deleteUsage.livePublishedCount > 0 ||
                deleteUsage.currentDraftCount > 0 ||
                deleteUsage.scheduledCount > 0) ? (
              <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="size-2.5 rounded-full bg-rose-600" />
                  Deletion Blocked: Asset in Active Use
                </div>
                <p>
                  This image is currently used by{" "}
                  <span className="font-medium">
                    {deleteUsage.livePublishedCount +
                      deleteUsage.currentDraftCount +
                      deleteUsage.scheduledCount}
                  </span>{" "}
                  active CMS item(s).
                </p>
                <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-rose-200 bg-white/70 p-2.5 dark:border-rose-900/60 dark:bg-zinc-900/50">
                  {deleteUsage.references
                    .filter((r) => r.isLivePublished || r.isCurrentDraft || r.isScheduled)
                    .map((r, i) => (
                      <div key={i} className="truncate text-[11px]">
                        · <span className="font-medium">{r.contentTitle}</span> (
                        {r.isLivePublished ? "LIVE STOREFRONT" : "ACTIVE DRAFT"})
                      </div>
                    ))}
                </div>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  Replace or remove these references in the CMS editor before deleting this file.
                </p>
              </div>
            ) : deleteUsage && deleteUsage.historicalCount > 0 ? (
              <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="size-2.5 rounded-full bg-amber-500" />
                  Protected: Referenced by Historical Revisions
                </div>
                <p>
                  This image is referenced by{" "}
                  <span className="font-medium">{deleteUsage.historicalCount}</span> older
                  historical revision(s). Permanently deleting the file would break snapshot previews and rollback history.
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  You can archive this image to remove it from the active library while preserving historical previews.
                </p>
              </div>
            ) : (
              <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  Safe to Delete
                </div>
                <p>
                  This image has <span className="font-medium">0 references</span> across live content, drafts, and history. It is safe to permanently delete from both the database and storage.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
              <button
                type="button"
                onClick={() => setDeleteAsset(null)}
                disabled={deleting}
                className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>

              {deleteUsage &&
                deleteUsage.historicalCount > 0 &&
                deleteUsage.livePublishedCount === 0 &&
                deleteUsage.currentDraftCount === 0 && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 font-medium text-white shadow-xs transition hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    {deleting && <SpinnerIcon />}
                    {deleting ? "Archiving…" : "Archive from Library"}
                  </button>
                )}

              {deleteUsage && deleteUsage.canPermanentlyDelete && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete(false)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 font-medium text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {deleting && <SpinnerIcon />}
                  {deleting ? "Deleting…" : "Permanently Delete"}
                </button>
              )}
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* MODAL 6: BULK DELETE CONFIRMATION */}
      {showBulkDeleteModal && (
        <ModalOverlay
          onClose={() => !bulkDeleting && setShowBulkDeleteModal(false)}
          aria-labelledby="bulk-delete-media-title"
          className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 id="bulk-delete-media-title" className="text-base font-medium text-[var(--foreground)]">
                  Bulk Delete Management
                </h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {selectedIds.size} asset(s) queued for deletion
                </p>
              </div>
              <button
                type="button"
                onClick={() => !bulkDeleting && setShowBulkDeleteModal(false)}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/60 p-3.5 text-xs text-[var(--muted-foreground)]">
              <span className="block font-medium text-[var(--foreground)]">Safety Guardrail Notice</span>
              <p>
                Each selected asset will be analyzed. Any asset actively in use by live published or draft CMS content will be automatically protected and skipped. Only unreferenced files will be permanently deleted.
              </p>
            </div>

            {bulkResult && (
              <div className="space-y-2 text-xs">
                <span className="block font-medium text-[var(--foreground)]">Operation Results</span>
                <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/70 p-3 text-[var(--foreground)]">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Deleted: {bulkResult.deleted?.length ?? 0} unreferenced asset(s)</span>
                  </div>
                  <div className="flex items-center gap-2 text-sky-700 dark:text-sky-300">
                    <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                    <span>Protected from deletion: {bulkResult.blocked?.length ?? 0} in-use asset(s)</span>
                  </div>
                  {bulkResult.failed && bulkResult.failed.length > 0 && (
                    <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                      <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      <span>Failed: {bulkResult.failed.length} asset(s)</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
              <button
                type="button"
                onClick={() => setShowBulkDeleteModal(false)}
                disabled={bulkDeleting}
                className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
              >
                {bulkResult ? "Done" : "Cancel"}
              </button>

              {!bulkResult && (
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleConfirmBulkDelete()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 font-medium text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {bulkDeleting && <SpinnerIcon />}
                  {bulkDeleting ? "Processing…" : `Confirm Delete (${selectedIds.size})`}
                </button>
              )}
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
