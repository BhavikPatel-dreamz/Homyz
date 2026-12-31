"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "@/components/ui/toast";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminStatusBadge } from "@/components/admin/ui/admin-status-badge";
import { COUNTRY_CODES, splitPhoneForInputs } from "@/lib/auth/country-codes";
import { isValidE164Phone, normalizePhone } from "@/lib/auth/normalization";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  ADMIN_AVATAR_ALLOWED_MIME_TYPES,
  ADMIN_AVATAR_MAX_BYTES,
} from "@/lib/validation/admin-profile";
import type { AdminSelfProfileDTO } from "@/services/admin-profile.service";
import { AvatarCropModal } from "./avatar-crop-modal";

interface AdminProfileClientProps {
  initialProfile: AdminSelfProfileDTO;
}

interface FormState {
  firstName: string;
  lastName: string;
  countryCode: string;
  localPhone: string;
  jobTitle: string;
}

type FieldErrors = Partial<Record<"firstName" | "lastName" | "phone" | "jobTitle", string>>;

function buildFormFromProfile(profile: AdminSelfProfileDTO): FormState {
  const split = profile.phone ? splitPhoneForInputs(profile.phone) : { code: "+966", local: "" };
  const hasKnownCode = COUNTRY_CODES.some((c) => c.code === split.code);
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    countryCode: hasKnownCode ? split.code : "+966",
    localPhone: split.local,
    jobTitle: profile.jobTitle ?? "",
  };
}

function getInitials(fullName: string, email: string): string {
  const source = (fullName || email || "A").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return source.charAt(0).toUpperCase();
}

function dispatchHeaderSync(profile: AdminSelfProfileDTO) {
  window.dispatchEvent(
    new CustomEvent("homyz:admin-profile-updated", {
      detail: {
        name: profile.fullName,
        email: profile.email,
        image: profile.image,
        assignedRoleName: profile.assignedRoleName,
      },
    }),
  );
}

const ALLOWED_MIME_SET = new Set<string>(ADMIN_AVATAR_ALLOWED_MIME_TYPES);

