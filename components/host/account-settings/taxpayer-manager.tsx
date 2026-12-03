"use client";

import React, { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import type {
  HostTaxpayerProfileDTO,
  HostVatRegistrationDTO,
} from "@/services/host-tax.service";
import {
  SettingsStatusBadge,
  ReceiptTaxIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  InfoIcon,
  XIcon,
} from "@/components/host/account-settings";
import {
  validateSaudiTaxIdentifier,
  validateSaudiVatNumber,
} from "@/lib/validation/tax";

interface TaxpayerManagerProps {
  hostId: string;
  initialProfile: HostTaxpayerProfileDTO | null;
  initialVatRegistrations: HostVatRegistrationDTO[];
}

export function TaxpayerManager({
  hostId: _hostId,
  initialProfile,
  initialVatRegistrations,
}: TaxpayerManagerProps) {
  const { t, language } = useLanguage();
  const [profile, setProfile] = useState<HostTaxpayerProfileDTO | null>(initialProfile);
  const [vatRegistrations, setVatRegistrations] = useState<HostVatRegistrationDTO[]>(
    initialVatRegistrations,
  );

  const [activeDrawer, setActiveDrawer] = useState<"TAXPAYER" | "VAT" | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Taxpayer Form State
  const [taxpayerType, setTaxpayerType] = useState<"INDIVIDUAL" | "BUSINESS">(
    profile?.taxpayerType || "INDIVIDUAL",
  );
  const [legalName, setLegalName] = useState(profile?.legalName || "");
  const [businessName, setBusinessName] = useState(profile?.businessName || "");
  const [businessRegistrationNumber, setBusinessRegistrationNumber] = useState(
    profile?.businessRegistrationNumber || "",
  );
  const [countryCode, setCountryCode] = useState(profile?.countryCode || "SA");
  const [taxIdentifierType, setTaxIdentifierType] = useState<"NIN" | "IQAMA" | "TIN" | "CR" | "OTHER">(
    (profile?.taxIdentifierType as any) || "NIN",
  );
  const [taxIdentifier, setTaxIdentifier] = useState("");
  const [addressLine1] = useState(profile?.addressLine1 || "");
  const [city, setCity] = useState(profile?.city || "");
  const [postalCode, setPostalCode] = useState(profile?.postalCode || "");

  // VAT Form State
  const activeVat = vatRegistrations.find((r) => r.taxType === "VAT_ID" || r.taxType === "VAT");
  const [isVatRegistered, setIsVatRegistered] = useState(Boolean(activeVat));
  const [vatNumber, setVatNumber] = useState("");
  const [vatBusinessName, setVatBusinessName] = useState(activeVat?.businessName || "");
  const [vatDocumentUrl, setVatDocumentUrl] = useState(activeVat?.documentUrl || "");

  // Validation states
  const taxIdValidation = countryCode === "SA" && taxIdentifier
    ? validateSaudiTaxIdentifier(taxIdentifierType, taxIdentifier)
    : { valid: Boolean(taxIdentifier.trim()) };

  const vatValidation = isVatRegistered && countryCode === "SA" && vatNumber
    ? validateSaudiVatNumber(vatNumber)
    : { valid: !isVatRegistered || Boolean(vatNumber.trim()) };

  const isTaxpayerFormValid =
    legalName.trim().length >= 2 &&
    (taxpayerType === "INDIVIDUAL" || businessName.trim().length >= 2) &&
    (profile ? (taxIdentifier.trim() ? taxIdValidation.valid : true) : taxIdValidation.valid);

  const isVatFormValid = !isVatRegistered || (vatNumber.trim().length >= 4 && vatValidation.valid);

  // Save Taxpayer Profile
  const handleSaveTaxpayerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isTaxpayerFormValid) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload: any = {
        taxpayerType,
        legalName: legalName.trim(),
        businessName: taxpayerType === "BUSINESS" ? businessName.trim() : null,
        businessRegistrationNumber: businessRegistrationNumber.trim() || null,
        countryCode,
        taxIdentifierType,
        taxIdentifier: taxIdentifier.trim() || (profile ? "UNCHANGED" : ""),
        addressLine1: addressLine1.trim() || null,
        city: city.trim() || null,
        postalCode: postalCode.trim() || null,
      };

      // If editing and taxIdentifier was left empty, retain existing
      if (!taxIdentifier.trim() && profile) {
        payload.taxIdentifier = "RETAIN_EXISTING_" + profile.taxIdentifierLast4;
      }

      const res = await fetch("/api/v1/host/taxpayer-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || t("host_settings_taxpayer_err_save", "Failed to save taxpayer profile."));
      }

      setProfile(data.data);
      setSuccessMsg(t("host_settings_taxpayer_msg_saved", "Taxpayer profile saved successfully. Information submitted for verification."));
      setActiveDrawer(null);
      setTaxIdentifier("");
    } catch (err: any) {
      setErrorMsg(err.message || t("host_settings_taxpayer_err_save", "Failed to save taxpayer profile."));
    } finally {
      setActionLoading(false);
    }
  };

  // Save VAT Registration
  const handleSaveVatRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVatFormValid) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload = {
        countryCode,
        isVatRegistered,
        vatNumber: isVatRegistered ? vatNumber.trim() : null,
        businessName: vatBusinessName.trim() || null,
        documentUrl: vatDocumentUrl.trim() || null,
      };

      const res = await fetch("/api/v1/host/vat-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || t("host_settings_vat_err_save", "Failed to save VAT registration."));
      }

      if (data.data?.isVatRegistered === false) {
        setVatRegistrations([]);
        setSuccessMsg(t("host_settings_vat_msg_not_registered", "VAT status updated: Recorded as not VAT-registered."));
      } else {
        const saved: HostVatRegistrationDTO = data.data;
        setVatRegistrations([saved]);
        setSuccessMsg(t("host_settings_vat_msg_saved", "VAT registration saved successfully. Submitted for verification."));
      }

      setActiveDrawer(null);
      setVatNumber("");
    } catch (err: any) {
      setErrorMsg(err.message || t("host_settings_vat_err_save", "Failed to save VAT registration."));
    } finally {
      setActionLoading(false);
    }
  };

  const resolveBadgeVariant = (status?: string) => {
    switch (status) {
      case "VERIFIED":
        return "success";
      case "PENDING_VERIFICATION":
        return "warning";
      case "REJECTED":
        return "error";
      default:
        return "neutral";
    }
  };

  return (
    <div className="space-y-8">
      {/* Alert Banners */}
      {errorMsg && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 flex items-start gap-3">
          <AlertTriangleIcon size={18} className="shrink-0 text-red-600 mt-0.5" />
          <div className="flex-1">{errorMsg}</div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-950 text-xs font-medium"
          >
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-3">
          <CheckCircleIcon size={18} className="shrink-0 text-emerald-600 mt-0.5" />
          <div className="flex-1">{successMsg}</div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 text-xs font-medium"
          >
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* SECTION A: TAXPAYER INFORMATION */}
      <div className="rounded-3xl border border-zinc-200/90 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-medium text-zinc-950">
                {t("host_settings_taxpayer_heading", "Taxpayer information")}
              </h2>
              {profile && (
                <SettingsStatusBadge
                  label={
                    profile.status === "VERIFIED"
                      ? t("host_earnings_badge_verified", "Verified")
                      : profile.status === "PENDING_VERIFICATION"
                      ? t("host_earnings_badge_pending_verif", "Pending Verification")
                      : profile.status === "REJECTED"
                      ? t("host_badge_action_required", "Action required")
                      : t("host_settings_taxpayer_status_draft", "Draft")
                  }
                  variant={resolveBadgeVariant(profile.status)}
                />
              )}
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              {t("host_settings_taxpayer_desc", "Tax information may be required depending on your country or region.")}
            </p>
          </div>

          <button
            onClick={() => {
              setActiveDrawer("TAXPAYER");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="rounded-full bg-zinc-950 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition-colors shrink-0 self-start"
          >
            {profile
              ? t("host_settings_taxpayer_edit_btn", "Edit Info")
              : t("host_settings_taxpayer_add_btn", "Add tax info")}
          </button>
        </div>

        {/* Existing Profile Card */}
        {profile ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 pb-4">
              <div>
                <p className="text-sm font-medium text-zinc-950">{profile.legalName}</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="rounded bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-800">
                    {profile.taxpayerType === "INDIVIDUAL"
                      ? t("host_settings_taxpayer_type_individual", "Individual Taxpayer")
                      : t("host_settings_taxpayer_type_business", "Business Entity")}
                  </span>
                  {profile.businessName && (
                    <span className="text-xs text-zinc-600">• {profile.businessName}</span>
                  )}
                </div>
              </div>
              <div className="text-xs text-zinc-500">
                {t("host_settings_payout_country_label", "Country:")}{" "}
                <span className="font-medium text-zinc-900">
                  {profile.countryCode === "SA"
                    ? t("host_settings_country_sa", "Saudi Arabia (SA)")
                    : profile.countryCode}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">
                  {t("host_settings_taxpayer_id_type_label", "Tax Identifier Type:")}
                </span>
                <p className="mt-0.5 font-medium text-zinc-900">
                  {profile.taxIdentifierType === "NIN"
                    ? t("host_settings_taxpayer_id_nin", "Saudi National ID (NIN)")
                    : profile.taxIdentifierType === "IQAMA"
                    ? t("host_settings_taxpayer_id_iqama", "Iqama / Residency Number")
                    : profile.taxIdentifierType === "TIN"
                    ? t("host_settings_taxpayer_id_tin", "Tax Identification Number (TIN)")
                    : profile.taxIdentifierType === "CR"
                    ? t("host_settings_taxpayer_id_cr", "Commercial Registration (CR)")
                    : profile.taxIdentifierType}
                </p>
              </div>

              <div>
                <span className="text-zinc-500">
                  {t("host_settings_taxpayer_masked_id_label", "Masked Tax ID:")}
                </span>
                <p className="mt-0.5 font-mono font-medium text-zinc-900">
                  {profile.maskedTaxIdentifier}
                </p>
              </div>

              <div>
                <span className="text-zinc-500">
                  {t("host_settings_taxpayer_last_updated_label", "Last Updated:")}
                </span>
                <p className="mt-0.5 text-zinc-700">
                  {new Date(profile.updatedAt).toLocaleDateString(language, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            {profile.addressLine1 && (
              <div className="border-t border-zinc-200 pt-3 text-xs text-zinc-600">
                {t("host_settings_taxpayer_reg_address", "Registered Address:")} {profile.addressLine1}
                {profile.city ? `, ${profile.city}` : ""}
                {profile.postalCode ? ` ${profile.postalCode}` : ""}
              </div>
            )}

            {profile.status === "REJECTED" && profile.rejectionReason && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                <AlertTriangleIcon size={16} className="text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium">{t("host_settings_taxpayer_rejection_note", "Rejection Note:")}</span>{" "}
                  {profile.rejectionReason}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-zinc-300 p-6 text-center">
            <ReceiptTaxIcon size={28} className="mx-auto text-zinc-400" />
            <p className="mt-2 text-sm font-medium text-zinc-900">
              {t("host_settings_taxpayer_empty_title", "No taxpayer profile added")}
            </p>
            <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
              {t("host_settings_taxpayer_empty_desc", "Adding your taxpayer information ensures compliant reporting and prepares your account for annual tax statements.")}
            </p>
          </div>
        )}
      </div>

      {/* SECTION B: VALUE ADDED TAX (VAT) / GST */}
      <div className="rounded-3xl border border-zinc-200/90 bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-medium text-zinc-950">
                {t("host_settings_vat_heading", "Value Added Tax (VAT) / GST")}
              </h2>
              {activeVat && (
                <SettingsStatusBadge
                  label={
                    activeVat.status === "VERIFIED"
                      ? t("host_earnings_badge_verified", "Verified")
                      : activeVat.status === "PENDING_VERIFICATION"
                      ? t("host_earnings_badge_pending_verif", "Pending Verification")
                      : activeVat.status === "REJECTED"
                      ? t("host_badge_action_required", "Action required")
                      : t("host_settings_vat_status_active", "Active")
                  }
                  variant={resolveBadgeVariant(activeVat.status)}
                />
              )}
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              {t("host_settings_vat_desc", "If you're registered for VAT or GST, add your registration information to your hosting account.")}
            </p>
          </div>

          <button
            onClick={() => {
              setActiveDrawer("VAT");
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors shrink-0 self-start"
          >
            {activeVat
              ? t("host_settings_vat_edit_btn", "Edit VAT/GST")
              : t("host_settings_vat_add_btn", "Add VAT/GST Number")}
          </button>
        </div>

        {/* Existing VAT Card */}
        {activeVat ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 pb-3">
              <div>
                <p className="text-xs text-zinc-500 uppercase tracking-wider font-medium">
                  {t("host_settings_vat_zatca_title", "Saudi ZATCA VAT Registration")}
                </p>
                <p className="mt-1 text-base font-mono font-medium text-zinc-950">
                  {activeVat.registrationNumberMasked}
                </p>
              </div>
              <div className="text-xs text-zinc-600">
                {activeVat.businessName && (
                  <span>
                    {t("host_settings_vat_reg_entity", "Registered Entity:")}{" "}
                    <span className="font-medium text-zinc-900">{activeVat.businessName}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>{t("host_settings_vat_jurisdiction", "Jurisdiction: Saudi Arabia (ZATCA)")}</span>
              <span>
                {t("host_settings_vat_updated_prefix", "Updated:")}{" "}
                {new Date(activeVat.updatedAt).toLocaleDateString(language, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            </div>

            {activeVat.status === "REJECTED" && activeVat.rejectionReason && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                <AlertTriangleIcon size={16} className="text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium">{t("host_settings_vat_rejection_note", "VAT Rejection Note:")}</span>{" "}
                  {activeVat.rejectionReason}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50/50 p-5 flex items-start gap-3">
            <InfoIcon size={18} className="text-zinc-500 shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-600 leading-relaxed">
              <span className="font-medium">{t("host_settings_vat_not_reg_title", "Not registered for VAT/GST:")}</span>{" "}
              {t("host_settings_vat_not_reg_desc", "If you are an individual host earning below the statutory mandatory VAT threshold, you are not required to provide a VAT registration number.")}
            </div>
          </div>
        )}
      </div>

      {/* DRAWER / MODAL: TAXPAYER FORM */}
      {activeDrawer === "TAXPAYER" && (
        <ModalOverlay
          className="fixed inset-0 z-9999 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs"
          onClose={() => setActiveDrawer(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="taxpayer-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-col w-full max-w-lg max-h-[min(90vh,760px)] rounded-3xl bg-white shadow-2xl border border-zinc-100 overflow-hidden"
          >
            {/* Pinned Header */}
            <div className="shrink-0 flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-5 sm:px-8 sm:py-6 bg-white">
              <div>
                <h3 id="taxpayer-modal-title" className="text-lg font-medium text-zinc-950">
                  {profile
                    ? t("host_settings_taxpayer_modal_edit", "Edit Taxpayer Information")
                    : t("host_settings_taxpayer_modal_add", "Add Taxpayer Information")}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {t("host_settings_taxpayer_modal_subtitle", "Provide your official tax classification and identification.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label={t("host_settings_close_dialog_aria", "Close dialog")}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors cursor-pointer"
              >
                <XIcon size={18} />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form
              id="taxpayer-profile-form"
              onSubmit={handleSaveTaxpayerProfile}
              className="flex-1 overflow-y-auto min-h-0 p-6 sm:p-8 space-y-5"
            >
              {/* Classification Toggle */}
              <div>
                <label className="text-xs font-medium text-zinc-900 block mb-2">
                  {t("host_settings_taxpayer_class_label", "Taxpayer Classification")}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTaxpayerType("INDIVIDUAL")}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      taxpayerType === "INDIVIDUAL"
                        ? "border-zinc-950 bg-zinc-50 ring-1 ring-zinc-950"
                        : "border-zinc-200 bg-white hover:border-zinc-300"
                    }`}
                  >
                    <p className="text-xs font-medium text-zinc-950">
                      {t("host_settings_taxpayer_opt_individual", "Individual")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {t("host_settings_taxpayer_opt_individual_desc", "Hosting as a private individual")}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTaxpayerType("BUSINESS")}
                    className={`rounded-2xl border p-3.5 text-left transition-all ${
                      taxpayerType === "BUSINESS"
                        ? "border-zinc-950 bg-zinc-50 ring-1 ring-zinc-950"
                        : "border-zinc-200 bg-white hover:border-zinc-300"
                    }`}
                  >
                    <p className="text-xs font-medium text-zinc-950">
                      {t("host_settings_taxpayer_type_business", "Business Entity")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {t("host_settings_taxpayer_opt_business_desc", "Commercial company / establishment")}
                    </p>
                  </button>
                </div>
              </div>

              {/* Legal Name */}
              <div>
                <label className="text-xs font-medium text-zinc-900 block">
                  {t("host_settings_taxpayer_legal_name_label", "Legal Full Name")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder={t("host_settings_taxpayer_legal_name_placeholder", "Official legal name as on ID")}
                  className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                />
              </div>

              {/* Business Name & CR if business */}
              {taxpayerType === "BUSINESS" && (
                <>
                  <div>
                    <label className="text-xs font-medium text-zinc-900 block">
                      {t("host_settings_taxpayer_biz_name_label", "Registered Business Name")} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder={t("host_settings_taxpayer_biz_name_placeholder", "Company or Establishment Trade Name")}
                      className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-zinc-900 block">
                      {t("host_settings_taxpayer_cr_label", "Commercial Registration (CR) Number")}
                    </label>
                    <input
                      type="text"
                      value={businessRegistrationNumber}
                      onChange={(e) => setBusinessRegistrationNumber(e.target.value)}
                      placeholder={t("host_settings_taxpayer_cr_placeholder", "10-digit Saudi CR Number")}
                      className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </div>
                </>
              )}

              {/* Country & ID Type */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-900 block">
                    {t("host_settings_taxpayer_country_label", "Tax Country")}
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  >
                    <option value="SA">{t("host_settings_country_sa", "Saudi Arabia (SA)")}</option>
                    <option value="AE">{t("host_settings_country_ae", "United Arab Emirates (AE)")}</option>
                    <option value="BH">{t("host_settings_country_bh", "Bahrain (BH)")}</option>
                    <option value="KW">{t("host_settings_country_kw", "Kuwait (KW)")}</option>
                    <option value="OM">{t("host_settings_country_om", "Oman (OM)")}</option>
                    <option value="QA">{t("host_settings_country_qa", "Qatar (QA)")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-900 block">
                    {t("host_settings_taxpayer_id_select_label", "Identifier Type")}
                  </label>
                  <select
                    value={taxIdentifierType}
                    onChange={(e) => setTaxIdentifierType(e.target.value as any)}
                    className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  >
                    {countryCode === "SA" ? (
                      <>
                        <option value="NIN">{t("host_settings_taxpayer_id_nin", "Saudi National ID (NIN)")}</option>
                        <option value="IQAMA">{t("host_settings_taxpayer_id_iqama_short", "Iqama / Residency ID")}</option>
                        <option value="TIN">{t("host_settings_taxpayer_id_tin_short", "Taxpayer TIN (10-digit)")}</option>
                        <option value="CR">{t("host_settings_taxpayer_id_cr", "Commercial Registration (CR)")}</option>
                      </>
                    ) : (
                      <option value="OTHER">{t("host_settings_taxpayer_id_other", "Tax Identifier / Registration ID")}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Tax Identifier Input */}
              <div>
                <label className="text-xs font-medium text-zinc-900 block">
                  {taxIdentifierType === "NIN"
                    ? t("host_settings_taxpayer_input_nin", "National ID Number (10 digits starting with 1)")
                    : taxIdentifierType === "IQAMA"
                    ? t("host_settings_taxpayer_input_iqama", "Iqama Number (10 digits starting with 2)")
                    : taxIdentifierType === "TIN"
                    ? t("host_settings_taxpayer_input_tin", "Taxpayer TIN (10 digits starting with 3)")
                    : t("host_settings_taxpayer_input_generic", "Tax Identification Number")}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required={!profile}
                  value={taxIdentifier}
                  onChange={(e) => setTaxIdentifier(e.target.value)}
                  placeholder={
                    profile
                      ? t(
                          "host_settings_taxpayer_retain_placeholder",
                          { masked: profile.maskedTaxIdentifier },
                          "Leave blank to retain ({masked})",
                        )
                      : t("host_settings_taxpayer_enter_id_placeholder", "Enter tax identification number")
                  }
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs text-zinc-950 focus:outline-none ${
                    taxIdentifier && !taxIdValidation.valid
                      ? "border-red-400 focus:border-red-500 bg-red-50/20"
                      : "border-zinc-300 focus:border-zinc-950"
                  }`}
                />
                {taxIdentifier && !taxIdValidation.valid && (
                  <p className="mt-1 text-[11px] text-red-600 font-medium">
                    {taxIdValidation.error}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-zinc-500">
                  {t("host_settings_taxpayer_encryption_note", "Encrypted using AES-256-GCM. Never exposed in full in plain text.")}
                </p>
              </div>

              {/* Address Details */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-zinc-900 block">
                    {t("host_city_town", "City")}
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={t("host_settings_taxpayer_city_placeholder", "e.g. Riyadh")}
                    className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-zinc-900 block">
                    {t("host_postal_code", "Postal code")}
                  </label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder={t("host_settings_taxpayer_postal_placeholder", "e.g. 12345")}
                    className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                  />
                </div>
              </div>
            </form>

            {/* Pinned Footer */}
            <div className="shrink-0 flex items-center justify-end gap-3 border-t border-zinc-200 px-6 py-4 sm:px-8 bg-zinc-50/80">
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                disabled={actionLoading}
                className="rounded-full px-5 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200/70 transition-colors cursor-pointer"
              >
                {t("host_earnings_btn_cancel", "Cancel")}
              </button>
              <button
                type="submit"
                form="taxpayer-profile-form"
                disabled={!isTaxpayerFormValid || actionLoading}
                className="rounded-full bg-zinc-950 px-6 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {actionLoading
                  ? t("host_earnings_btn_saving", "Saving...")
                  : t("host_settings_taxpayer_save_btn", "Save Information")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* DRAWER / MODAL: VAT REGISTRATION FORM */}
      {activeDrawer === "VAT" && (
        <ModalOverlay
          className="fixed inset-0 z-9999 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs"
          onClose={() => setActiveDrawer(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vat-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-col w-full max-w-lg max-h-[min(90vh,760px)] rounded-3xl bg-white shadow-2xl border border-zinc-100 overflow-hidden"
          >
            {/* Pinned Header */}
            <div className="shrink-0 flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-5 sm:px-8 sm:py-6 bg-white">
              <div>
                <h3 id="vat-modal-title" className="text-lg font-medium text-zinc-950">
                  {t("host_settings_vat_modal_title", "VAT / GST Registration")}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {t("host_settings_vat_modal_subtitle", "Value Added Tax registration for hospitality hosting.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label={t("host_settings_close_dialog_aria", "Close dialog")}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 transition-colors cursor-pointer"
              >
                <XIcon size={18} />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form
              id="vat-registration-form"
              onSubmit={handleSaveVatRegistration}
              className="flex-1 overflow-y-auto min-h-0 p-6 sm:p-8 space-y-5"
            >
              {/* Checkbox: Is VAT Registered */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVatRegistered}
                    onChange={(e) => setIsVatRegistered(e.target.checked)}
                    className="size-4 mt-0.5 rounded text-zinc-950 focus:ring-zinc-950"
                  />
                  <div>
                    <span className="text-xs font-medium text-zinc-950">
                      {t("host_settings_vat_checkbox_label", "I am registered for VAT / GST in this jurisdiction")}
                    </span>
                    <p className="mt-0.5 text-[11px] text-zinc-500 leading-relaxed">
                      {t("host_settings_vat_checkbox_desc", "Uncheck if you are an individual property owner not subject to mandatory VAT registration.")}
                    </p>
                  </div>
                </label>
              </div>

              {isVatRegistered && (
                <>
                  {/* VAT Number */}
                  <div>
                    <label className="text-xs font-medium text-zinc-900 block">
                      {t("host_settings_vat_number_label", "Saudi ZATCA 15-Digit VAT Registration Number")}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required={isVatRegistered}
                      value={vatNumber}
                      onChange={(e) => setVatNumber(e.target.value)}
                      placeholder={
                        activeVat
                          ? t(
                              "host_settings_vat_current_placeholder",
                              { masked: activeVat.registrationNumberMasked },
                              "Current: {masked}",
                            )
                          : "e.g. 300123456700003"
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-mono text-zinc-950 focus:outline-none ${
                        vatNumber && !vatValidation.valid
                          ? "border-red-400 focus:border-red-500 bg-red-50/20"
                          : "border-zinc-300 focus:border-zinc-950"
                      }`}
                    />
                    {vatNumber && !vatValidation.valid && (
                      <p className="mt-1 text-[11px] text-red-600 font-medium">
                        {vatValidation.error}
                      </p>
                    )}
                    <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900">
                      <span className="font-medium">{t("host_settings_vat_important_prefix", "Important:")}</span>{" "}
                      {t("host_settings_vat_important_desc", "Enter your 15-digit VAT number (which begins and ends with digit 3). Do NOT enter your 10-digit TIN here.")}
                    </div>
                  </div>

                  {/* Registered Business Name */}
                  <div>
                    <label className="text-xs font-medium text-zinc-900 block">
                      {t("host_settings_vat_biz_name_label", "Registered Business / Tax Name")}
                    </label>
                    <input
                      type="text"
                      value={vatBusinessName}
                      onChange={(e) => setVatBusinessName(e.target.value)}
                      placeholder={t("host_settings_vat_biz_name_placeholder", "Legal entity name matching VAT certificate")}
                      className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </div>

                  {/* Document URL */}
                  <div>
                    <label className="text-xs font-medium text-zinc-900 block">
                      {t("host_settings_vat_doc_url_label", "VAT Certificate Document URL (Optional)")}
                    </label>
                    <input
                      type="url"
                      value={vatDocumentUrl}
                      onChange={(e) => setVatDocumentUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:border-zinc-950 focus:outline-none"
                    />
                  </div>
                </>
              )}
            </form>

            {/* Pinned Footer */}
            <div className="shrink-0 flex items-center justify-end gap-3 border-t border-zinc-200 px-6 py-4 sm:px-8 bg-zinc-50/80">
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                disabled={actionLoading}
                className="rounded-full px-5 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200/70 transition-colors cursor-pointer"
              >
                {t("host_earnings_btn_cancel", "Cancel")}
              </button>
              <button
                type="submit"
                form="vat-registration-form"
                disabled={!isVatFormValid || actionLoading}
                className="rounded-full bg-zinc-950 px-6 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {actionLoading
                  ? t("host_earnings_btn_saving", "Saving...")
                  : t("host_settings_vat_save_btn", "Save VAT Registration")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}

