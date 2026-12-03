"use client";

import { Container } from "@/components/ui";
import React, { useState, useRef, useEffect } from "react";
import { StepProgressFooter } from "./step-progress-footer";
import { OnboardingMobileCloseButton } from "./onboarding-mobile-close-button";
import Image from "next/image";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

// Cute Camera SVG Illustration Component
function CameraPlaceholder() {
  return (
    <div className="w-22.5 h-22.5 flex items-center justify-center pointer-events-none">
      <Image src="/images/icons/camera-icon.svg" alt="" width={90} height={90} />
    </div>
  );
}

interface PhotoDropdownMenuProps {
  index: number;
  openMenuIdx: number | null;
  onToggle: (index: number) => void;
  onEdit: (index: number) => void;
  onMakeCover: (index: number) => void;
  onDelete: (index: number) => void;
  t: (key: TranslationKey, valuesOrFallback?: Record<string, string | number | boolean> | string, fallback?: string) => string;
}

function PhotoDropdownMenu({
  index,
  openMenuIdx,
  onToggle,
  onEdit,
  onMakeCover,
  onDelete,
  t,
}: PhotoDropdownMenuProps) {
  const isOpen = openMenuIdx === index;
  return (
    <div
      data-photo-menu="true"
      className="absolute top-3.5 right-3.5"
      style={{ zIndex: isOpen ? 50 : 20 }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle(index);
        }}
        className="w-8 h-8 rounded-full bg-white/90 hover:bg-white text-zinc-800 shadow-[0_2px_4px_rgba(0,0,0,0.18)] hover:shadow-md flex items-center justify-center transition-all cursor-pointer"
        aria-label={t("host_photo_options_aria", "Photo options")}
      >
        <svg className="size-4" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {isOpen && (
        <div className="absolute right-0 top-10 w-48 rounded-2xl bg-white py-2 shadow-[0_4px_20px_rgba(0,0,0,0.15)] border border-zinc-100 z-50 animate-in fade-in zoom-in-95 duration-150">
          <button
            type="button"
            onClick={() => onEdit(index)}
            className="w-full text-left px-4 py-2.5 text-sm font-normal text-[#1F1F1F] hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            {t("host_edit", "Edit")}
          </button>
          {index !== 0 && (
            <button
              type="button"
              onClick={() => onMakeCover(index)}
              className="w-full text-left px-4 py-2.5 text-sm font-normal text-[#1F1F1F] hover:bg-zinc-100 transition-colors cursor-pointer"
            >
              {t("host_make_cover", "Make cover photo")}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(index)}
            className="w-full text-left px-4 py-2.5 text-sm font-normal text-[#1F1F1F] hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            {t("host_delete", "Delete")}
          </button>
        </div>
      )}
    </div>
  );
}

interface StepPhotoManagementProps {
  photos: string[];
  onUpdatePhotos: (photos: string[]) => void;
  onBack: () => void;
  onNext: () => void;
  isLoading?: boolean;
}

