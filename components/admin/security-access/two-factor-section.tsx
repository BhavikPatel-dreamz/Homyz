"use client";

import React, { useState } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { AdminStatusBadge } from "@/components/admin/ui/admin-status-badge";
import { useLanguage } from "@/lib/i18n/language-context";

interface TwoFactorSectionProps {
  enabled: boolean;
  enabledAt: string | null;
  mandatory: boolean;
  remainingRecoveryCodes: number;
  onUpdated: () => void;
}

type ModalMode = "none" | "setup-password" | "setup-verify" | "recovery-display" | "disable" | "regenerate";

export function TwoFactorSection({
  enabled,
  enabledAt,
  mandatory,
  remainingRecoveryCodes,
  onUpdated,
}: TwoFactorSectionProps) {
  const { t, language } = useLanguage();
  const [modalMode, setModalMode] = useState<ModalMode>("none");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resetModal = () => {
    setModalMode("none");
    setPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setUseRecovery(false);
    setQrCodeDataUrl(null);
    setManualKey(null);
    setError(null);
    setBusy(false);
  };

  const formattedEnabledAt = enabledAt
    ? new Intl.DateTimeFormat(language === "ar" ? "ar-SA" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(enabledAt))
    : null;

  const handleStartSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/me/security/2fa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: password }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { qrCodeDataUrl: string; manualKey: string };
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success || !payload.data) {
        setError(payload?.error?.message || t("admin_sec_2fa_setup_err", "Failed to start 2FA setup."));
        return;
      }
      setQrCodeDataUrl(payload.data.qrCodeDataUrl);
      setManualKey(payload.data.manualKey);
      setPassword("");
      setModalMode("setup-verify");
    } catch {
      setError(t("admin_sec_network_err", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = totpCode.replace(/\s+/g, "");
    if (cleaned.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/me/security/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleaned }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { recoveryCodes: string[] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success || !payload.data) {
        setError(payload?.error?.message || t("admin_sec_2fa_verify_err", "Invalid verification code."));
        return;
      }
      setRecoveryCodes(payload.data.recoveryCodes);
      setTotpCode("");
      setQrCodeDataUrl(null);
      setManualKey(null);
      setModalMode("recovery-display");
      toast.success(t("admin_sec_2fa_enabled_toast", "Two-factor authentication enabled."));
      onUpdated();
    } catch {
      setError(t("admin_sec_network_err", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/me/security/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: password,
          ...(useRecovery ? { recoveryCode: recoveryCode.trim() } : { totpCode: totpCode.trim() }),
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success) {
        setError(payload?.error?.message || t("admin_sec_2fa_disable_err", "Failed to disable 2FA."));
        return;
      }
      toast.success(t("admin_sec_2fa_disabled_toast", "Two-factor authentication disabled."));
      resetModal();
      onUpdated();
    } catch {
      setError(t("admin_sec_network_err", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/admin/me/security/2fa/recovery-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: password,
          ...(useRecovery ? { recoveryCode: recoveryCode.trim() } : { totpCode: totpCode.trim() }),
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: { recoveryCodes: string[] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success || !payload.data) {
        setError(payload?.error?.message || t("admin_sec_regen_err", "Failed to regenerate recovery codes."));
        return;
      }
      setRecoveryCodes(payload.data.recoveryCodes);
      setPassword("");
      setTotpCode("");
      setRecoveryCode("");
      setModalMode("recovery-display");
      toast.success(t("admin_sec_regen_toast", "New recovery codes generated. Previous codes are now invalid."));
      onUpdated();
    } catch {
      setError(t("admin_sec_network_err", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error(t("admin_sec_copy_err", "Could not copy to clipboard."));
    }
  };

  const downloadRecoveryCodes = () => {
    const content = [
      "Homyz Admin — Single-Use 2FA Recovery Codes",
      `Generated: ${new Date().toISOString()}`,
      "Store these codes in a secure password manager. Each code can only be used once.",
      "",
      ...recoveryCodes,
      "",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "homyz-admin-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs flex flex-col justify-between gap-5">
      <div>
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4 mb-5">
          <div>
            <h2 className="text-sm font-medium text-zinc-900">
              {t("admin_sec_2fa_title", "Two-Factor Authentication")}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t(
                "admin_sec_2fa_desc",
                "Use Google Authenticator, Microsoft Authenticator, or any TOTP app for an extra layer of protection.",
              )}
            </p>
          </div>
          <AdminStatusBadge
            variant={enabled ? "success" : mandatory ? "danger" : "warning"}
            label={enabled ? t("admin_sec_enabled", "Enabled") : t("admin_sec_disabled", "Disabled")}
            size="md"
          />
        </div>

        <div className="space-y-3 text-xs text-zinc-600">
          {enabled ? (
            <>
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 p-4 space-y-1.5">
                <p className="font-medium text-emerald-900">
                  {t("admin_sec_2fa_active_msg", "Authenticator app protection is active.")}
                </p>
                {formattedEnabledAt && (
                  <p className="text-emerald-800/80">
                    {t("admin_sec_2fa_enabled_since", "Enabled on")} {formattedEnabledAt}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5">
                <span className="text-zinc-600">
                  {t("admin_sec_recovery_remaining", "Unused recovery codes")}
                </span>
                <span
                  className={`font-medium tabular-nums ${
                    remainingRecoveryCodes <= 3 ? "text-amber-700" : "text-zinc-900"
                  }`}
                >
                  {remainingRecoveryCodes}
                </span>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 p-4 space-y-1.5">
              <p className="font-medium text-amber-900">
                {mandatory
                  ? t("admin_sec_2fa_mandatory_msg", "Platform policy requires 2FA for administrator accounts.")
                  : t("admin_sec_2fa_recommended_msg", "Two-factor authentication is strongly recommended.")}
              </p>
              <p className="text-amber-800/80 leading-relaxed">
                {t(
                  "admin_sec_2fa_setup_info",
                  "During setup, you will scan a QR code generated locally on this server and receive 10 single-use recovery codes.",
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 border-t border-zinc-100 pt-4">
        {!enabled ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setModalMode("setup-password");
            }}
            className="motion-press inline-flex h-10 items-center justify-center rounded-full bg-zinc-900 px-5 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
          >
            {t("admin_sec_enable_2fa", "Enable 2FA")}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setModalMode("regenerate");
              }}
              className="motion-press inline-flex h-10 items-center justify-center rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-900 hover:bg-zinc-50 cursor-pointer"
            >
              {t("admin_sec_regen_codes", "Regenerate Recovery Codes")}
            </button>
            <button
              type="button"
              disabled={mandatory}
              title={mandatory ? t("admin_sec_mandatory_locked", "Required by platform policy") : undefined}
              onClick={() => {
                setError(null);
                setModalMode("disable");
              }}
              className="motion-press inline-flex h-10 items-center justify-center rounded-full border border-rose-200 bg-white px-4 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t("admin_sec_disable_2fa", "Disable 2FA")}
            </button>
          </>
        )}
      </div>

      {/* Modal: Setup Password Step */}
      {modalMode === "setup-password" && (
        <ModalOverlay onClose={busy ? undefined : resetModal} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form onSubmit={handleStartSetup} role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-medium text-zinc-900">
              {t("admin_sec_confirm_pw_title", "Verify your password")}
            </h3>
            <p className="text-xs text-zinc-500">
              {t("admin_sec_confirm_pw_desc", "Enter your current password to generate a new authenticator setup key.")}
            </p>
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
            <input
              type="password"
              autoFocus
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("admin_sec_pw_current", "Current Password")}
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 text-sm outline-none focus:border-amber-500 focus:bg-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={resetModal} disabled={busy} className="motion-press h-9 rounded-full border border-zinc-200 px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                {t("admin_profile_cancel", "Cancel")}
              </button>
              <button type="submit" disabled={!password || busy} className="motion-press h-9 rounded-full bg-zinc-900 px-5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50">
                {busy ? t("admin_sec_verifying", "Verifying...") : t("admin_sec_continue", "Continue")}
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}

      {/* Modal: QR Code & 6-Digit Verification */}
      {modalMode === "setup-verify" && qrCodeDataUrl && (
        <ModalOverlay onClose={busy ? undefined : resetModal} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form onSubmit={handleVerifyEnable} role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-medium text-zinc-900">
                {t("admin_sec_scan_qr_title", "Scan QR Code")}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                {t("admin_sec_scan_qr_desc", "Scan this code with Google Authenticator or Microsoft Authenticator, then enter the 6-digit code below.")}
              </p>
            </div>
            <div className="flex justify-center rounded-xl border border-zinc-200 bg-white p-4">
              <img src={qrCodeDataUrl} alt={t("admin_sec_qr_alt", "Authenticator QR code")} className="size-48" />
            </div>
            {manualKey && (
              <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                    {t("admin_sec_manual_key", "Manual Setup Key")}
                  </p>
                  <code className="text-xs font-mono text-zinc-900 break-all" dir="ltr">
                    {manualKey}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(manualKey.replace(/\s+/g, ""), t("admin_sec_key_copied", "Setup key copied."))}
                  className="motion-press shrink-0 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  {t("admin_profile_copy", "Copy")}
                </button>
              </div>
            )}
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="h-12 w-full rounded-xl border border-zinc-300 bg-zinc-50/60 px-4 text-center font-mono text-xl tracking-[0.4em] text-zinc-900 outline-none focus:border-amber-500 focus:bg-white"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={resetModal} disabled={busy} className="motion-press h-9 rounded-full border border-zinc-200 px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                {t("admin_profile_cancel", "Cancel")}
              </button>
              <button type="submit" disabled={totpCode.length !== 6 || busy} className="motion-press h-9 rounded-full bg-zinc-900 px-5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50">
                {busy ? t("admin_sec_verifying", "Verifying...") : t("admin_sec_verify_enable", "Verify & Enable")}
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}

      {/* Modal: Display Single-Use Recovery Codes (shown ONCE) */}
      {modalMode === "recovery-display" && (
        <ModalOverlay onClose={resetModal} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-medium text-zinc-900">
                {t("admin_sec_codes_title", "Save Your Recovery Codes")}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                {t("admin_sec_codes_desc", "Each code works once if you lose access to your authenticator app. Store them safely — they will not be shown again.")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4" dir="ltr">
              {recoveryCodes.map((code) => (
                <code key={code} className="rounded-lg bg-white border border-zinc-200/80 px-2.5 py-1.5 text-center font-mono text-xs font-medium text-zinc-900">
                  {code}
                </code>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(recoveryCodes.join("\n"), t("admin_sec_codes_copied", "Recovery codes copied."))}
                className="motion-press h-9 rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                {t("admin_sec_copy_all", "Copy All")}
              </button>
              <button
                type="button"
                onClick={downloadRecoveryCodes}
                className="motion-press h-9 rounded-full border border-zinc-200 bg-white px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                {t("admin_sec_download_txt", "Download .txt")}
              </button>
              <button
                type="button"
                onClick={resetModal}
                className="motion-press ms-auto h-9 rounded-full bg-zinc-900 px-5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                {t("admin_sec_done", "Done")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Modal: Disable 2FA or Regenerate Recovery Codes */}
      {(modalMode === "disable" || modalMode === "regenerate") && (
        <ModalOverlay onClose={busy ? undefined : resetModal} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={modalMode === "disable" ? handleDisable : handleRegenerateCodes}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-base font-medium text-zinc-900">
                {modalMode === "disable"
                  ? t("admin_sec_disable_title", "Disable Two-Factor Authentication")
                  : t("admin_sec_regen_title", "Regenerate Recovery Codes")}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                {modalMode === "disable"
                  ? t("admin_sec_disable_desc", "Confirm your password and an authenticator or recovery code to turn off 2FA.")
                  : t("admin_sec_regen_desc", "Generating new codes invalidates all previous recovery codes immediately.")}
              </p>
            </div>
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
            <input
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("admin_sec_pw_current", "Current Password")}
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 text-sm outline-none focus:border-amber-500 focus:bg-white"
            />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">
                  {useRecovery ? t("admin_sec_recovery_code", "Recovery Code") : t("admin_sec_totp_code", "Authenticator Code (6 digits)")}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((p) => !p);
                    setTotpCode("");
                    setRecoveryCode("");
                  }}
                  className="text-amber-800 hover:underline font-medium cursor-pointer"
                >
                  {useRecovery ? t("admin_sec_use_totp", "Use authenticator code") : t("admin_sec_use_recovery", "Use recovery code")}
                </button>
              </div>
              {useRecovery ? (
                <input
                  type="text"
                  dir="ltr"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX"
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 text-center font-mono text-sm tracking-wider outline-none focus:border-amber-500 focus:bg-white"
                />
              ) : (
                <input
                  type="text"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 text-center font-mono text-base tracking-[0.35em] outline-none focus:border-amber-500 focus:bg-white"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={resetModal} disabled={busy} className="motion-press h-9 rounded-full border border-zinc-200 px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                {t("admin_profile_cancel", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={busy || !password || (useRecovery ? recoveryCode.trim().length < 6 : totpCode.length !== 6)}
                className={`motion-press h-9 rounded-full px-5 text-xs font-medium text-white cursor-pointer disabled:opacity-50 ${
                  modalMode === "disable" ? "bg-rose-600 hover:bg-rose-700" : "bg-zinc-900 hover:bg-zinc-800"
                }`}
              >
                {busy
                  ? t("admin_sec_verifying", "Verifying...")
                  : modalMode === "disable"
                    ? t("admin_sec_disable_2fa", "Disable 2FA")
                    : t("admin_sec_regen_codes", "Regenerate")}
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}
    </section>
  );
}

