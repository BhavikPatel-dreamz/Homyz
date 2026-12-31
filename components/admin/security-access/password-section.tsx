"use client";

import React, { useMemo, useState } from "react";
import { toast } from "@/components/ui/toast";
import { useLanguage } from "@/lib/i18n/language-context";

interface PasswordSectionProps {
  twoFactorEnabled: boolean;
  onPasswordChanged: () => void;
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 4.2A10.9 10.9 0 0112 4c5.1 0 9.3 3.3 10.8 8a11.6 11.6 0 01-4.2 5.8M6.2 6.2A11.5 11.5 0 001.2 12C2.7 16.7 6.9 20 12 20c1 0 2-.1 2.9-.4" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

export function PasswordSection({ twoFactorEnabled, onPasswordChanged }: PasswordSectionProps) {
  const { t } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checks = useMemo(() => {
    const minLen = newPassword.length >= 8;
    const upper = /[A-Z]/.test(newPassword);
    const lower = /[a-z]/.test(newPassword);
    const num = /\d/.test(newPassword);
    const special = /[^A-Za-z0-9]/.test(newPassword);
    const diff = newPassword.length > 0 && newPassword !== currentPassword;
    const match = newPassword.length > 0 && newPassword === confirmPassword;
    const score = [minLen, upper, lower, num, special, newPassword.length >= 12].filter(Boolean).length;
    return { minLen, upper, lower, num, special, diff, match, score };
  }, [currentPassword, newPassword, confirmPassword]);

  const strengthMeta = useMemo(() => {
    if (!newPassword) return { label: "", pct: 0, color: "bg-zinc-200" };
    if (checks.score <= 2) return { label: t("admin_sec_pw_weak", "Weak"), pct: 25, color: "bg-rose-500" };
    if (checks.score <= 4) return { label: t("admin_sec_pw_fair", "Fair"), pct: 55, color: "bg-amber-500" };
    if (checks.score === 5) return { label: t("admin_sec_pw_good", "Good"), pct: 80, color: "bg-sky-500" };
    return { label: t("admin_sec_pw_strong", "Strong"), pct: 100, color: "bg-emerald-500" };
  }, [checks.score, newPassword, t]);

  const secondFactorReady =
    !twoFactorEnabled ||
    (useRecovery ? recoveryCode.trim().length >= 6 : totpCode.replace(/\s+/g, "").length === 6);

  const canSubmit =
    Boolean(currentPassword) &&
    checks.minLen &&
    checks.upper &&
    checks.lower &&
    checks.num &&
    checks.special &&
    checks.diff &&
    checks.match &&
    secondFactorReady &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/admin/me/security/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          ...(twoFactorEnabled && !useRecovery ? { totpCode: totpCode.trim() } : {}),
          ...(twoFactorEnabled && useRecovery ? { recoveryCode: recoveryCode.trim() } : {}),
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
      } | null;

      if (!res.ok || !payload?.success) {
        const msg = payload?.error?.message || t("admin_sec_pw_err", "Failed to update password.");
        setError(msg);
        toast.error(msg);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTotpCode("");
      setRecoveryCode("");
      toast.success(
        t("admin_sec_pw_success", "Password updated. Other active sessions have been signed out."),
      );
      onPasswordChanged();
    } catch {
      const msg = t("admin_sec_network_err", "Network error. Please try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const reqItem = (ok: boolean, label: string) => (
    <div className="flex items-center gap-2 text-xs">
      <span className={ok ? "text-emerald-600 font-medium" : "text-zinc-400"} aria-hidden="true">
        {ok ? "✓" : "○"}
      </span>
      <span className={ok ? "text-zinc-700" : "text-zinc-500"}>{label}</span>
    </div>
  );

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
      <div className="border-b border-zinc-100 pb-4 mb-5">
        <h2 className="text-sm font-medium text-zinc-900">
          {t("admin_sec_pw_title", "Change Password")}
        </h2>
        <p className="mt-0.5 text-xs text-zinc-500">
          {t(
            "admin_sec_pw_desc",
            "Updating your password rotates your current session and signs out all other devices.",
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Current password */}
        <div className="space-y-1.5">
          <label htmlFor="sec-current-pw" className="block text-xs font-medium text-zinc-700">
            {t("admin_sec_pw_current", "Current Password")}
          </label>
          <div className="relative">
            <input
              id="sec-current-pw"
              type={showCurrent ? "text" : "password"}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setError(null);
              }}
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 ps-3.5 pe-10 text-sm text-zinc-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/15"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              aria-label={showCurrent ? t("admin_sec_hide_pw", "Hide password") : t("admin_sec_show_pw", "Show password")}
              className="absolute end-2 top-1/2 -translate-y-1/2 flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <EyeIcon open={showCurrent} />
            </button>
          </div>
        </div>

