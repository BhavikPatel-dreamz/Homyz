"use client";

/* eslint-disable @next/next/no-img-element -- media assets may be served from configured media origins. */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import { formatMediaBytes, type MediaAssetSummary } from "../types/media";
import { getPreferredVariantUrl, shouldContainThumbnail } from "@/lib/media/image-display";

const ACCEPT_ATTR = "image/jpeg,image/png,image/webp,image/avif,image/svg+xml";
const MAX_CLIENT_BYTES = 10 * 1024 * 1024;
const FORMAT_OPTIONS = [
  { value: "all", label: "All images" },
  { value: "image/jpeg", label: "JPEG" },
  { value: "image/png", label: "PNG" },
  { value: "image/webp", label: "WebP" },
  { value: "image/avif", label: "AVIF" },
  { value: "image/svg+xml", label: "SVG" },
] as const;

export type SelectedMediaPayload = {
  assetId: string;
  url: string;
  title: string;
  altText: string;
  caption: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  size: number;
};

interface PuckMediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (assets: SelectedMediaPayload[]) => void;
  multiple?: boolean;
  currentUrl?: string;
  currentAssetId?: string;
  title?: string;
  kind?: "cms-media" | "branding" | "homepage";
}

function toPayload(asset: MediaAssetSummary, altOverride?: string, captionOverride?: string): SelectedMediaPayload {
  return {
    assetId: asset.id,
    url: asset.url,
    title: asset.title || asset.originalFilename,
    altText: altOverride !== undefined ? altOverride : (asset.altText || ""),
    caption: captionOverride !== undefined ? captionOverride : (asset.metadata?.caption || ""),
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
    size: asset.size,
  };
}

