"use client";

import React, { useState } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { AdminStatusBadge } from "@/components/admin/ui/admin-status-badge";
import { useLanguage } from "@/lib/i18n/language-context";
import type { ActiveSessionDTO, LoginHistoryRowDTO } from "@/services/admin-security.service";

interface SessionsSectionProps {
  sessions: ActiveSessionDTO[];
  onRefresh: () => Promise<void>;
}

function DeviceIcon({ type }: { type: ActiveSessionDTO["deviceType"] }) {
  if (type === "mobile") {
    return (
      <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
      </svg>
    );
  }
  if (type === "tablet") {
    return (
      <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

export function ActiveSessionsSection({ sessions, onRefresh }: SessionsSectionProps) {
  const { t, language } = useLanguage();
  const [confirmTarget, setConfirmTarget] = useState<ActiveSessionDTO | "others" | null>(null);
  const [busy, setBusy] = useState(false);

  const localeTag = language === "ar" ? "ar-SA" : "en-US";
  const formatDt = (iso: string) =>
    new Intl.DateTimeFormat(localeTag, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  const otherCount = sessions.filter((s) => !s.isCurrent).length;

  const handleConfirmRevoke = async () => {
    if (!confirmTarget || busy) return;
    setBusy(true);
    try {
      const res =
        confirmTarget === "others"
          ? await fetch("/api/v1/admin/me/security/sessions/revoke-others", { method: "POST" })
          : await fetch(`/api/v1/admin/me/security/sessions/${encodeURIComponent(confirmTarget.id)}`, {
              method: "DELETE",
            });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !payload?.success) {
        toast.error(payload?.error?.message || t("admin_sec_session_revoke_err", "Failed to revoke session."));
        return;
      }
      toast.success(
        confirmTarget === "others"
          ? t("admin_sec_others_revoked_toast", "All other devices have been signed out.")
          : t("admin_sec_session_revoked_toast", "Session signed out."),
      );
      setConfirmTarget(null);
      await onRefresh();
    } catch {
      toast.error(t("admin_sec_network_err", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-100 pb-4 mb-5">
        <div>
          <h2 className="text-sm font-medium text-zinc-900">
            {t("admin_sec_sessions_title", "Active Sessions")}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {t("admin_sec_sessions_desc", "Devices currently signed in to your administrator account.")}
          </p>
        </div>
        {otherCount > 0 && (
          <button
            type="button"
            onClick={() => setConfirmTarget("others")}
            className="motion-press inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-white px-4 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            {t("admin_sec_sign_out_others", "Sign out all other devices")}
          </button>
        )}
      </div>

      {sessions.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500">
          {t("admin_sec_no_sessions", "No active tracked sessions found.")}
        </p>
      ) : (
        <div className="divide-y divide-zinc-100">
          {sessions.map((session) => (
            <div key={`${session.type}-${session.id}`} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${
                  session.isCurrent
                    ? "bg-amber-50 border-amber-200/70 text-amber-800"
                    : "bg-zinc-50 border-zinc-200/70 text-zinc-600"
                }`}>
                  <DeviceIcon type={session.deviceType} />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-zinc-900">
                      {session.device} · {session.browser}
                    </span>
                    {session.isCurrent && (
                      <AdminStatusBadge variant="success" label={t("admin_sec_current_session", "Current Session")} size="sm" />
                    )}
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 uppercase">
                      {session.type}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500">
                    <span>{session.os}</span>
                    {session.ip && <span dir="ltr">{session.ip}</span>}
                    {session.location && <span>{session.location}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-400">
                    <span>{t("admin_sec_signed_in", "Signed in")}: {formatDt(session.createdAt)}</span>
                    <span>{t("admin_sec_last_active", "Last active")}: {formatDt(session.lastActiveAt)}</span>
                  </div>
                </div>
              </div>

              {!session.isCurrent && (
                <button
                  type="button"
                  onClick={() => setConfirmTarget(session)}
                  className="motion-press inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer self-start sm:self-center"
                >
                  {t("admin_sec_sign_out_device", "Sign out")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {confirmTarget && (
        <ModalOverlay onClose={busy ? undefined : () => setConfirmTarget(null)} className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-medium text-zinc-900">
              {confirmTarget === "others"
                ? t("admin_sec_revoke_others_title", "Sign out all other devices?")
                : t("admin_sec_revoke_one_title", "Sign out this device?")}
            </h3>
            <p className="text-xs leading-relaxed text-zinc-500">
              {confirmTarget === "others"
                ? t("admin_sec_revoke_others_desc", "Every other active web and mobile session will be immediately revoked. Your current session will remain active.")
                : `${confirmTarget.device} · ${confirmTarget.browser} (${confirmTarget.os}) will be signed out immediately.`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmTarget(null)} disabled={busy} className="motion-press h-9 rounded-full border border-zinc-200 px-4 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer">
                {t("admin_profile_cancel", "Cancel")}
              </button>
              <button type="button" onClick={() => void handleConfirmRevoke()} disabled={busy} className="motion-press h-9 rounded-full bg-rose-600 px-5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50">
                {busy ? t("admin_sec_revoking", "Revoking...") : t("admin_sec_confirm_sign_out", "Sign out")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </section>
  );
}

interface LoginHistorySectionProps {
  initialData: {
    items: LoginHistoryRowDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
}

export function LoginHistorySection({ initialData }: LoginHistorySectionProps) {
  const { t, language } = useLanguage();
  const [data, setData] = useState(initialData);
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed">("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);

  const localeTag = language === "ar" ? "ar-SA" : "en-US";
  const formatDt = (iso: string) =>
    new Intl.DateTimeFormat(localeTag, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  const fetchHistory = async (params: {
    page: number;
    status: "all" | "success" | "failed";
    start: string;
    end: string;
  }) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(params.page),
        limit: "15",
        status: params.status,
      });
      if (params.start) qs.set("startDate", params.start);
      if (params.end) qs.set("endDate", params.end);

      const res = await fetch(`/api/v1/admin/me/security/login-history?${qs.toString()}`, {
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: typeof initialData;
      } | null;
      if (res.ok && payload?.success && payload.data) {
        setData(payload.data);
      }
    } finally {
      setLoading(false);
    }
  };

  const methodLabel = (method: string) => {
    switch (method) {
      case "password+totp":
        return t("admin_sec_method_totp", "Password + 2FA");
      case "password+recovery_code":
        return t("admin_sec_method_recovery", "Password + Recovery");
      default:
        return t("admin_sec_method_password", "Password");
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-2xs">
      <div className="flex flex-col gap-4 border-b border-zinc-100 pb-4 mb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-sm font-medium text-zinc-900">
            {t("admin_sec_history_title", "Login History")}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            {t("admin_sec_history_desc", "Recent authentication attempts recorded for your administrator account.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["all", "success", "failed"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                void fetchHistory({ page: 1, status: st, start: startDate, end: endDate });
              }}
              className={`motion-press h-8 rounded-full px-3.5 text-xs font-medium border cursor-pointer ${
                statusFilter === st
                  ? "bg-zinc-900 border-zinc-900 text-white"
                  : "bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              {st === "all"
                ? t("admin_sec_filter_all", "All attempts")
                : st === "success"
                  ? t("admin_sec_filter_success", "Successful")
                  : t("admin_sec_filter_failed", "Failed")}
            </button>
          ))}

          <input
            type="date"
            aria-label={t("admin_sec_filter_start", "Start date")}
            value={startDate}
            onChange={(e) => {
              const v = e.target.value;
              setStartDate(v);
              void fetchHistory({ page: 1, status: statusFilter, start: v, end: endDate });
            }}
            className="h-8 rounded-full border border-zinc-200 bg-zinc-50/70 px-3 text-xs text-zinc-700 outline-none focus:border-amber-500"
          />
          <input
            type="date"
            aria-label={t("admin_sec_filter_end", "End date")}
            value={endDate}
            onChange={(e) => {
              const v = e.target.value;
              setEndDate(v);
              void fetchHistory({ page: 1, status: statusFilter, start: startDate, end: v });
            }}
            className="h-8 rounded-full border border-zinc-200 bg-zinc-50/70 px-3 text-xs text-zinc-700 outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className={`w-full text-start text-xs transition-opacity ${loading ? "opacity-60" : ""}`}>
          <thead>
            <tr className="border-b border-zinc-100 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_date", "Date & Time")}</th>
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_device", "Device")}</th>
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_browser", "Browser")}</th>
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_ip", "IP Address")}</th>
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_location", "Location")}</th>
              <th className="py-2.5 pe-4 text-start whitespace-nowrap">{t("admin_sec_col_status", "Status")}</th>
              <th className="py-2.5 text-start whitespace-nowrap">{t("admin_sec_col_method", "Method")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {data.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-zinc-500">
                  {t("admin_sec_history_empty", "No matching login attempts found.")}
                </td>
              </tr>
            ) : (
              data.items.map((row) => (
                <tr key={row.id} className="hover:bg-zinc-50/70">
                  <td className="py-3 pe-4 whitespace-nowrap tabular-nums text-zinc-800">{formatDt(row.createdAt)}</td>
                  <td className="py-3 pe-4 whitespace-nowrap text-zinc-700">{row.device}</td>
                  <td className="py-3 pe-4 whitespace-nowrap text-zinc-600">{row.browser}</td>
                  <td className="py-3 pe-4 whitespace-nowrap font-mono text-[11px] text-zinc-600" dir="ltr">{row.ip || "—"}</td>
                  <td className="py-3 pe-4 whitespace-nowrap text-zinc-600">{row.location || "—"}</td>
                  <td className="py-3 pe-4 whitespace-nowrap">
                    <AdminStatusBadge
                      variant={row.status === "SUCCESS" ? "success" : "danger"}
                      label={row.status === "SUCCESS" ? t("admin_sec_status_success", "Success") : t("admin_sec_status_failed", "Failed")}
                      size="sm"
                    />
                  </td>
                  <td className="py-3 whitespace-nowrap text-zinc-600">{methodLabel(row.method)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.pagination.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-4 text-xs text-zinc-500">
          <span className="tabular-nums">
            {t("admin_sec_page_label", "Page")} {data.pagination.page} / {data.pagination.totalPages} ({data.pagination.total})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || data.pagination.page <= 1}
              onClick={() => void fetchHistory({ page: data.pagination.page - 1, status: statusFilter, start: startDate, end: endDate })}
              className="motion-press h-8 rounded-full border border-zinc-200 px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              {t("admin_sec_prev", "Previous")}
            </button>
            <button
              type="button"
              disabled={loading || data.pagination.page >= data.pagination.totalPages}
              onClick={() => void fetchHistory({ page: data.pagination.page + 1, status: statusFilter, start: startDate, end: endDate })}
              className="motion-press h-8 rounded-full border border-zinc-200 px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              {t("admin_sec_next", "Next")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

