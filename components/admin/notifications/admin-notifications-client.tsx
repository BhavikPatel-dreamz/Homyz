"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminNotificationDTO } from "@/services/notification.service";
import {
  resolveAdminNotificationDestination,
  type AdminNotificationCategory,
} from "@/lib/notifications/admin-destination";
import {
  publishUnreadNotificationCount,
  useUnreadNotificationCount,
} from "@/lib/notifications/unread-count-store";
import { toast } from "@/components/ui/toast";
import {
  ADMIN_CATEGORY_FILTERS,
  formatRelativeNotificationTime,
  getAdminCategoryVisual,
} from "./admin-notification-helpers";
import {
  ADMIN_NOTIFICATIONS_CONTAINER_CLASS,
  AdminNotificationRowsSkeleton,
} from "./admin-notifications-skeleton";

type StatusFilter = "all" | "unread" | "read";

interface AdminNotificationsClientProps {
  initialItems: AdminNotificationDTO[];
  initialTotal: number;
  initialPage: number;
  initialTotalPages: number;
  initialUnreadCount: number;
}

const PAGE_LIMIT = 20;

export function AdminNotificationsClient({
  initialItems,
  initialTotal,
  initialPage,
  initialTotalPages,
  initialUnreadCount,
}: AdminNotificationsClientProps) {
  const router = useRouter();
  const storeUnreadCount = useUnreadNotificationCount();

  const [items, setItems] = useState<AdminNotificationDTO[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [localUnreadCount, setLocalUnreadCount] = useState(initialUnreadCount);

  const [status, setStatus] = useState<StatusFilter>("all");
  const [category, setCategory] = useState<AdminNotificationCategory | "ALL">("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());

  const mountedRef = useRef(false);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    publishUnreadNotificationCount(initialUnreadCount);
  }, [initialUnreadCount]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchNotifications = useCallback(
    async (
      targetPage: number,
      targetStatus: StatusFilter,
      targetCategory: AdminNotificationCategory | "ALL",
      targetSearch: string,
      options?: { silent?: boolean },
    ) => {
      const requestId = ++reqSeqRef.current;
      if (!options?.silent) setListLoading(true);
      setError(null);

      try {
        const sp = new URLSearchParams({
          page: String(targetPage),
          limit: String(PAGE_LIMIT),
          status: targetStatus,
          category: targetCategory,
        });
        if (targetSearch.trim()) sp.set("search", targetSearch.trim());

        const res = await fetch(`/api/v1/admin/notifications?${sp.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        if (requestId !== reqSeqRef.current) return;

        if (!res.ok || !json?.success) {
          throw new Error(json?.error?.message || "Unable to load notifications.");
        }

        const data = json.data;
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotal(Number(data?.total) || 0);
        setPage(Number(data?.page) || 1);
        setTotalPages(Math.max(1, Number(data?.totalPages) || 1));
        if (typeof data?.unreadCount === "number") {
          setLocalUnreadCount(data.unreadCount);
          publishUnreadNotificationCount(data.unreadCount);
        }
      } catch (err) {
        if (requestId !== reqSeqRef.current) return;
        setError(err instanceof Error ? err.message : "Unable to load notifications.");
      } finally {
        if (requestId === reqSeqRef.current) {
          setListLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    void fetchNotifications(1, status, category, debouncedSearch);
  }, [status, category, debouncedSearch, fetchNotifications]);

  useEffect(() => {
    const onExternalUpdate = () => {
      void fetchNotifications(page, status, category, debouncedSearch, { silent: true });
    };
    window.addEventListener("homyz:notifications-updated", onExternalUpdate);
    return () => window.removeEventListener("homyz:notifications-updated", onExternalUpdate);
  }, [page, status, category, debouncedSearch, fetchNotifications]);

  const effectiveUnreadCount = storeUnreadCount ?? localUnreadCount;

  const handleToggleRead = async (
    item: AdminNotificationDTO,
    nextRead: boolean,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (togglingIds.has(item.id)) return;

    setTogglingIds((prev) => new Set(prev).add(item.id));
    const wasRead = item.isRead;
    setItems((prev) =>
      prev
        .map((row) => (row.id === item.id ? { ...row, isRead: nextRead } : row))
        .filter((row) => {
          if (status === "unread") return !row.isRead;
          if (status === "read") return row.isRead;
          return true;
        }),
    );

    if (wasRead !== nextRead) {
      const nextCount = Math.max(0, effectiveUnreadCount + (nextRead ? -1 : 1));
      setLocalUnreadCount(nextCount);
      publishUnreadNotificationCount(nextCount);
    }

    try {
      const res = await fetch(`/api/v1/admin/notifications/${encodeURIComponent(item.id)}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: nextRead }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to update notification status.");
      }
      if (typeof json?.data?.unreadCount === "number") {
        setLocalUnreadCount(json.data.unreadCount);
        publishUnreadNotificationCount(json.data.unreadCount);
      }
      window.dispatchEvent(new Event("homyz:notifications-updated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notification.");
      void fetchNotifications(page, status, category, debouncedSearch, { silent: true });
    } finally {
      setTogglingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || effectiveUnreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch("/api/v1/admin/notifications/mark-all-read", {
        method: "POST",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || "Unable to mark all as read.");
      }
      const nextUnread = typeof json?.data?.unreadCount === "number" ? json.data.unreadCount : 0;
      setLocalUnreadCount(nextUnread);
      publishUnreadNotificationCount(nextUnread);
      toast.success("All admin notifications marked as read.");
      await fetchNotifications(page, status, category, debouncedSearch, { silent: true });
      window.dispatchEvent(new Event("homyz:notifications-updated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to mark all as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = async (item: AdminNotificationDTO) => {
    const destination =
      item.targetUrl || resolveAdminNotificationDestination(item).targetUrl || "/admin/notifications";

    if (!item.isRead) {
      const nextCount = Math.max(0, effectiveUnreadCount - 1);
      setLocalUnreadCount(nextCount);
      publishUnreadNotificationCount(nextCount);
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

  const clearFilters = () => {
    setStatus("all");
    setCategory("ALL");
    setSearchInput("");
    setDebouncedSearch("");
  };

  const hasFilters = status !== "all" || category !== "ALL" || Boolean(searchInput.trim());
  const startItem = total === 0 ? 0 : (page - 1) * PAGE_LIMIT + 1;
  const endItem = Math.min(total, page * PAGE_LIMIT);

  return (
    <div className={ADMIN_NOTIFICATIONS_CONTAINER_CLASS}>
      {/* Page Header */}
      <header className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-medium tracking-tight text-[var(--foreground)]">
              Notifications
            </h1>
            {effectiveUnreadCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {effectiveUnreadCount > 99 ? "99+" : effectiveUnreadCount} unread
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-0.5 text-xs font-medium text-[var(--muted-foreground)]">
                All read
              </span>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm font-normal text-[var(--muted-foreground)]">
            Administrative alerts, booking updates, verification reviews, disputes, and operational notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchNotifications(page, status, category, debouncedSearch)}
            disabled={listLoading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
          >
            <svg
              className={`size-3.5 text-[var(--muted-foreground)] ${listLoading ? "animate-spin" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M23 4v6h-6M1 20v-6h6" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            Refresh
          </button>

          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={markingAll || effectiveUnreadCount === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white shadow-xs transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 cursor-pointer"
          >
            {markingAll ? "Marking…" : "Mark All as Read"}
          </button>
        </div>
      </header>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Read status filter">
          {(
            [
              { id: "all", label: "All" },
              { id: "unread", label: "Unread" },
              { id: "read", label: "Read" },
            ] as const
          ).map((tab) => {
            const active = status === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatus(tab.id)}
                className={`h-9 rounded-xl px-3.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-zinc-900 text-white shadow-xs dark:bg-amber-400 dark:text-zinc-950"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)]"
                }`}
              >
                {tab.label}
                {tab.id === "unread" && effectiveUnreadCount > 0 ? (
                  <span className="ml-1.5 tabular-nums opacity-80">
                    ({effectiveUnreadCount > 99 ? "99+" : effectiveUnreadCount})
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-2xl lg:justify-end">
          <select
            aria-label="Filter by notification category"
            value={category}
            onChange={(e) => setCategory(e.target.value as AdminNotificationCategory | "ALL")}
            className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
          >
            {ADMIN_CATEGORY_FILTERS.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:max-w-xs">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, details, or reference…"
              aria-label="Search notifications"
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-9 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main List Card */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
        {listLoading ? (
          <AdminNotificationRowsSkeleton count={6} />
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center space-y-3">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>
            <button
              type="button"
              onClick={() => void fetchNotifications(page, status, category, debouncedSearch)}
              className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
            >
              Try Again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--muted-foreground)]">
              <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>
            <h2 className="mt-3.5 text-base font-medium text-[var(--foreground)]">
              {status === "unread" && !searchInput && category === "ALL"
                ? "All notifications have been read"
                : hasFilters
                  ? "No notifications match your filters"
                  : "No admin notifications yet"}
            </h2>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-[var(--muted-foreground)]">
              {status === "unread" && !searchInput && category === "ALL"
                ? "You have no unread administrative notifications remaining."
                : hasFilters
                  ? "Try clearing your search or selecting another notification category."
                  : "Administrative alerts for bookings, registrations, disputes, payments, and moderation will appear here."}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {items.map((item) => {
              const visual = getAdminCategoryVisual(item.adminCategory);
              const isBusy = togglingIds.has(item.id);
              const exactDate = new Date(item.createdAt).toLocaleString();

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
                  className={`flex flex-col sm:flex-row sm:items-center gap-4 p-4 sm:p-5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-500 ${
                    item.isRead
                      ? "bg-[var(--surface)] hover:bg-[var(--surface-secondary)]/60"
                      : "bg-amber-50/35 hover:bg-amber-50/70 dark:bg-amber-950/15 dark:hover:bg-amber-950/25"
                  }`}
                >
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${visual.iconBg}`}
                  >
                    {visual.icon}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {!item.isRead && (
                          <span
                            className="size-2 shrink-0 rounded-full bg-amber-500"
                            title="Unread"
                          />
                        )}
                        <h3
                          className={`text-sm leading-snug break-words ${
                            item.isRead
                              ? "font-normal text-[var(--foreground)]/85"
                              : "font-medium text-[var(--foreground)]"
                          }`}
                        >
                          {item.title}
                        </h3>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${visual.pillBg}`}
                        >
                          {item.categoryLabel}
                        </span>
                      </div>

                      <span
                        title={exactDate}
                        className="text-xs tabular-nums text-[var(--muted-foreground)] shrink-0"
                      >
                        {formatRelativeNotificationTime(item.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[var(--muted-foreground)] break-words">
                      {item.message}
                    </p>

                    {item.entityId && (
                      <p className="mt-1.5 font-mono text-[11px] text-[var(--muted-foreground)]">
                        Ref: {item.entityId}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2 sm:self-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => void handleToggleRead(item, !item.isRead, e)}
                      className="inline-flex h-8 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:opacity-40 cursor-pointer"
                    >
                      {item.isRead ? "Mark unread" : "Mark read"}
                    </button>

                    <span className="inline-flex h-8 items-center gap-1 rounded-xl bg-[var(--surface-secondary)] px-3 text-xs font-medium text-[var(--foreground)]">
                      <span>Open</span>
                      <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 py-4 text-xs">
          <span className="tabular-nums text-[var(--muted-foreground)]">
            Showing <span className="font-medium text-[var(--foreground)]">{startItem}</span>–
            <span className="font-medium text-[var(--foreground)]">{endItem}</span> of{" "}
            <span className="font-medium text-[var(--foreground)]">{total}</span> notifications
          </span>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || listLoading}
                onClick={() => void fetchNotifications(page - 1, status, category, debouncedSearch)}
                className="h-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 font-medium tabular-nums text-[var(--foreground)]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || listLoading}
                onClick={() => void fetchNotifications(page + 1, status, category, debouncedSearch)}
                className="h-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