        {/* New password */}
        <div className="space-y-1.5">
          <label htmlFor="sec-new-pw" className="block text-xs font-medium text-zinc-700">
            {t("admin_sec_pw_new", "New Password")}
          </label>
          <div className="relative">
            <input
              id="sec-new-pw"
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setError(null);
              }}
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 ps-3.5 pe-10 text-sm text-zinc-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/15"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              aria-label={showNew ? t("admin_sec_hide_pw", "Hide password") : t("admin_sec_show_pw", "Show password")}
              className="absolute end-2 top-1/2 -translate-y-1/2 flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <EyeIcon open={showNew} />
            </button>
          </div>
          {newPassword && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-500">{t("admin_sec_pw_strength", "Strength")}</span>
                <span className="font-medium text-zinc-700">{strengthMeta.label}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-200 ${strengthMeta.color}`}
                  style={{ width: `${strengthMeta.pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Confirm password */}
        <div className="space-y-1.5">
          <label htmlFor="sec-confirm-pw" className="block text-xs font-medium text-zinc-700">
            {t("admin_sec_pw_confirm", "Confirm New Password")}
          </label>
          <div className="relative">
            <input
              id="sec-confirm-pw"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError(null);
              }}
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50/60 ps-3.5 pe-10 text-sm text-zinc-900 outline-none focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-500/15"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((p) => !p)}
              aria-label={showConfirm ? t("admin_sec_hide_pw", "Hide password") : t("admin_sec_show_pw", "Show password")}
              className="absolute end-2 top-1/2 -translate-y-1/2 flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 cursor-pointer"
            >
              <EyeIcon open={showConfirm} />
            </button>
          </div>
        </div>

        {/* Second factor verification when 2FA is enabled */}
        {twoFactorEnabled && (
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sec-pw-2fa" className="text-xs font-medium text-zinc-800">
                {useRecovery
                  ? t("admin_sec_recovery_code", "Recovery Code")
                  : t("admin_sec_totp_code", "Authenticator Code (6 digits)")}
              </label>
              <button
                type="button"
                onClick={() => {
                  setUseRecovery((p) => !p);
                  setTotpCode("");
                  setRecoveryCode("");
                }}
                className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
              >
                {useRecovery
                  ? t("admin_sec_use_totp", "Use authenticator code")
                  : t("admin_sec_use_recovery", "Use recovery code")}
              </button>
            </div>
            {useRecovery ? (
              <input
                id="sec-pw-2fa"
                type="text"
                dir="ltr"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-center font-mono text-sm tracking-wider text-zinc-900 outline-none focus:border-amber-500"
              />
            ) : (
              <input
                id="sec-pw-2fa"
                type="text"
                dir="ltr"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-center font-mono text-base tracking-[0.35em] text-zinc-900 outline-none focus:border-amber-500"
              />
            )}
          </div>
        )}

        {/* Requirement checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-zinc-50 border border-zinc-100 p-3.5">
          {reqItem(checks.minLen, t("admin_sec_req_len", "At least 8 characters"))}
          {reqItem(checks.upper, t("admin_sec_req_upper", "One uppercase letter (A–Z)"))}
          {reqItem(checks.lower, t("admin_sec_req_lower", "One lowercase letter (a–z)"))}
          {reqItem(checks.num, t("admin_sec_req_num", "One number (0–9)"))}
          {reqItem(checks.special, t("admin_sec_req_special", "One special character"))}
          {reqItem(checks.diff, t("admin_sec_req_diff", "Different from current"))}
          {reqItem(checks.match, t("admin_sec_req_match", "Passwords match"))}
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={!canSubmit}
            className="motion-press inline-flex h-10 items-center justify-center gap-2 rounded-full bg-zinc-900 px-6 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting && (
              <svg aria-hidden="true" className="size-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-90" />
              </svg>
            )}
            <span>{t("admin_sec_pw_submit", "Update Password")}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

