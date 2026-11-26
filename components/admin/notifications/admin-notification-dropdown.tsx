"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdminNotificationDTO } from "@/services/notification.service";
import { resolveAdminNotificationDestination } from "@/lib/notifications/admin-destination";
import { publishUnreadNotificationCount } from "@/lib/notifications/unread-count-store";
import {
  AdminNotificationDropdownSkeleton,
  formatRelativeNotificationTime,
  getAdminCategoryVisual,
} from "./admin-notification-helpers";

interface AdminNotificationDropdownProps {
  isOpen: boolean;
  unreadCount: number | null;
  onClose: () => void;
}

type DropdownFilter = "all" | "unread";

export function AdminNotificationDropdown({
  isOpen,
  unreadCount,
  onClose,
}: AdminNotificationDropdownProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<DropdownFilter>("all");
  const [items, setItems] = useState<AdminNotificationDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  const requestSeqRef = useRef(0);

  const loadNotifications = useCallback(
    async (targetFilter: DropdownFilter, silent = false) => {
      const requestId = ++requestSeqRef.current;
      if (!silent) setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          status: targetFilter,
          limit: "15",
          page: "1",
        });
        const res = await fetch(`/api/v1/admin/notifications?${params.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (requestId !== requestSeqRef.current) return;

        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || "Unable to load notifications.");
        }

        const data = json.data;
        setItems(Array.isArray(data?.items) ? data.items : []);
        if (typeof data?.unreadCount === "number") {
          publishUnreadNotificationCount(data.unreadCount);
        }
      } catch (err) {
        if (requestId !== requestSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Unable to load notifications.");
      } finally {
        if (requestId === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!isOpen) return;
    void loadNotifications(filter);
  }, [isOpen, filter, loadNotifications]);

  useEffect(() => {
    if (!isOpen) return;
    const onUpdated = () => {
      void loadNotifications(filter, true);
    };
    window.addEventListener("homyz:notifications-updated", onUpdated);
    return () => window.removeEventListener("homyz:notifications-updated", onUpdated);
  }, [isOpen, filter, loadNotifications]);

  const handleToggleRead = async (
    item: AdminNotificationDTO,
    nextRead: boolean,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (togglingIds.has(item.id)) return;

    setTogglingIds((prev) => new Set(prev).add(item.id));
    const wasRead = item.isRead;
    // Optimistic local state update
    setItems((prev) =>
      prev
        .map((row) => (row.id === item.id ? { ...row, isRead: nextRead } : row))
        .filter((row) => (filter === "unread" ? !row.isRead : true)),
    );
    if (typeof unreadCount === "number" && wasRead !== nextRead) {
      publishUnreadNotificationCount(unreadCount + (nextRead ? -1 : 1));
    }

    try {
      const res = await fetch(`/api/v1/admin/notifications/${encodeURIComponent(item.id)}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: nextRead }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && typeof json?.data?.unreadCount === "number") {
        publishUnreadNotificationCount(json.data.unreadCount);
      }
      window.dispatchEvent(new Event("homyz:notifications-updated"));
    } catch {
      void loadNotifications(filter, true);
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleOpenNotification = async (item: AdminNotificationDTO) => {
    const destination =
      item.targetUrl || resolveAdminNotificationDestination(item).targetUrl || "/admin/notifications";

    onClose();

    if (!item.isRead) {
      if (typeof unreadCount === "number") {
        publishUnreadNotificationCount(Math.max(0, unreadCount - 1));
      }
      void fetch(`/api/v1/admin/notifications/${encodeURIComponent(item.id)}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: true }),
      })
        .then(async (res) => {
          const json = await res.json().catch(() => null);
          if (res.ok && typeof json?.data?.unreadCount === "number") {
            publishUnreadNotificationCount(json.data.unreadCount);
          }
          window.dispatchEvent(new Event("homyz:notifications-updated"));
        })
        .catch(() => undefined);
    }

    router.push(destination);
  };

  const handleMarkAllRead = async () => {
    if (markingAll || !unreadCount) return;
    setMarkingAll(true);
    try {
      const res = await fetch("/api/v1/admin/notifications/mark-all-read", {
        method: "POST",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || "Unable to mark all as read.");
      }
      publishUnreadNotificationCount(
        typeof json?.data?.unreadCount === "number" ? json.data.unreadCount : 0,
      );
      setItems((prev) =>
        filter === "unread" ? [] : prev.map((item) => ({ ...item, isRead: true })),
      );
      window.dispatchEvent(new Event("homyz:notifications-updated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to mark all as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  if (!isOpen) return null;

  const badgeText =
    unreadCount && unreadCount > 0 ? (unreadCount > 99 ? "99+" : String(unreadCount)) : null;

  return (
    <div
      role="dialog"
      aria-label="Admin notifications"
      className="absolute right-0 mt-2 w-[min(calc(100vw-1.5rem),25.5rem)] overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Notifications
          </h2>
          {badgeText && (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              {badgeText} unread
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleMarkAllRead()}
          disabled={markingAll || !unreadCount}
          className="text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {markingAll ? "Marking…" : "Mark all as read"}
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Notification filter">
          {(["all", "unread"] as DropdownFilter[]).map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors cursor-pointer ${
                  active
                    ? "bg-zinc-900 text-white shadow-2xs dark:bg-amber-400 dark:text-zinc-950"
                    : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                }`}
              >
                {tab === "all" ? "All" : "Unread"}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadNotifications(filter)}
          disabled={loading}
          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 disabled:opacity-40 cursor-pointer dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title="Refresh notifications"
          aria-label="Refresh notifications"
        >
          <svg
            className={`size-3.5 ${loading ? "animate-spin" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M23 4v6h-6M1 20v-6h6" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
        </button>
      </div>

      {/* Scrollable List */}
      <div className="max-h-[380px] overflow-y-auto overscroll-contain">
        {loading && items.length === 0 ? (
          <AdminNotificationDropdownSkeleton count={4} />
        ) : error ? (
          <div className="px-5 py-10 text-center space-y-3">
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => void loadNotifications(filter)}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Try Again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex size-11 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-800/60">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>
            <p className="mt-3 text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {filter === "unread" ? "You're all caught up" : "No admin notifications yet"}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {filter === "unread"
                ? "All administrative alerts and tasks have been read."
                : "New bookings, host registrations, disputes, and moderation updates will appear here."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {items.map((item) => {
              const visual = getAdminCategoryVisual(item.adminCategory);
              const isBusy = togglingIds.has(item.id);

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void handleOpenNotification(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void handleOpenNotification(item);
                    }
                  }}
                  className={`group relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-500 ${
                    item.isRead
                      ? "bg-white hover:bg-zinc-50/90 dark:bg-zinc-900 dark:hover:bg-zinc-800/60"
                      : "bg-amber-50/35 hover:bg-amber-50/70 dark:bg-amber-950/15 dark:hover:bg-amber-950/30"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${visual.iconBg}`}
                  >
                    {visual.icon}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs leading-snug ${
                          item.isRead
                            ? "font-normal text-zinc-700 dark:text-zinc-300"
                            : "font-medium text-zinc-900 dark:text-zinc-100"
                        }`}
                      >
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                        {formatRelativeNotificationTime(item.createdAt)}
                      </span>
                    </div>

                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {item.message}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!item.isRead && (
                          <span
                            className="size-2 shrink-0 rounded-full bg-amber-500"
                            title="Unread notification"
                          />
                        )}
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${visual.pillBg}`}
                        >
                          {item.categoryLabel}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => void handleToggleRead(item, !item.isRead, e)}
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:bg-zinc-200/70 hover:text-zinc-900 disabled:opacity-40 cursor-pointer dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                      >
                        {item.isRead ? "Mark unread" : "Mark read"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-zinc-100 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/80">
        <Link
          href="/admin/notifications"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-200/70 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <span>View All Notifications</span>
          <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
