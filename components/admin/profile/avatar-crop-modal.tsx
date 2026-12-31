"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { useLanguage } from "@/lib/i18n/language-context";

interface AvatarCropModalProps {
  file: File;
  onCancel: () => void;
  onUploadComplete: (updatedProfile: unknown) => void;
}

const CROP_VIEWPORT_PX = 280;
const OUTPUT_SIZE_PX = 512;

export function AvatarCropModal({
  file,
  onCancel,
  onUploadComplete,
}: AvatarCropModalProps) {
  const { t } = useLanguage();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setImageUrl(objectUrl));
    return () => {
      cancelAnimationFrame(frame);
      xhrRef.current?.abort();
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const getBaseScale = useCallback(() => {
    if (!naturalSize) return 1;
    // Scale so the shortest side fills the square crop viewport at zoom = 1
    return Math.max(CROP_VIEWPORT_PX / naturalSize.w, CROP_VIEWPORT_PX / naturalSize.h);
  }, [naturalSize]);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, nextZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const scale = getBaseScale() * nextZoom;
      const renderedW = naturalSize.w * scale;
      const renderedH = naturalSize.h * scale;
      const maxX = Math.max(0, (renderedW - CROP_VIEWPORT_PX) / 2);
      const maxY = Math.max(0, (renderedH - CROP_VIEWPORT_PX) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [naturalSize, getBaseScale],
  );

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isUploading || !naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const exportCroppedBlob = async (): Promise<{ blob: Blob; fileName: string; mimeType: string }> => {
    const img = imgRef.current;
    if (!img || !naturalSize) {
      throw new Error(t("admin_profile_crop_load_error", "Unable to load the selected image."));
    }

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE_PX;
    canvas.height = OUTPUT_SIZE_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(t("admin_profile_crop_export_error", "Your browser could not process this image."));
    }

    const scale = getBaseScale() * zoom;
    const ratio = OUTPUT_SIZE_PX / CROP_VIEWPORT_PX;
    const drawnW = naturalSize.w * scale * ratio;
    const drawnH = naturalSize.h * scale * ratio;
    const dx = (OUTPUT_SIZE_PX - drawnW) / 2 + offset.x * ratio;
    const dy = (OUTPUT_SIZE_PX - drawnH) / 2 + offset.y * ratio;

    // Fill white background for JPEG output so transparent regions don't turn black
    const targetMime =
      file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg";
    if (targetMime === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, OUTPUT_SIZE_PX, OUTPUT_SIZE_PX);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, dx, dy, drawnW, drawnH);

    const ext =
      targetMime === "image/png" ? ".png" : targetMime === "image/webp" ? ".webp" : ".jpg";
    const quality = targetMime === "image/png" ? undefined : 0.9;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(t("admin_profile_crop_export_error", "Your browser could not process this image.")));
        },
        targetMime,
        quality,
      );
    });

    const baseName = file.name.replace(/\.[^/.]+$/, "") || "avatar";
    return {
      blob,
      fileName: `${baseName}${ext}`,
      mimeType: targetMime,
    };
  };

  const handleUpload = async () => {
    if (isUploading || !naturalSize || loadError) return;
    setUploadError(null);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const { blob, fileName, mimeType } = await exportCroppedBlob();
      const formData = new FormData();
      formData.append("file", new File([blob], fileName, { type: mimeType }));

      const updatedData = await new Promise<unknown>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open("POST", "/api/v1/admin/profile/avatar");

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            setUploadProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
          }
        };

        xhr.onload = () => {
          xhrRef.current = null;
          let parsed: { success?: boolean; data?: unknown; error?: { message?: string } } | null = null;
          try {
            parsed = JSON.parse(xhr.responseText);
          } catch {
            parsed = null;
          }
          if (xhr.status >= 200 && xhr.status < 300 && parsed?.success && parsed.data) {
            setUploadProgress(100);
            resolve(parsed.data);
          } else {
            reject(
              new Error(
                parsed?.error?.message ||
                  t("admin_profile_avatar_upload_error", "Failed to upload profile photo."),
              ),
            );
          }
        };

        xhr.onerror = () => {
          xhrRef.current = null;
          reject(new Error(t("admin_profile_avatar_upload_error", "Network error while uploading photo.")));
        };

        xhr.onabort = () => {
          xhrRef.current = null;
          reject(new Error(t("admin_profile_avatar_upload_cancelled", "Upload cancelled.")));
        };

        xhr.send(formData);
      });

      onUploadComplete(updatedData);
    } catch (err) {
      setIsUploading(false);
      setUploadProgress(0);
      setUploadError(
        err instanceof Error
          ? err.message
          : t("admin_profile_avatar_upload_error", "Failed to upload profile photo."),
      );
    }
  };

  const scale = getBaseScale() * zoom;
  const renderedW = naturalSize ? naturalSize.w * scale : CROP_VIEWPORT_PX;
  const renderedH = naturalSize ? naturalSize.h * scale : CROP_VIEWPORT_PX;

  return (
    <ModalOverlay
      onClose={isUploading ? undefined : onCancel}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-avatar-crop-title"
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl text-zinc-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4 mb-5">
          <div>
            <h2 id="admin-avatar-crop-title" className="text-base font-medium text-zinc-900">
              {t("admin_profile_crop_title", "Adjust Profile Photo")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t("admin_profile_crop_hint", "Drag to reposition and use the slider to zoom.")}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isUploading}
            aria-label={t("admin_profile_close_dialog", "Close dialog")}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex flex-col items-center gap-4">
          {loadError ? (
            <div className="flex h-[280px] w-[280px] items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-6 text-center text-xs text-rose-700">
              {loadError}
            </div>
          ) : (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: CROP_VIEWPORT_PX, height: CROP_VIEWPORT_PX }}
              className={`relative overflow-hidden rounded-2xl bg-zinc-900 select-none touch-none ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
            >
              {imageUrl && (
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt={t("admin_profile_crop_preview_alt", "Crop preview")}
                  draggable={false}
                  onLoad={(e) => {
                    const target = e.currentTarget;
                    if (!target.naturalWidth || !target.naturalHeight) {
                      setLoadError(t("admin_profile_crop_load_error", "Unable to load the selected image."));
                      return;
                    }
                    setNaturalSize({ w: target.naturalWidth, h: target.naturalHeight });
                    setOffset({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                  onError={() =>
                    setLoadError(t("admin_profile_crop_load_error", "Unable to load the selected image."))
                  }
                  style={{
                    width: renderedW,
                    height: renderedH,
                    transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                  }}
                  className="pointer-events-none absolute left-1/2 top-1/2 max-w-none max-h-none"
                />
              )}

              {/* Circular mask overlay showing the exact avatar crop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90 shadow-[0_0_0_9999px_rgba(9,9,11,0.58)]"
              />
            </div>
          )}

          {/* Zoom slider */}
          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-between text-xs text-zinc-600">
              <label htmlFor="admin-avatar-zoom-range" className="font-medium">
                {t("admin_profile_crop_zoom", "Zoom")}
              </label>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-zinc-500">{zoom.toFixed(1)}×</span>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isUploading || (zoom === 1 && offset.x === 0 && offset.y === 0)}
                  className="text-amber-700 hover:text-amber-800 disabled:text-zinc-300 font-medium cursor-pointer disabled:cursor-not-allowed"
                >
                  {t("admin_profile_crop_reset", "Reset")}
                </button>
              </div>
            </div>
            <input
              id="admin-avatar-zoom-range"
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              disabled={isUploading || Boolean(loadError)}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              className="w-full accent-zinc-900 cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          {isUploading && (
            <div className="w-full space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-zinc-600">
                <span>{t("admin_profile_uploading", "Uploading photo...")}</span>
                <span className="tabular-nums font-medium">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full bg-amber-500 transition-[width] duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {uploadError}
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isUploading}
            className="motion-press inline-flex h-10 items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            {t("admin_profile_cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={() => void handleUpload()}
            disabled={isUploading || !naturalSize || Boolean(loadError)}
            className="motion-press inline-flex h-10 items-center justify-center gap-2 rounded-full bg-zinc-900 px-5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isUploading && (
              <svg aria-hidden="true" className="size-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-90" />
              </svg>
            )}
            <span>{t("admin_profile_save_photo", "Save Photo")}</span>
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