export function AdminProfileClient({ initialProfile }: AdminProfileClientProps) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { update: updateSession } = useSession();

  const [profile, setProfile] = useState<AdminSelfProfileDTO>(initialProfile);
  const [form, setForm] = useState<FormState>(() => buildFormFromProfile(initialProfile));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [avatarFileToCrop, setAvatarFileToCrop] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const baselineForm = useMemo(() => buildFormFromProfile(profile), [profile]);

  const normalizedPhoneValue = useMemo(() => {
    const digits = form.localPhone.trim();
    if (!digits) return null;
    if (digits.startsWith("+") || digits.startsWith("00")) {
      return normalizePhone(digits);
    }
    return normalizePhone(`${form.countryCode}${digits}`);
  }, [form.countryCode, form.localPhone]);

  const baselineNormalizedPhone = useMemo(() => {
    const digits = baselineForm.localPhone.trim();
    if (!digits) return null;
    if (digits.startsWith("+") || digits.startsWith("00")) {
      return normalizePhone(digits);
    }
    return normalizePhone(`${baselineForm.countryCode}${digits}`);
  }, [baselineForm.countryCode, baselineForm.localPhone]);

  const isDirty = useMemo(() => {
    return (
      form.firstName.trim() !== baselineForm.firstName.trim() ||
      form.lastName.trim() !== baselineForm.lastName.trim() ||
      normalizedPhoneValue !== baselineNormalizedPhone ||
      form.jobTitle.trim() !== baselineForm.jobTitle.trim()
    );
  }, [form, baselineForm, normalizedPhoneValue, baselineNormalizedPhone]);

  const validationErrors = useMemo<FieldErrors>(() => {
    const errors: FieldErrors = {};
    const first = form.firstName.trim();
    const last = form.lastName.trim();
    const title = form.jobTitle.trim();

    if (!first) {
      errors.firstName = t("admin_profile_err_first_required", "First name is required.");
    } else if (first.length > 60) {
      errors.firstName = t("admin_profile_err_first_max", "First name must be 60 characters or fewer.");
    }

    if (!last) {
      errors.lastName = t("admin_profile_err_last_required", "Last name is required.");
    } else if (last.length > 60) {
      errors.lastName = t("admin_profile_err_last_max", "Last name must be 60 characters or fewer.");
    }

    if (form.localPhone.trim() && (!normalizedPhoneValue || !isValidE164Phone(normalizedPhoneValue))) {
      errors.phone = t("admin_profile_err_phone_invalid", "Enter a valid phone number with country code.");
    }

    if (title.length > 100) {
      errors.jobTitle = t("admin_profile_err_job_max", "Job title must be 100 characters or fewer.");
    }

    return errors;
  }, [form, normalizedPhoneValue, t]);

  const hasValidationErrors = Object.keys(validationErrors).length > 0;
  const canSave = isDirty && !hasValidationErrors && !isSaving;

  // Warn on tab close / full reload when there are unsaved edits
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Warn on in-app link navigation while form is dirty
  useEffect(() => {
    if (!isDirty) return;
    const handleDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = (event.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!target) return;
      if (target.target && target.target !== "_self") return;
      const href = target.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      try {
        const nextUrl = new URL(target.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        if (nextUrl.pathname === window.location.pathname && nextUrl.search === window.location.search) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        setPendingNavHref(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      } catch {
        // Ignore malformed URLs
      }
    };
    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [isDirty]);

  const localeTag = language === "ar" ? "ar-SA" : "en-US";
  const formatDate = (iso: string | null, withTime = false) => {
    if (!iso) return t("admin_profile_not_available", "Not recorded");
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return t("admin_profile_not_available", "Not recorded");
    return new Intl.DateTimeFormat(localeTag, {
      dateStyle: "medium",
      ...(withTime ? { timeStyle: "short" } : {}),
    }).format(date);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ firstName: true, lastName: true, phone: true, jobTitle: true });
    setServerError(null);
    if (!canSave) return;

    setIsSaving(true);
    try {
      const res = await fetch("/api/v1/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: normalizedPhoneValue,
          jobTitle: form.jobTitle.trim() ? form.jobTitle.trim() : null,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: AdminSelfProfileDTO;
        error?: { message?: string };
      } | null;

      if (!res.ok || !payload?.success || !payload.data) {
        const message =
          payload?.error?.message || t("admin_profile_save_error", "Failed to save profile changes.");
        setServerError(message);
        toast.error(message);
        return;
      }

      const updated = payload.data;
      setProfile(updated);
      setForm(buildFormFromProfile(updated));
      setTouched({});
      dispatchHeaderSync(updated);
      void updateSession?.();
      toast.success(t("admin_profile_save_success", "Profile updated successfully."));
    } catch {
      const message = t("admin_profile_save_error", "Network error while saving profile changes.");
      setServerError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setForm(baselineForm);
    setTouched({});
    setServerError(null);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_MIME_SET.has(file.type)) {
      const msg = t("admin_profile_avatar_type_error", "Please select a JPG, PNG, or WebP image.");
      setAvatarError(msg);
      toast.error(msg);
      return;
    }

    if (file.size <= 0 || file.size > ADMIN_AVATAR_MAX_BYTES) {
      const msg = t("admin_profile_avatar_size_error", "Profile photo must be 5 MB or smaller.");
      setAvatarError(msg);
      toast.error(msg);
      return;
    }

    setAvatarFileToCrop(file);
  };

  const handleAvatarUploadComplete = (rawData: unknown) => {
    const updated = rawData as AdminSelfProfileDTO;
    setAvatarFileToCrop(null);
    setAvatarError(null);
    setFailedAvatarUrl(null);
    setProfile(updated);
    dispatchHeaderSync(updated);
    void updateSession?.();
    toast.success(t("admin_profile_avatar_save_success", "Profile photo updated."));
  };

  const handleRemoveAvatar = async () => {
    if (isRemovingAvatar) return;
    setIsRemovingAvatar(true);
    setAvatarError(null);
    try {
      const res = await fetch("/api/v1/admin/profile/avatar", { method: "DELETE" });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: AdminSelfProfileDTO;
        error?: { message?: string };
      } | null;

      if (!res.ok || !payload?.success || !payload.data) {
        const msg =
          payload?.error?.message ||
          t("admin_profile_avatar_remove_error", "Failed to remove profile photo.");
        setAvatarError(msg);
        toast.error(msg);
        return;
      }

      const updated = payload.data;
      setConfirmRemoveOpen(false);
      setFailedAvatarUrl(null);
      setProfile(updated);
      dispatchHeaderSync(updated);
      void updateSession?.();
      toast.success(t("admin_profile_avatar_remove_success", "Profile photo removed."));
    } catch {
      const msg = t("admin_profile_avatar_remove_error", "Network error while removing profile photo.");
      setAvatarError(msg);
      toast.error(msg);
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(profile.id);
      setCopiedId(true);
      toast.success(t("admin_profile_id_copied", "Admin ID copied to clipboard."));
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error(t("admin_profile_copy_failed", "Unable to copy Admin ID."));
    }
  };

  const showImage = Boolean(profile.image && profile.image !== failedAvatarUrl);
  const initials = getInitials(profile.fullName, profile.email);

  return (
    <div className="motion-page flex flex-col gap-6 max-w-6xl mx-auto">
      {/* Mobile-visible page breadcrumb matching Admin > My Profile */}
      <nav
        aria-label={t("admin_profile_breadcrumb_aria", "Breadcrumb")}
        className="flex sm:hidden items-center gap-1.5 text-xs text-zinc-500 font-medium"
      >
        <Link href="/admin" className="hover:text-zinc-900 transition-colors">
          {t("admin_breadcrumb_root", "Admin")}
        </Link>
        <svg aria-hidden="true" className="size-3 opacity-60 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-zinc-900">{t("admin_profile_nav_label", "My Profile")}</span>
      </nav>

      <AdminPageHeader
        title={t("admin_profile_title", "My Profile")}
        description={t("admin_profile_subtitle", "Manage your personal information and account details.")}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Overview + Security */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          {/* Section A — Profile Overview */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
            <h2 className="text-sm font-medium text-zinc-900 mb-5">
              {t("admin_profile_overview_title", "Profile Overview")}
            </h2>

            <div className="flex flex-col items-center text-center">
              <div className="relative group">
                <div className="flex size-28 items-center justify-center rounded-full bg-amber-100 text-amber-900 text-2xl font-medium overflow-hidden border-2 border-amber-200/70 shadow-sm">
                  {showImage && profile.image ? (
                    <img
                      src={profile.image}
                      alt={profile.fullName}
                      className="size-full object-cover"
                      onError={() => setFailedAvatarUrl(profile.image)}
                    />
                  ) : (
                    <span aria-hidden="true">{initials}</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={
                    profile.image
                      ? t("admin_profile_change_photo", "Change photo")
                      : t("admin_profile_upload_photo", "Upload photo")
                  }
                  className="motion-press absolute bottom-0 end-0 flex size-9 items-center justify-center rounded-full border-2 border-white bg-zinc-900 text-white shadow-md hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
                >
                  <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileSelected}
              />

              <h3 className="mt-4 text-base font-medium text-zinc-900 break-words max-w-full">
                {profile.fullName}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 break-all" dir="ltr">
                {profile.email}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-1 text-xs font-medium text-amber-800">
                  {profile.assignedRoleName}
                </span>
                <AdminStatusBadge status={profile.status} size="md" />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 w-full">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="motion-press inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
                >
                  {profile.image
                    ? t("admin_profile_change_photo", "Change photo")
                    : t("admin_profile_upload_photo", "Upload photo")}
                </button>
                {profile.image && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveOpen(true)}
                    disabled={isRemovingAvatar}
                    className="motion-press inline-flex h-9 items-center justify-center rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:border-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer disabled:opacity-50"
                  >
                    {t("admin_profile_remove_photo", "Remove")}
                  </button>
                )}
              </div>

              <p className="mt-3 text-[11px] text-zinc-400">
                {t("admin_profile_avatar_constraints", "JPG, PNG, or WebP · Max 5 MB")}
              </p>

              {avatarError && (
                <div
                  role="alert"
                  className="mt-3 w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-start text-xs text-rose-700"
                >
                  {avatarError}
                </div>
              )}
            </div>
          </section>

          {/* Section D — Security */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 border border-amber-200/60 text-amber-700">
                <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-medium text-zinc-900">
                  {t("admin_profile_security_title", "Security")}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                  {t(
                    "admin_profile_security_desc",
                    "Manage your password, sign-in credentials, and security policies from the Security & Access settings page.",
                  )}
                </p>
                <Link
                  href="/admin/security-access"
                  className="motion-press mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-900 hover:bg-zinc-50 hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <span>{t("admin_profile_manage_security", "Manage Security")}</span>
                  <svg aria-hidden="true" className="size-3.5 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Personal Info + Account Info */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          {/* Section B — Personal Information */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4 mb-5">
              <div>
                <h2 className="text-sm font-medium text-zinc-900">
                  {t("admin_profile_personal_title", "Personal Information")}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t("admin_profile_personal_desc", "Update your display name, contact number, and role title.")}
                </p>
              </div>
              {isDirty && (
                <span className="shrink-0 inline-flex items-center rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                  {t("admin_profile_unsaved_badge", "Unsaved changes")}
                </span>
              )}
            </div>

            <form onSubmit={handleSave} noValidate className="space-y-5">
              {serverError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  {serverError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* First Name */}
                <div className="space-y-1.5">
                  <label htmlFor="admin-first-name" className="block text-xs font-medium text-zinc-700">
                    {t("admin_profile_first_name", "First Name")} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="admin-first-name"
                    name="firstName"
                    type="text"
                    maxLength={60}
                    autoComplete="given-name"
                    value={form.firstName}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, firstName: e.target.value }));
                      setServerError(null);
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, firstName: true }))}
                    aria-invalid={Boolean(touched.firstName && validationErrors.firstName)}
                    className={`h-10 w-full rounded-xl border bg-zinc-50/60 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:bg-white focus:ring-2 transition-all ${
                      touched.firstName && validationErrors.firstName
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                        : "border-zinc-200 focus:border-amber-500 focus:ring-amber-500/15"
                    }`}
                  />
                  {touched.firstName && validationErrors.firstName && (
                    <p role="alert" className="text-[11px] text-rose-600">
                      {validationErrors.firstName}
                    </p>
                  )}
                </div>

                {/* Last Name */}
                <div className="space-y-1.5">
                  <label htmlFor="admin-last-name" className="block text-xs font-medium text-zinc-700">
                    {t("admin_profile_last_name", "Last Name")} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="admin-last-name"
                    name="lastName"
                    type="text"
                    maxLength={60}
                    autoComplete="family-name"
                    value={form.lastName}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, lastName: e.target.value }));
                      setServerError(null);
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, lastName: true }))}
                    aria-invalid={Boolean(touched.lastName && validationErrors.lastName)}
                    className={`h-10 w-full rounded-xl border bg-zinc-50/60 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:bg-white focus:ring-2 transition-all ${
                      touched.lastName && validationErrors.lastName
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                        : "border-zinc-200 focus:border-amber-500 focus:ring-amber-500/15"
                    }`}
                  />
                  {touched.lastName && validationErrors.lastName && (
                    <p role="alert" className="text-[11px] text-rose-600">
                      {validationErrors.lastName}
                    </p>
                  )}
                </div>
              </div>

              {/* Email Address (Read-only) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="admin-email" className="block text-xs font-medium text-zinc-700">
                    {t("admin_profile_email", "Email Address")}
                  </label>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                      profile.emailVerified
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/70"
                        : "bg-zinc-100 text-zinc-600 border-zinc-200"
                    }`}
                  >
                    {profile.emailVerified
                      ? t("admin_profile_verified", "Verified")
                      : t("admin_profile_unverified", "Unverified")}
                  </span>
                </div>
                <input
                  id="admin-email"
                  type="email"
                  dir="ltr"
                  readOnly
                  disabled
                  value={profile.email}
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-100/80 px-3.5 text-sm text-zinc-500 cursor-not-allowed"
                />
                <p className="text-[11px] text-zinc-400">
                  {t(
                    "admin_profile_email_readonly_hint",
                    "Email address changes are restricted until a verified admin email-change flow is enabled.",
                  )}
                </p>
              </div>

              {/* Phone Number with Country Code */}
              <div className="space-y-1.5">
                <label htmlFor="admin-phone" className="block text-xs font-medium text-zinc-700">
                  {t("admin_profile_phone", "Phone Number")}
                </label>
                <div className="flex flex-col gap-2 sm:flex-row" dir="ltr">
                  <select
                    aria-label={t("admin_profile_country_code", "Country code")}
                    value={form.countryCode}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, countryCode: e.target.value }));
                      setServerError(null);
                    }}
                    className="h-10 w-full sm:w-44 shrink-0 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 text-sm text-zinc-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/15"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={`${c.iso2}-${c.code}`} value={c.code}>
                        {c.flag} {c.iso2} ({c.code})
                      </option>
                    ))}
                  </select>
                  <input
                    id="admin-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder={
                      COUNTRY_CODES.find((c) => c.code === form.countryCode)?.placeholder ??
                      "5XX XXX XXX"
                    }
                    value={form.localPhone}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, localPhone: e.target.value }));
                      setServerError(null);
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
                    aria-invalid={Boolean(touched.phone && validationErrors.phone)}
                    className={`h-10 flex-1 rounded-xl border bg-zinc-50/60 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:bg-white focus:ring-2 transition-all ${
                      touched.phone && validationErrors.phone
                        ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                        : "border-zinc-200 focus:border-amber-500 focus:ring-amber-500/15"
                    }`}
                  />
                </div>
                {touched.phone && validationErrors.phone && (
                  <p role="alert" className="text-[11px] text-rose-600">
                    {validationErrors.phone}
                  </p>
                )}
              </div>

              {/* Job Title (Optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="admin-job-title" className="block text-xs font-medium text-zinc-700">
                    {t("admin_profile_job_title", "Job Title")}
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    {t("admin_profile_optional", "Optional")}
                  </span>
                </div>
                <input
                  id="admin-job-title"
                  name="jobTitle"
                  type="text"
                  maxLength={100}
                  autoComplete="organization-title"
                  placeholder={t("admin_profile_job_title_placeholder", "e.g. Platform Operations Lead")}
                  value={form.jobTitle}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, jobTitle: e.target.value }));
                    setServerError(null);
                  }}
                  onBlur={() => setTouched((prev) => ({ ...prev, jobTitle: true }))}
                  aria-invalid={Boolean(touched.jobTitle && validationErrors.jobTitle)}
                  className={`h-10 w-full rounded-xl border bg-zinc-50/60 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:bg-white focus:ring-2 transition-all ${
                    touched.jobTitle && validationErrors.jobTitle
                      ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/15"
                      : "border-zinc-200 focus:border-amber-500 focus:ring-amber-500/15"
                  }`}
                />
                {touched.jobTitle && validationErrors.jobTitle && (
                  <p role="alert" className="text-[11px] text-rose-600">
                    {validationErrors.jobTitle}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-100 pt-5">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={!isDirty || isSaving}
                  className="motion-press inline-flex h-10 items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {t("admin_profile_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={!canSave}
                  className="motion-press inline-flex h-10 items-center justify-center gap-2 rounded-full bg-zinc-900 px-6 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving && (
                    <svg aria-hidden="true" className="size-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                      <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-90" />
                    </svg>
                  )}
                  <span>{t("admin_profile_save_changes", "Save Changes")}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Section C — Account Information (Read-only) */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
            <div className="border-b border-zinc-100 pb-4 mb-5">
              <h2 className="text-sm font-medium text-zinc-900">
                {t("admin_profile_account_title", "Account Information")}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {t("admin_profile_account_desc", "Read-only account metadata managed by the platform.")}
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_admin_id", "Admin ID")}
                </dt>
                <dd className="mt-1 flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-zinc-900 truncate" dir="ltr">
                    {profile.id}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyId()}
                    className="motion-press shrink-0 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
                  >
                    {copiedId
                      ? t("admin_profile_copied", "Copied")
                      : t("admin_profile_copy", "Copy")}
                  </button>
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_assigned_role", "Assigned Role")}
                </dt>
                <dd className="mt-1 text-xs font-medium text-zinc-900">
                  {profile.assignedRoleName}
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_account_status", "Account Status")}
                </dt>
                <dd className="mt-1">
                  <AdminStatusBadge status={profile.status} size="sm" />
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_email_verification", "Email Verification Status")}
                </dt>
                <dd className="mt-1 flex items-center gap-2">
                  <AdminStatusBadge
                    variant={profile.emailVerified ? "success" : "warning"}
                    label={
                      profile.emailVerified
                        ? t("admin_profile_verified", "Verified")
                        : t("admin_profile_unverified", "Unverified")
                    }
                    size="sm"
                  />
                  {profile.emailVerifiedAt && (
                    <span className="text-[11px] text-zinc-500">
                      {formatDate(profile.emailVerifiedAt)}
                    </span>
                  )}
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_created_at", "Account Created Date")}
                </dt>
                <dd className="mt-1 text-xs font-medium text-zinc-900 tabular-nums">
                  {formatDate(profile.createdAt, true)}
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_last_login", "Last Login Date & Time")}
                </dt>
                <dd className="mt-1 text-xs font-medium text-zinc-900 tabular-nums">
                  {formatDate(profile.lastLoginAt, true)}
                </dd>
              </div>

              <div className="rounded-xl bg-zinc-50/70 border border-zinc-100 p-3.5 sm:col-span-2">
                <dt className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  {t("admin_profile_last_update", "Last Profile Update")}
                </dt>
                <dd className="mt-1 text-xs font-medium text-zinc-900 tabular-nums">
                  {formatDate(profile.lastProfileUpdateAt, true)}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      {/* Avatar Crop & Upload Modal */}
      {avatarFileToCrop && (
        <AvatarCropModal
          file={avatarFileToCrop}
          onCancel={() => setAvatarFileToCrop(null)}
          onUploadComplete={handleAvatarUploadComplete}
        />
      )}

      {/* Remove Photo Confirmation Modal */}
      {confirmRemoveOpen && (
        <ModalOverlay
          onClose={isRemovingAvatar ? undefined : () => setConfirmRemoveOpen(false)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-avatar-title"
            className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
          >
            <h3 id="remove-avatar-title" className="text-base font-medium text-zinc-900">
              {t("admin_profile_remove_confirm_title", "Remove profile photo?")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              {t(
                "admin_profile_remove_confirm_desc",
                "Your initials will be displayed across the admin panel until you upload a new photo.",
              )}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmRemoveOpen(false)}
                disabled={isRemovingAvatar}
                className="motion-press inline-flex h-9 items-center justify-center rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
              >
                {t("admin_profile_cancel", "Cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleRemoveAvatar()}
                disabled={isRemovingAvatar}
                className="motion-press inline-flex h-9 items-center justify-center rounded-full bg-rose-600 px-4 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {isRemovingAvatar
                  ? t("admin_profile_removing", "Removing...")
                  : t("admin_profile_remove_photo", "Remove")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Unsaved Changes Navigation Warning Modal */}
      {pendingNavHref && (
        <ModalOverlay
          onClose={() => setPendingNavHref(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-nav-title"
            className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
          >
            <h3 id="unsaved-nav-title" className="text-base font-medium text-zinc-900">
              {t("admin_profile_unsaved_title", "Leave without saving?")}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              {t(
                "admin_profile_unsaved_desc",
                "You have unsaved changes to your profile. If you leave now, your changes will be discarded.",
              )}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingNavHref(null)}
                className="motion-press inline-flex h-9 items-center justify-center rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                {t("admin_profile_stay", "Stay")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingNavHref;
                  setPendingNavHref(null);
                  setForm(baselineForm);
                  if (target) router.push(target);
                }}
                className="motion-press inline-flex h-9 items-center justify-center rounded-full bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                {t("admin_profile_leave", "Leave page")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}