export function PuckMediaPickerModal({
  isOpen,
  onClose,
  onSelect,
  multiple = false,
  currentUrl,
  currentAssetId,
  title = "Media Library",
  kind = "cms-media",
}: PuckMediaPickerModalProps) {
  const { data: session } = useSession();
  const canUpload = hasPermission(session?.user, PERMISSIONS.CMS_MEDIA_UPLOAD);

  const [assets, setAssets] = useState<MediaAssetSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [mimeFilter, setMimeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedMap, setSelectedMap] = useState<Map<string, MediaAssetSummary>>(new Map());
  const [activeAsset, setActiveAsset] = useState<MediaAssetSummary | null>(null);
  const [altDraft, setAltDraft] = useState("");
  const [captionDraft, setCaptionDraft] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaNotice, setMetaNotice] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Escape closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const fetchAssets = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "24",
        status: "READY",
      });
      if (searchQuery) params.set("search", searchQuery);
      if (mimeFilter !== "all") params.set("mimeType", mimeFilter);

      const response = await fetch(`/api/v1/admin/cms/media?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(json?.error?.message || `Failed to load media (${response.status})`);
      }
      const data = json?.data ?? json;
      const items = Array.isArray(data?.items) ? (data.items as MediaAssetSummary[]) : [];
      setAssets(items);
      setTotal(Number(data?.total ?? items.length));
      setTotalPages(Math.max(1, Number(data?.totalPages ?? 1)));

      setActiveAsset((prev) => {
        if (prev) return items.find((item) => item.id === prev.id) ?? prev;
        const match =
          (currentAssetId && items.find((item) => item.id === currentAssetId))
          || (currentUrl && items.find((item) => item.url === currentUrl))
          || null;
        if (match) {
          setAltDraft(match.altText || "");
          setCaptionDraft(match.metadata?.caption || "");
        }
        return match;
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Could not load media library.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [page, searchQuery, mimeFilter, currentAssetId, currentUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void fetchAssets();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [isOpen, fetchAssets]);

  const selectInspectorAsset = (asset: MediaAssetSummary) => {
    setActiveAsset(asset);
    setAltDraft(asset.altText || "");
    setCaptionDraft(asset.metadata?.caption || "");
    setMetaNotice(null);
  };

  const toggleSelect = (asset: MediaAssetSummary) => {
    selectInspectorAsset(asset);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (!multiple) {
        next.clear();
        next.set(asset.id, asset);
        return next;
      }
      if (next.has(asset.id)) {
        next.delete(asset.id);
      } else {
        next.set(asset.id, asset);
      }
      return next;
    });
  };

  const uploadSingleFile = (file: File): Promise<{ asset: MediaAssetSummary; duplicateOf?: { originalFilename: string } | null }> =>
    new Promise((resolve, reject) => {
      if (file.size <= 0 || file.size > MAX_CLIENT_BYTES) {
        reject(new Error(`"${file.name}" must be between 1 byte and 10 MB.`));
        return;
      }
      const formData = new FormData();
      formData.append("file", file);
      formData.append("title", file.name.replace(/\.[^/.]+$/, ""));
      formData.append("kind", kind);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/v1/admin/cms/media");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        let parsed: { data?: MediaAssetSummary & { duplicateOf?: { originalFilename: string } | null }; error?: { message?: string } | string } | null = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          parsed = null;
        }
        if (xhr.status >= 200 && xhr.status < 300 && parsed?.data) {
          resolve({ asset: parsed.data, duplicateOf: parsed.data.duplicateOf });
          return;
        }
        const message =
          (typeof parsed?.error === "string" ? parsed.error : parsed?.error?.message)
          || `Upload failed (${xhr.status})`;
        reject(new Error(message));
      };
      xhr.onerror = () => reject(new Error(`Network error while uploading "${file.name}".`));
      xhr.send(formData);
    });

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length || !canUpload) return;

    setUploading(true);
    setUploadError(null);
    setDuplicateNotice(null);
    setUploadProgress(0);

    const uploaded: MediaAssetSummary[] = [];
    const errors: string[] = [];
    const dupHints: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      setUploadStatus(`Uploading ${i + 1}/${files.length}: ${file.name}`);
      try {
        const result = await uploadSingleFile(file);
        uploaded.push(result.asset);
        if (result.duplicateOf?.originalFilename) {
          dupHints.push(`"${file.name}" matches existing asset "${result.duplicateOf.originalFilename}".`);
        }
      } catch (cause) {
        errors.push(cause instanceof Error ? cause.message : `Failed to upload "${file.name}".`);
      }
    }

    setUploading(false);
    setUploadStatus(null);
    setUploadProgress(0);

    if (errors.length > 0) setUploadError(errors.join(" "));
    if (dupHints.length > 0) setDuplicateNotice(dupHints.join(" "));
    if (uploaded.length > 0) {
      setPage(1);
      await fetchAssets();
      const first = uploaded[uploaded.length - 1];
      selectInspectorAsset(first);
      setSelectedMap((prev) => {
        const next = multiple ? new Map(prev) : new Map<string, MediaAssetSummary>();
        for (const asset of uploaded) next.set(asset.id, asset);
        return next;
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSaveMetadata = async () => {
    if (!activeAsset || !canUpload || savingMeta) return;
    setSavingMeta(true);
    setMetaNotice(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/media/${encodeURIComponent(activeAsset.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          altText: altDraft,
          caption: captionDraft,
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(json?.error?.message || "Could not save metadata.");
      }
      const updatedAsset: MediaAssetSummary = {
        ...activeAsset,
        altText: altDraft,
        metadata: { ...(activeAsset.metadata || {}), caption: captionDraft },
      };
      setActiveAsset(updatedAsset);
      setAssets((prev) => prev.map((item) => (item.id === updatedAsset.id ? updatedAsset : item)));
      setSelectedMap((prev) => {
        if (!prev.has(updatedAsset.id)) return prev;
        const next = new Map(prev);
        next.set(updatedAsset.id, updatedAsset);
        return next;
      });
      setMetaNotice("Saved to Media Library.");
    } catch (cause) {
      setMetaNotice(cause instanceof Error ? cause.message : "Save failed.");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleConfirm = () => {
    const chosen = Array.from(selectedMap.values());
    if (chosen.length === 0 && activeAsset) {
      onSelect([toPayload(activeAsset, altDraft, captionDraft)]);
      onClose();
      return;
    }
    if (chosen.length === 0) return;
    onSelect(
      chosen.map((asset) =>
        asset.id === activeAsset?.id
          ? toPayload(asset, altDraft, captionDraft)
          : toPayload(asset),
      ),
    );
    onClose();
  };

  if (!isOpen || typeof document === "undefined") return null;

  const selectedCount = selectedMap.size || (activeAsset ? 1 : 0);

  return createPortal(
    <div
      className="hpb-media-modal__backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (canUpload) setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        if (canUpload && event.dataTransfer.files?.length) {
          void handleFiles(event.dataTransfer.files);
        }
      }}
    >
      <div className={`hpb-media-modal${isDragging ? " is-dragging" : ""}`}>
        <div className="hpb-media-modal__header">
          <div>
            <h2>{title}</h2>
            <p>
              {multiple
                ? "Select one or more assets from the centralized Homyz Media Library, or upload new files."
                : "Choose an authorized asset from the centralized Homyz Media Library, or upload a new image."}
            </p>
          </div>
          <button type="button" className="hpb-media-modal__close" onClick={onClose} aria-label="Close media library">
            ×
          </button>
        </div>

        <div className="hpb-media-modal__toolbar">
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search filename, title, or alt text…"
            aria-label="Search media library"
            className="hpb-media-modal__search"
          />
          <select
            value={mimeFilter}
            onChange={(event) => {
              setMimeFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by image format"
            className="hpb-media-modal__select"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="hpb-media-modal__btn"
            onClick={() => void fetchAssets()}
            disabled={loading}
          >
            Refresh
          </button>
          {canUpload && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                multiple={multiple}
                disabled={uploading}
                className="sr-only"
                aria-label="Upload image files"
                onChange={(event) => {
                  if (event.target.files?.length) void handleFiles(event.target.files);
                }}
              />
              <button
                type="button"
                className="hpb-media-modal__btn is-primary"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? `Uploading ${uploadProgress}%…` : "Upload image"}
              </button>
            </>
          )}
        </div>

        {uploading && (
          <div className="hpb-media-modal__progress" role="status">
            <span>{uploadStatus || "Uploading…"}</span>
            <div className="hpb-media-modal__progress-bar">
              <div style={{ width: `${Math.max(6, uploadProgress)}%` }} />
            </div>
          </div>
        )}
        {uploadError && (
          <div className="hpb-media-modal__alert is-error" role="alert">
            {uploadError}
          </div>
        )}
        {duplicateNotice && (
          <div className="hpb-media-modal__alert is-info" role="status">
            {duplicateNotice}
          </div>
        )}

        <div className="hpb-media-modal__body">
          <div className="hpb-media-modal__grid-pane">
            {isDragging && (
              <div className="hpb-media-modal__dropzone">
                <strong>Drop image files to upload</strong>
                <span>JPEG, PNG, WebP, AVIF, or sanitized SVG · max 10 MB</span>
              </div>
            )}

            {error ? (
              <div className="hpb-media-modal__state is-error">
                <p>{error}</p>
                <button type="button" className="hpb-media-modal__btn" onClick={() => void fetchAssets()}>
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="hpb-media-modal__grid" aria-busy="true" aria-label="Loading media assets">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div key={idx} className="hpb-media-modal__skeleton" />
                ))}
              </div>
            ) : assets.length === 0 ? (
              <div className="hpb-media-modal__state">
                <p>No media assets found.</p>
                {canUpload && <span>Upload an image or drop a file anywhere in this dialog.</span>}
              </div>
            ) : (
              <div className="hpb-media-modal__grid">
                {assets.map((asset) => {
                  const isSelected = selectedMap.has(asset.id) || (!selectedMap.size && activeAsset?.id === asset.id);
                  const isCurrent = (currentAssetId && asset.id === currentAssetId) || (currentUrl && asset.url === currentUrl);
                  const isContainThumb = shouldContainThumbnail(asset);
                  const thumbUrl = getPreferredVariantUrl(asset, "thumbnail");
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => toggleSelect(asset)}
                      className={`hpb-media-modal__card${isSelected ? " is-selected" : ""}${isCurrent ? " is-current" : ""}`}
                    >
                      <div className={`hpb-media-modal__thumb${isContainThumb ? " is-contain" : ""}`}>
                        {brokenIds.has(asset.id) ? (
                          <span className="hpb-media-modal__missing">Missing</span>
                        ) : (
                          <img
                            src={thumbUrl}
                            alt={asset.altText || asset.title || asset.originalFilename}
                            loading="lazy"
                            decoding="async"
                            onError={() => setBrokenIds((prev) => new Set(prev).add(asset.id))}
                          />
                        )}
                        {isSelected && <span className="hpb-media-modal__check" aria-hidden="true">✓</span>}
                      </div>
                      <span className="hpb-media-modal__card-name" title={asset.title || asset.originalFilename}>
                        {asset.title || asset.originalFilename}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <aside className="hpb-media-modal__inspector" aria-label="Selected asset details">
            {activeAsset ? (
              <>
                <div className="hpb-media-modal__preview">
                  {brokenIds.has(activeAsset.id) ? (
                    <span className="hpb-media-modal__missing">Asset file unavailable</span>
                  ) : (
                    <img
                      src={getPreferredVariantUrl(activeAsset, "medium")}
                      alt={altDraft || activeAsset.title || activeAsset.originalFilename}
                      decoding="async"
                    />
                  )}
                </div>
                <dl className="hpb-media-modal__meta">
                  <div>
                    <dt>File</dt>
                    <dd>{activeAsset.originalFilename}</dd>
                  </div>
                  <div>
                    <dt>Format / Size</dt>
                    <dd>
                      {activeAsset.mimeType.replace("image/", "").toUpperCase()} · {formatMediaBytes(activeAsset.size)}
                    </dd>
                  </div>
                  {activeAsset.width && activeAsset.height ? (
                    <div>
                      <dt>Dimensions</dt>
                      <dd>{activeAsset.width} × {activeAsset.height} px</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Asset ID</dt>
                    <dd className="hpb-media-modal__mono">{activeAsset.id}</dd>
                  </div>
                </dl>

                <label className="hpb-media-modal__field">
                  <span>Alternative text</span>
                  <input
                    type="text"
                    value={altDraft}
                    onChange={(event) => setAltDraft(event.target.value)}
                    placeholder="Describe this image for screen readers"
                  />
                </label>

                <label className="hpb-media-modal__field">
                  <span>Caption (optional)</span>
                  <input
                    type="text"
                    value={captionDraft}
                    onChange={(event) => setCaptionDraft(event.target.value)}
                    placeholder="Optional caption"
                  />
                </label>

                {canUpload && (
                  <button
                    type="button"
                    className="hpb-media-modal__btn"
                    disabled={savingMeta}
                    onClick={() => void handleSaveMetadata()}
                  >
                    {savingMeta ? "Saving…" : "Save metadata to library"}
                  </button>
                )}
                {metaNotice && <p className="hpb-media-modal__meta-note">{metaNotice}</p>}
              </>
            ) : (
              <div className="hpb-media-modal__inspector-empty">
                <p>Select an asset to inspect details, dimensions, alt text, and caption.</p>
              </div>
            )}
          </aside>
        </div>

        <div className="hpb-media-modal__footer">
          <div className="hpb-media-modal__pagination">
            <span>
              {total} {total === 1 ? "asset" : "assets"} · Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="hpb-media-modal__btn"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            <button
              type="button"
              className="hpb-media-modal__btn"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
          <div className="hpb-media-modal__actions">
            <button type="button" className="hpb-media-modal__btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="hpb-media-modal__btn is-primary"
              disabled={selectedCount === 0}
              onClick={handleConfirm}
            >
              {multiple && selectedCount > 1 ? `Insert ${selectedCount} images` : "Use selected image"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