export function StepPhotoManagement({
  photos,
  onUpdatePhotos,
  onBack,
  onNext,
  isLoading = false,
}: StepPhotoManagementProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetIdx, setReplaceTargetIdx] = useState<number | null>(null);
  const [openMenuIdx, setOpenMenuIdx] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (openMenuIdx === null) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-photo-menu]")) {
        setOpenMenuIdx(null);
      }
    };
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [openMenuIdx]);

  const uploadFile = async (file: File): Promise<string> => {
    if (!ACCEPTED_IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_FILE_SIZE) {
      throw new Error(t("wizard_photos_err_invalid", "Use JPEG, PNG, WebP, or AVIF photos up to 10 MB each."));
    }
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/v1/upload/listing-photo", {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok || !result || typeof result !== "object" || !("url" in result)) {
      const message =
        result && typeof result === "object" && "error" in result
          ? String((result as { error?: string }).error)
          : t("wizard_photos_err_upload", "Photo upload failed.");
      throw new Error(message);
    }
    return String((result as { url: string }).url);
  };

  // Handle adding new photos with real persistent storage upload
  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const newFiles = Array.from(e.target.files);
    e.target.value = "";
    setIsUploading(true);
    setUploadError(null);
    try {
      const uploadedUrls = await Promise.all(newFiles.map(uploadFile));
      onUpdatePhotos([...photos, ...uploadedUrls]);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : t("wizard_photos_err_upload", "Failed to upload photo(s)."));
    } finally {
      setIsUploading(false);
    }
  };

  // Handle replacing a specific photo at target index with real persistent storage upload
  const handleReplacePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || replaceTargetIdx === null) return;
    const file = e.target.files[0];
    const targetIdx = replaceTargetIdx;
    setReplaceTargetIdx(null);
    e.target.value = "";
    setIsUploading(true);
    setUploadError(null);
    try {
      const persistentUrl = await uploadFile(file);
      const updated = [...photos];
      updated[targetIdx] = persistentUrl;
      onUpdatePhotos(updated);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : t("wizard_photos_err_replace", "Failed to replace photo."));
    } finally {
      setIsUploading(false);
    }
  };

  const triggerReplace = (idx: number) => {
    setOpenMenuIdx(null);
    setReplaceTargetIdx(idx);
    replaceInputRef.current?.click();
  };

  const handleRemovePhoto = (index: number) => {
    setOpenMenuIdx(null);
    const updated = photos.filter((_, idx) => idx !== index);
    onUpdatePhotos(updated);
  };

  const handleSetCoverPhoto = (index: number) => {
    setOpenMenuIdx(null);
    if (index === 0) return;
    const updated = [...photos];
    const [selected] = updated.splice(index, 1);
    updated.unshift(selected);
    onUpdatePhotos(updated);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files);
      setIsUploading(true);
      setUploadError(null);
      try {
        const uploadedUrls = await Promise.all(droppedFiles.map(uploadFile));
        onUpdatePhotos([...photos, ...uploadedUrls]);
      } catch (err: unknown) {
        setUploadError(err instanceof Error ? err.message : t("wizard_photos_err_upload", "Failed to upload dropped photo(s)."));
      } finally {
        setIsUploading(false);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const extraPhotos = photos.slice(5);

  return (
    <main
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      className="step-photo-mngmnt min-h-dvh bg-white pb-8 sm:py-12 lg:pt-25 lg:pb-16"
    >
      <Container>
        <div className="wrapper flex-1 w-full flex flex-col sm:justify-between animate-in fade-in duration-200 min-h-[calc(100dvh-4rem)] sm:min-h-[calc(100dvh-6rem)] lg:min-h-[calc(100dvh-10.25rem)]">
          
          {/* Mobile-only close control shared by onboarding steps.  */}
          <OnboardingMobileCloseButton disabled={isLoading} />

          <div className="max-w-[1006px] mx-auto w-full flex flex-col my-auto">
            {/* Top Header Bar with Title & Plus (+) Button */}
            <div className="flex items-center justify-between w-full mb-8">
              <div>
                <h1 data-aos="fade-up">
                  {t("host_photos_review_title")}
                </h1>
                {uploadError && (
                  <p className="text-xs font-medium text-rose-600 mt-2 bg-rose-50 border border-rose-200 rounded-lg p-2">
                    {uploadError}
                  </p>
                )}
                {isUploading && (
                  <div className="flex items-center gap-2 text-xs font-medium text-amber-700 mt-2 bg-amber-50 border border-amber-200 rounded-lg p-2 animate-pulse">
                    <svg className="animate-spin h-3.5 w-3.5 text-amber-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>{t("host_uploading")}</span>
                  </div>
                )}
              </div>

              {/* Plus (+) Button to Add More Photos */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sm:w-10 sm:h-10 w-8 h-8 rounded-full bg-[#F3F4F5] hover:bg-[#1F1F1F] flex items-center justify-center hover:text-white text-[#1F1F1F] transition-colors duration-300 shadow-2xs cursor-pointer shrink-0"
                title={t("host_add_photos")}
              >
                <svg className="sm:w-5 w-4 sm:h-5 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
              </button>
            </div>

            {/* Hidden File Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={handleAddPhotos}
              onClick={(e) => ((e.target as HTMLInputElement).value = "")}
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleReplacePhoto}
              onClick={(e) => ((e.target as HTMLInputElement).value = "")}
            />

            {/* Primary 5-Photo Collage Layout */}
            <div data-aos="fade-up" data-aos-delay="100" className="grid grid-cols-1 sm:grid-cols-12 sm:gap-6 gap-2 w-full mb-8">
              {/* Left Column: Cover Photo (Slot 0) */}
              <div className="sm:col-span-6">
                <div className="w-full h-72 sm:h-111 sm:rounded-[20px] rounded-[10px] border border-[#727272] hover:border-[#1F1F1F] transition-all duration-300 bg-[#F3F4F5] relative shadow-xs group">
                  {photos[0] ? (
                    <>
                      <div className="absolute inset-0 overflow-hidden sm:rounded-[20px] rounded-[10px]">
                        <img
                          src={photos[0]}
                          alt={t("host_cover_photo", "Cover photo")}
                          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                        />
                      </div>
                      <span className="absolute top-4 left-4 z-10 bg-zinc-900/80 backdrop-blur-xs text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-xs pointer-events-none">
                        {t("host_cover_photo")}
                      </span>
                      <PhotoDropdownMenu
                        index={0}
                        openMenuIdx={openMenuIdx}
                        onToggle={(i) => setOpenMenuIdx(openMenuIdx === i ? null : i)}
                        onEdit={triggerReplace}
                        onMakeCover={handleSetCoverPhoto}
                        onDelete={handleRemovePhoto}
                        t={t}
                      />
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full h-full flex flex-col items-center justify-center cursor-pointer transition-colors hover:bg-[#E9EBFF]"
                    >
                      <CameraPlaceholder />
                      <span className="mt-4 text-base font-normal text-[#727272] block">{t("host_click_add_cover_photo", "Click to add cover photo")}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Right Column: 2x2 Grid (Slots 1, 2, 3, 4) */}
              <div className="sm:col-span-6 grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-[234px_234px] xl:gap-5.5">
                {[1, 2, 3, 4].map((slotIdx) => {
                  const photoUrl = photos[slotIdx];
                  return (
                    <div
                      key={slotIdx}
                      className="relative flex aspect-square w-full items-center justify-center rounded-[10px] sm:rounded-2xl border border-[#727272] hover:border-[#1F1F1F] bg-[#F3F4F5] shadow-xs group xl:h-[210px] xl:w-[234px] xl:aspect-auto"
                    >
                      {photoUrl ? (
                        <>
                          <div className="absolute inset-0 overflow-hidden rounded-[10px] sm:rounded-2xl">
                            <img
                              src={photoUrl}
                              alt={t("host_photo_numbered_alt", { num: slotIdx + 1 }, `Photo ${slotIdx + 1}`)}
                              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                            />
                          </div>
                          <PhotoDropdownMenu
                            index={slotIdx}
                            openMenuIdx={openMenuIdx}
                            onToggle={(i) => setOpenMenuIdx(openMenuIdx === i ? null : i)}
                            onEdit={triggerReplace}
                            onMakeCover={handleSetCoverPhoto}
                            onDelete={handleRemovePhoto}
                            t={t}
                          />
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label={t("host_add_photos", "Add photos")}
                          className="w-full h-full flex flex-col items-center justify-center cursor-pointer transition-colors hover:bg-[#E9EBFF]"
                        >
                          <CameraPlaceholder />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Additional Photos Section (If more than 5 photos uploaded) */}
            {extraPhotos.length > 0 && (
              <div className="w-full mt-4">
                <h3 className="text-base font-medium text-[#1f1f1f] mb-3">{t("host_additional_photos", { count: extraPhotos.length }, `Additional photos (${extraPhotos.length})`)}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 w-full">
                  {extraPhotos.map((url, idx) => {
                    const actualIdx = idx + 5;
                    return (
                      <div
                        key={actualIdx}
                        className="relative rounded-2xl border border-zinc-200 aspect-square group bg-zinc-50"
                      >
                        <div className="absolute inset-0 overflow-hidden rounded-2xl">
                          <img
                            src={url}
                            alt={t("host_photo_extra_alt", { num: idx + 1 }, `Extra photo ${idx + 1}`)}
                            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                          />
                        </div>
                        <PhotoDropdownMenu
                          index={actualIdx}
                          openMenuIdx={openMenuIdx}
                          onToggle={(i) => setOpenMenuIdx(openMenuIdx === i ? null : i)}
                          onEdit={triggerReplace}
                          onMakeCover={handleSetCoverPhoto}
                          onDelete={handleRemovePhoto}
                          t={t}
                        />
                      </div>
                    );
                  })}
                  {/* Extra Add Slot */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 hover:bg-zinc-100/80 flex flex-col items-center justify-center aspect-square text-[#727272] cursor-pointer transition-colors"
                  >
                    <span className="text-2xl font-medium mb-1">
                      <Image
                        src="/images/icons/add-icon.svg"
                        alt=""
                        width={25}
                        height={25}
                        className="object-contain"
                      />
                    </span>
                    <span className="text-base font-medium mt-2">{t("host_add_photo", "Add More")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <StepProgressFooter
            currentStep={3}
            totalSteps={6}
            onBack={onBack}
            onNext={onNext}
            isLoading={isLoading || isUploading}
          />
        </div>
      </Container>
    </main>
  );
}
