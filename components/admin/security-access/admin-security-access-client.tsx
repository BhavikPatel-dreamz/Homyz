"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminStatusBadge } from "@/components/admin/ui/admin-status-badge";
import { useLanguage } from "@/lib/i18n/language-context";
import type {
  ActiveSessionDTO,
  AdminSecurityOverviewDTO,
  LoginHistoryRowDTO,
} from "@/services/admin-security.service";
import { PasswordSection } from "./password-section";
import { TwoFactorSection } from "./two-factor-section";
import { ActiveSessionsSection, LoginHistorySection } from "./sessions-history-section";

interface AdminSecurityAccessClientProps {
  initialOverview: AdminSecurityOverviewDTO;
  initialSessions: ActiveSessionDTO[];
  initialLoginHistory: {
    items: LoginHistoryRowDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
}

export function AdminSecurityAccessClient({
  initialOverview,
  initialSessions,
  initialLoginHistory,
}: AdminSecurityAccessClientProps) {
  const { t, language } = useLanguage();
  const [overview, setOverview] = useState(initialOverview);
  const [sessions, setSessions] = useState(initialSessions);

  const localeTag = language === "ar" ? "ar-SA" : "en-US";
  const formatDt = (iso: string | null) => {
    if (!iso) return t("admin_profile_not_available", "Not recorded");
    return new Intl.DateTimeFormat(localeTag, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  };

  const refreshOverview = useCallback(async () => {
    const res = await fetch("/api/v1/admin/me/security", { cache: "no-store" });
    const payload = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: AdminSecurityOverviewDTO;
    } | null;
    if (res.ok && payload?.success && payload.data) {
      setOverview(payload.data);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    const res = await fetch("/api/v1/admin/me/security/sessions", { cache: "no-store" });
    const payload = (await res.json().catch(() => null)) as {
      success?: boolean;
      data?: ActiveSessionDTO[];
    } | null;
    if (res.ok && payload?.success && payload.data) {
      setSessions(payload.data);
    }
    await refreshOverview();
  }, [refreshOverview]);

  return (
    <div className="motion-page flex flex-col gap-6 max-w-6xl mx-auto">
      {/* Mobile breadcrumb matching Admin > Security & Access */}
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
        <span className="text-zinc-900">{t("header_security_access", "Security & Access")}</span>
      </nav>

      <AdminPageHeader
        title={t("header_security_access", "Security & Access")}
        description={t(
          "admin_sec_subtitle",
          "Manage your password, two-factor authentication, active devices, and sign-in history.",
        )}
      />

      {/* 1. Security Overview */}
      <section aria-label={t("admin_sec_overview_aria", "Security Overview")} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("admin_sec_card_pw_changed", "Password Changed")}
            </p>
            <p className="mt-2 text-xs font-medium text-zinc-900 tabular-nums">
              {overview.passwordLastChangedAt
                ? formatDt(overview.passwordLastChangedAt)
                : t("admin_profile_not_available", "Not recorded")}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("admin_sec_card_2fa", "Two-Factor Auth")}
            </p>
            <div className="mt-2">
              <AdminStatusBadge
                variant={overview.twoFactorEnabled ? "success" : overview.twoFactorMandatory ? "danger" : "warning"}
                label={overview.twoFactorEnabled ? t("admin_sec_enabled", "Enabled") : t("admin_sec_disabled", "Disabled")}
                size="sm"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("admin_sec_card_sessions", "Active Sessions")}
            </p>
            <p className="mt-2 text-lg font-medium text-zinc-900 tabular-nums">
              {overview.activeSessionsCount}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("admin_sec_card_last_login", "Last Successful Login")}
            </p>
            <p className="mt-2 text-xs font-medium text-zinc-900 tabular-nums">
              {overview.lastSuccessfulLogin
                ? formatDt(overview.lastSuccessfulLogin.at)
                : t("admin_profile_not_available", "Not recorded")}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("admin_sec_card_failed_30d", "Failed Logins (30d)")}
            </p>
            <p
              className={`mt-2 text-lg font-medium tabular-nums ${
                overview.recentFailedAttemptsCount >= 3 ? "text-rose-600" : "text-zinc-900"
              }`}
            >
              {overview.recentFailedAttemptsCount}
            </p>
          </div>
        </div>

        {overview.recommendations.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {overview.recommendations.map((rec) => (
              <div
                key={rec.id}
                className={`rounded-2xl border p-4 text-xs ${
                  rec.severity === "danger"
                    ? "border-rose-200 bg-rose-50/70 text-rose-900"
                    : rec.severity === "warning"
                      ? "border-amber-200 bg-amber-50/70 text-amber-900"
                      : "border-sky-200 bg-sky-50/70 text-sky-900"
                }`}
              >
                <p className="font-medium">{rec.title}</p>
                <p className="mt-1 opacity-85 leading-relaxed">{rec.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Change Password + 3. Two-Factor Authentication */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <PasswordSection
          twoFactorEnabled={overview.twoFactorEnabled}
          onPasswordChanged={() => {
            void refreshSessions();
          }}
        />
        <TwoFactorSection
          enabled={overview.twoFactorEnabled}
          enabledAt={overview.twoFactorEnabledAt}
          mandatory={overview.twoFactorMandatory}
          remainingRecoveryCodes={overview.remainingRecoveryCodes}
          onUpdated={() => {
            void refreshOverview();
          }}
        />
      </div>

      {/* 4. Active Sessions */}
      <ActiveSessionsSection sessions={sessions} onRefresh={refreshSessions} />

      {/* 5. Login History */}
      <LoginHistorySection initialData={initialLoginHistory} />
    </div>
  );
}

