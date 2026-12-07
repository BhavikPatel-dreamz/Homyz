"use client";

import React, { useRef, useState } from "react";
import { LoadingIcon } from "@/components/ui/loading-icon";
import {
  DOCUMENT_TYPE_METADATA,
  formatFileSize,
  type HostDocItem,
  type HostingRegistrationType,
} from "./types";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

interface StepVerificationDocumentsProps {
  documents: HostDocItem[];
  registrationType: HostingRegistrationType;
  fieldErrors: Record<string, string>;
  onUploadFile: (
    documentType: string,
    file: File,
    onProgress: (percent: number) => void,
  ) => Promise<void>;
  onRemoveDocument: (documentId: string) => Promise<void>;
}

function getDocumentStatusDisplay(doc: HostDocItem) {
  if (doc.status === "VERIFIED") {
    return {
      label: "Verified",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    };
  }
  if (doc.status === "REJECTED" || doc.resubmissionRequested) {
    return {
      label: "Action required",
      className: "border-rose-200 bg-rose-50 text-rose-800",
    };
  }
  if (doc.status === "EXPIRED") {
    return {
      label: "Expired",
      className: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  return {
    label: "Uploaded · Pending review",
    className: "border-amber-200 bg-[#FEF9EE] text-amber-900",
  };
}

export function StepVerificationDocuments({
  documents,
  registrationType,
  fieldErrors,
  onUploadFile,
  onRemoveDocument,
}: StepVerificationDocumentsProps) {
  const [dragOverType, setDragOverType] = useState<string | null>(null);
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [localErrorByType, setLocalErrorByType] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<HostDocItem | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const isBusinessFlow =
    registrationType === "BUSINESS" || registrationType === "PROPERTY_MANAGER";

  const validateAndUpload = async (docType: string, file: File | undefined | null) => {
    if (!file) return;
    setLocalErrorByType((prev) => {
      const next = { ...prev };
      delete next[docType];
      return next;
    });

    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      setLocalErrorByType((prev) => ({
        ...prev,
        [docType]: "File size must be between 1 byte and 15 MB.",
      }));
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const validExt = ["pdf", "jpg", "jpeg", "png", "webp"].includes(ext);
    if ((file.type && !ALLOWED_MIME_TYPES.has(file.type)) || !validExt) {
      setLocalErrorByType((prev) => ({
        ...prev,
        [docType]: "Unsupported format. Please upload PDF, PNG, JPG, or WEBP.",
      }));
      return;
    }

    setUploadingType(docType);
    setUploadProgress(10);
    try {
      await onUploadFile(docType, file, (pct) => setUploadProgress(pct));
    } catch (err) {
      setLocalErrorByType((prev) => ({
        ...prev,
        [docType]: err instanceof Error ? err.message : "Upload failed. Please try again.",
      }));
    } finally {
      setUploadingType(null);
      setUploadProgress(0);
    }
  };

  const handleConfirmRemove = async (docId: string) => {
    setRemovingId(docId);
    try {
      await onRemoveDocument(docId);
      setConfirmRemoveId(null);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="mx-auto w-full max-w-[780px] space-y-8" aria-labelledby="step-4-heading">
      <div>
        <p className="text-xs font-medium text-[#727272]">Step 4 of 6 · Document verification</p>
        <h1
          id="step-4-heading"
          className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#1F1F1F] sm:text-3xl"
        >
          Verify your information
        </h1>
        <p className="mt-2 text-sm font-normal leading-6 text-[#727272]">
          Upload clear digital copies of your required verification documents. Supported formats: PDF, JPG, PNG, WEBP up to 15 MB per file. Documents are stored privately for authorized review only.
        </p>
      </div>

      {(fieldErrors.governmentId || fieldErrors.proofOfAddress) && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {fieldErrors.governmentId || fieldErrors.proofOfAddress}
        </div>
      )}

      <div className="space-y-4">
        {DOCUMENT_TYPE_METADATA.map((slot) => {
          const existingDoc = documents.find((d) => d.documentType === slot.value) ?? null;
          const isRequired = slot.requiredForAll;
          const isRecommended = Boolean(slot.recommendedForBusiness && isBusinessFlow);
          const isUploadingThis = uploadingType === slot.value;
          const isDragOver = dragOverType === slot.value;
          const docError = localErrorByType[slot.value];
          const statusMeta = existingDoc ? getDocumentStatusDisplay(existingDoc) : null;
          const isImage = Boolean(
            existingDoc?.mimeType?.startsWith("image/") ||
              /\.(png|jpe?g|webp)$/i.test(existingDoc?.fileName || ""),
          );

          return (
            <div
              key={slot.value}
              className={`rounded-2xl border bg-white p-5 transition ${
                existingDoc && (existingDoc.status === "REJECTED" || existingDoc.resubmissionRequested)
                  ? "border-rose-300 bg-rose-50/20"
                  : isDragOver
                    ? "border-[#1F1F1F] bg-[#fbfbfa] ring-1 ring-[#1F1F1F]"
                    : "border-zinc-200/90"
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                if (!isUploadingThis) setDragOverType(slot.value);
              }}
              onDragLeave={() => setDragOverType((prev) => (prev === slot.value ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverType(null);
                const dropped = e.dataTransfer.files?.[0];
                void validateAndUpload(slot.value, dropped);
              }}
            >
              <input
                ref={(el) => {
                  fileInputRefs.current[slot.value] = el;
                }}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="sr-only"
                aria-label={`Upload ${slot.title}`}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  e.currentTarget.value = "";
                  void validateAndUpload(slot.value, chosen);
                }}
              />

              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-medium text-[#1F1F1F]">{slot.title}</h2>
                    {isRequired ? (
                      <span className="rounded-full border border-zinc-200 bg-[#f7f7f6] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1F1F]">
                        Required
                      </span>
                    ) : isRecommended ? (
                      <span className="rounded-full border border-[#FCDF9C] bg-[#FEF9EE] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1F1F]">
                        Recommended for business
                      </span>
                    ) : (
                      <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-normal text-[#727272]">
                        Optional
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-normal leading-5 text-[#727272]">
                    {slot.description}
                  </p>
                </div>

                {statusMeta && (
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                  >
                    {statusMeta.label}
                  </span>
                )}
              </div>

              {/* Rejected instructions if any */}
              {existingDoc && (existingDoc.rejectionReason || existingDoc.resubmissionInstructions) && (
                <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {existingDoc.rejectionReason && (
                    <p className="font-medium">Review note: {existingDoc.rejectionReason}</p>
                  )}
                  {existingDoc.resubmissionInstructions && (
                    <p className="mt-0.5 font-normal text-rose-700">
                      Instructions: {existingDoc.resubmissionInstructions}
                    </p>
                  )}
                </div>
              )}

              {/* Upload progress */}
              {isUploadingThis && (
                <div className="mt-4 rounded-xl border border-zinc-200 bg-[#fbfbfa] p-3.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#1F1F1F]">
                    <span className="inline-flex items-center gap-2">
                      <LoadingIcon className="size-3.5 animate-spin" />
                      Uploading document…
                    </span>
                    <span className="tabular-nums text-[#727272]">{uploadProgress}%</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full rounded-full bg-[#1F1F1F] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Existing uploaded file row OR dropzone */}
              {!isUploadingThis && existingDoc ? (
                <div className="mt-4 flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-[#fbfbfa] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    {isImage ? (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(existingDoc)}
                        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white cursor-pointer"
                        title="Preview uploaded image"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={existingDoc.fileUrl}
                          alt={existingDoc.fileName}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-[#727272]">
                        PDF
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#1F1F1F]">
                        {existingDoc.fileName}
                      </p>
                      <p className="mt-0.5 text-xs font-normal text-[#727272]">
                        {[
                          formatFileSize(existingDoc.fileSize),
                          existingDoc.uploadedAt
                            ? `Uploaded ${new Date(existingDoc.uploadedAt).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                                timeZone: "UTC",
                              })}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isImage ? (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(existingDoc)}
                        className="inline-flex h-8 items-center rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] cursor-pointer"
                      >
                        Preview
                      </button>
                    ) : (
                      <a
                        href={existingDoc.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F]"
                      >
                        Open
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRefs.current[slot.value]?.click()}
                      className="inline-flex h-8 items-center rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-[#1F1F1F] transition hover:border-[#1F1F1F] cursor-pointer"
                    >
                      Replace
                    </button>

                    {confirmRemoveId === existingDoc.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={removingId === existingDoc.id}
                          onClick={() => void handleConfirmRemove(existingDoc.id)}
                          className="inline-flex h-8 items-center rounded-full bg-rose-600 px-3 text-xs font-medium text-white transition hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          {removingId === existingDoc.id ? "Removing…" : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="inline-flex h-8 items-center rounded-full border border-zinc-300 bg-white px-2.5 text-xs font-medium text-[#727272] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(existingDoc.id)}
                        className="inline-flex h-8 items-center rounded-full border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 transition hover:bg-rose-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                !isUploadingThis && (
                  <button
                    type="button"
                    onClick={() => fileInputRefs.current[slot.value]?.click()}
                    className="mt-4 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-[#fbfbfa] px-4 py-6 text-center transition hover:border-[#1F1F1F] hover:bg-zinc-50 cursor-pointer"
                  >
                    <svg className="size-6 text-[#727272]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
                    </svg>
                    <span className="mt-2 text-sm font-medium text-[#1F1F1F]">
                      Drag and drop or choose a file
                    </span>
                    <span className="mt-0.5 text-xs font-normal text-[#727272]">
                      PDF, PNG, JPG, or WEBP · Max 15 MB
                    </span>
                  </button>
                )
              )}

              {docError && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-600">
                  {docError}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Authorized image preview modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDoc.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 pb-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[#1F1F1F]">{previewDoc.fileName}</p>
                <p className="text-xs font-normal text-[#727272]">
                  Private verification document
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="inline-flex h-9 items-center rounded-full border border-zinc-300 px-3.5 text-xs font-medium text-[#1F1F1F] hover:border-[#1F1F1F] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="mt-4 flex max-h-[70dvh] items-center justify-center overflow-auto rounded-2xl bg-[#f7f7f6] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewDoc.fileUrl}
                alt={previewDoc.fileName}
                className="max-h-[64dvh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

