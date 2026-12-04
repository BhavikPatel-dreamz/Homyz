"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { OperationalTaskStatus } from "@/generated/prisma/enums";
import { useLanguage } from "@/lib/i18n/language-context";
import { HostReportingNav } from "@/components/host/reporting/host-reporting-nav";
import { ReportingBreadcrumbs } from "@/components/host/reporting/reporting-ui";

type OperationsData = Awaited<
  ReturnType<typeof import("@/services/host-operational-records.service")["hostOperationalRecordsService"]["overview"]>
>;

const money = (cents: number | null | undefined, currency = "SAR") => {
  if (cents === null || cents === undefined || cents === 0) return `${currency} 0`;
  const val = Math.round(cents / 100);
  return `${currency} ${val.toLocaleString("en-US")}`;
};

// Client Components render once on the server and again in the browser. Use
// UTC fields rather than the environment's locale/time zone so the initial
// HTML always hydrates to the same date text.
const formatStableDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()]
    .map((part, index) => (index === 2 ? String(part) : String(part).padStart(2, "0")))
    .join("/");
};

const formatStableDateTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const dateText = [date.getUTCDate(), date.getUTCMonth() + 1, date.getUTCFullYear()]
    .map((part, index) => (index === 2 ? String(part) : String(part).padStart(2, "0")))
    .join("/");
  return `${dateText}, ${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")} UTC`;
};

export function HostOperationsClient({
  initialData,
  initialListingId,
  initialCurrency,
}: {
  initialData: OperationsData;
  initialListingId: string;
  initialCurrency: string;
}) {
  const { t } = useLanguage();
  const [data, setData] = useState<OperationsData>(initialData);
  const [filterListingId, setFilterListingId] = useState(initialListingId || "");
  const [taskListingId, setTaskListingId] = useState(initialListingId || initialData.listings[0]?.id || "");
  const [maintListingId, setMaintListingId] = useState(initialListingId || initialData.listings[0]?.id || "");

  // Form states - Cleaning
  const [cleaningTitle, setCleaningTitle] = useState("");
  const [cleaningScheduledFor, setCleaningScheduledFor] = useState("");
  const [cleaningCostSAR, setCleaningCostSAR] = useState("");
  const [cleaningNotes, setCleaningNotes] = useState("");
  const [cleaningBookingId, setCleaningBookingId] = useState("");

  // Form states - Maintenance
  const [maintenanceTitle, setMaintenanceTitle] = useState("");
  const [maintenanceEquipment, setMaintenanceEquipment] = useState("");
  const [maintenanceServiceDate, setMaintenanceServiceDate] = useState("");
  const [maintenanceNextServiceDate, setMaintenanceNextServiceDate] = useState("");
  const [maintenanceCostSAR, setMaintenanceCostSAR] = useState("");
  const [maintenanceUsageReading, setMaintenanceUsageReading] = useState("");
  const [maintenanceUsageUnit, setMaintenanceUsageUnit] = useState("hours");
  const [maintenanceNotes, setMaintenanceNotes] = useState("");

  // Filter tabs
  const [cleaningTab, setCleaningTab] = useState<"ALL" | "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE">("ALL");
  const [maintTab, setMaintTab] = useState<"ALL" | "PENDING" | "IN_PROGRESS" | "COMPLETED">("ALL");
  const [createPanel, setCreatePanel] = useState<"CLEANING" | "MAINTENANCE" | null>(null);

  // Cost modal state for quick completion
  const [completionModal, setCompletionModal] = useState<{
    type: "CLEANING" | "MAINTENANCE";
    id: string;
    title: string;
    costSAR: string;
  } | null>(null);

  const [saving, setSaving] = useState<"CLEANING" | "MAINTENANCE" | "UPDATING" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const currency = data.currency || initialCurrency || "SAR";

  const formatTaskStatus = (status: OperationalTaskStatus | string) => {
    switch (status) {
      case OperationalTaskStatus.PENDING:
        return t("dashboard_status_pending", "Pending");
      case OperationalTaskStatus.SCHEDULED:
        return t("host_ops_status_scheduled", "Scheduled");
      case OperationalTaskStatus.IN_PROGRESS:
        return t("host_ops_status_in_progress", "In Progress");
      case OperationalTaskStatus.COMPLETED:
        return t("dashboard_status_completed", "Completed");
      case OperationalTaskStatus.CANCELLED:
        return t("host_ops_status_cancelled", "Cancelled");
      default:
        return status.replaceAll("_", " ");
    }
  };

  const reload = async (listingId = filterListingId) => {
    const params = new URLSearchParams();
    if (listingId) params.set("listingId", listingId);
    if (currency) params.set("currency", currency);
    const query = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(`/api/v1/host/operations${query}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message || t("host_ops_err_load", "Could not load operations data."));
    setData(payload.data);
  };

  const changeFilter = async (listingId: string) => {
    setFilterListingId(listingId);
    if (listingId) {
      setTaskListingId(listingId);
      setMaintListingId(listingId);
    }
    setError(null);
    setSuccess(null);

    // Update browser URL query without reload
    const url = new URL(window.location.href);
    if (listingId) {
      url.searchParams.set("listingId", listingId);
    } else {
      url.searchParams.delete("listingId");
      url.searchParams.delete("propertyId");
    }
    window.history.replaceState({}, "", url.toString());

    startTransition(async () => {
      try {
        await reload(listingId);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t("host_ops_err_filter", "Could not filter operations."));
      }
    });
  };

  const onSelectCheckout = (checkoutId: string) => {
    setCleaningBookingId(checkoutId);
    const found = data.recentCheckouts.find((c) => c.bookingId === checkoutId);
    if (found) {
      setTaskListingId(found.listingId);
      setCleaningTitle(t("host_ops_turnover_prefill", { guestName: found.guestName }, "Turnover clean: {guestName}"));
      setCleaningScheduledFor(`${found.checkoutDate}T11:00`);
    }
  };

  // Reservation options are scoped in the browser as well as verified on the
  // server. This prevents a stale selection from one property being submitted
  // after the host changes the task property.
  const eligibleCheckouts = useMemo(
    () => data.recentCheckouts.filter((checkout) => !taskListingId || checkout.listingId === taskListingId),
    [data.recentCheckouts, taskListingId],
  );

  const createCleaningTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!taskListingId || !cleaningTitle.trim()) {
      setError(t("host_ops_err_cleaning_req", "Please choose a property and provide a task title."));
      return;
    }
    setSaving("CLEANING");
    setError(null);
    setSuccess(null);

    const costCents = cleaningCostSAR ? Math.round(Number.parseFloat(cleaningCostSAR) * 100) : null;
    if (costCents !== null && (Number.isNaN(costCents) || costCents < 0)) {
      setError(t("host_ops_err_cleaning_cost", "Cleaning cost must be a valid non-negative number."));
      setSaving(null);
      return;
    }

    try {
      const response = await fetch("/api/v1/host/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: taskListingId,
          bookingId: cleaningBookingId || null,
          title: cleaningTitle.trim(),
          scheduledFor: cleaningScheduledFor ? new Date(cleaningScheduledFor).toISOString() : null,
          actualExpenseCents: costCents,
          notes: cleaningNotes.trim() || null,
          currency,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_ops_err_create_cleaning", "Could not create cleaning task."));

      setCleaningTitle("");
      setCleaningScheduledFor("");
      setCleaningCostSAR("");
      setCleaningNotes("");
      setCleaningBookingId("");
      setCreatePanel(null);
      setSuccess(t("host_ops_succ_create_cleaning", "Cleaning task created successfully."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_create_cleaning", "Could not create cleaning task."));
    } finally {
      setSaving(null);
    }
  };

  const createMaintenanceRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!maintListingId || !maintenanceTitle.trim()) {
      setError(t("host_ops_err_maint_req", "Please choose a property and provide a maintenance title."));
      return;
    }
    setSaving("MAINTENANCE");
    setError(null);
    setSuccess(null);

    const costCents = maintenanceCostSAR ? Math.round(Number.parseFloat(maintenanceCostSAR) * 100) : null;
    if (costCents !== null && (Number.isNaN(costCents) || costCents < 0)) {
      setError(t("host_ops_err_maint_cost", "Maintenance cost must be a valid non-negative number."));
      setSaving(null);
      return;
    }

    const usageReading = maintenanceUsageReading ? Math.round(Number.parseFloat(maintenanceUsageReading)) : null;

    try {
      const response = await fetch("/api/v1/host/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "MAINTENANCE",
          listingId: maintListingId,
          title: maintenanceTitle.trim(),
          equipmentReference: maintenanceEquipment.trim() || null,
          serviceDate: maintenanceServiceDate ? new Date(maintenanceServiceDate).toISOString() : null,
          nextServiceDate: maintenanceNextServiceDate ? new Date(maintenanceNextServiceDate).toISOString() : null,
          actualExpenseCents: costCents,
          usageReading,
          usageUnit: usageReading !== null ? maintenanceUsageUnit : null,
          notes: maintenanceNotes.trim() || null,
          currency,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_ops_err_create_maint", "Could not create maintenance record."));

      setMaintenanceTitle("");
      setMaintenanceEquipment("");
      setMaintenanceServiceDate("");
      setMaintenanceNextServiceDate("");
      setMaintenanceCostSAR("");
      setMaintenanceUsageReading("");
      setMaintenanceNotes("");
      setCreatePanel(null);
      setSuccess(t("host_ops_succ_create_maint", "Maintenance record created successfully."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_create_maint", "Could not create maintenance record."));
    } finally {
      setSaving(null);
    }
  };

  const updateCleaningStatus = async (id: string, status: OperationalTaskStatus, expenseCents?: number | null) => {
    setError(null);
    setSuccess(null);
    setSaving("UPDATING");
    try {
      const body: Record<string, unknown> = { status };
      if (expenseCents !== undefined) {
        body.actualExpenseCents = expenseCents;
      }
      const response = await fetch(`/api/v1/host/operations/cleaning/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_ops_err_update_cleaning", "Could not update cleaning task."));
      setSuccess(t("host_ops_succ_update_cleaning", { status: formatTaskStatus(status) }, "Task updated to {status}."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_update_cleaning", "Could not update cleaning task."));
    } finally {
      setSaving(null);
    }
  };

  const deleteCleaningTask = async (id: string) => {
    if (!window.confirm(t("host_ops_confirm_delete_cleaning", "Are you sure you want to delete this cleaning task?"))) return;
    setError(null);
    setSuccess(null);
    setSaving("UPDATING");
    try {
      const response = await fetch(`/api/v1/host/operations/cleaning/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(t("host_ops_err_delete_cleaning", "Could not delete cleaning task."));
      setSuccess(t("host_ops_succ_delete_cleaning", "Cleaning task deleted."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_delete_cleaning", "Could not delete cleaning task."));
    } finally {
      setSaving(null);
    }
  };

  const updateMaintenanceStatus = async (id: string, status: OperationalTaskStatus, expenseCents?: number | null) => {
    setError(null);
    setSuccess(null);
    setSaving("UPDATING");
    try {
      const body: Record<string, unknown> = { status };
      if (expenseCents !== undefined) {
        body.actualExpenseCents = expenseCents;
      }
      const response = await fetch(`/api/v1/host/operations/maintenance/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || t("host_ops_err_update_maint", "Could not update maintenance record."));
      setSuccess(t("host_ops_succ_update_maint", { status: formatTaskStatus(status) }, "Maintenance record updated to {status}."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_update_maint", "Could not update maintenance record."));
    } finally {
      setSaving(null);
    }
  };

  const deleteMaintenanceRecord = async (id: string) => {
    if (!window.confirm(t("host_ops_confirm_delete_maint", "Are you sure you want to delete this maintenance record?"))) return;
    setError(null);
    setSuccess(null);
    setSaving("UPDATING");
    try {
      const response = await fetch(`/api/v1/host/operations/maintenance/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(t("host_ops_err_delete_maint", "Could not delete maintenance record."));
      setSuccess(t("host_ops_succ_delete_maint", "Maintenance record deleted."));
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("host_ops_err_delete_maint", "Could not delete maintenance record."));
    } finally {
      setSaving(null);
    }
  };

  const submitCompletionWithCost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!completionModal) return;
    const costCents = completionModal.costSAR ? Math.round(Number.parseFloat(completionModal.costSAR) * 100) : 0;
    if (Number.isNaN(costCents) || costCents < 0) {
      setError(t("host_ops_err_valid_cost", "Please enter a valid non-negative cost."));
      return;
    }

    if (completionModal.type === "CLEANING") {
      await updateCleaningStatus(completionModal.id, OperationalTaskStatus.COMPLETED, costCents);
    } else {
      await updateMaintenanceStatus(completionModal.id, OperationalTaskStatus.COMPLETED, costCents);
    }
    setCompletionModal(null);
  };

  // Filtered task lists
  const filteredCleaningTasks = data.cleaning.tasks.filter((t) => {
    if (cleaningTab === "COMPLETED") return t.status === OperationalTaskStatus.COMPLETED;
    if (cleaningTab === "IN_PROGRESS") return t.status === OperationalTaskStatus.IN_PROGRESS;
    if (cleaningTab === "PENDING") {
      return t.status === OperationalTaskStatus.PENDING || t.status === OperationalTaskStatus.SCHEDULED;
    }
    if (cleaningTab === "OVERDUE") return t.isOverdue;
    return true;
  });

  const filteredMaintenanceRecords = data.maintenance.records.filter((m) => {
    if (maintTab === "COMPLETED") return m.status === OperationalTaskStatus.COMPLETED;
    if (maintTab === "IN_PROGRESS") return m.status === OperationalTaskStatus.IN_PROGRESS;
    if (maintTab === "PENDING") {
      return m.status === OperationalTaskStatus.PENDING || m.status === OperationalTaskStatus.SCHEDULED;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <HostReportingNav
        activeSection="operations"
        listingId={filterListingId || null}
        currency={currency}
      />
      <ReportingBreadcrumbs
        items={[
          { label: t("host_nav_dashboard", "Dashboard"), href: "/host/dashboard" },
          { label: t("host_ops_title", "Property operations") },
        ]}
      />
      {/* ── 1. Top Header & Property Filter ── */}
      <header className="rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-amber-800">
                {t("host_ops_eyebrow", "Dashboard Plus · Property operations")}
              </span>
            </div>
            <h1 className="mt-1 text-2xl sm:text-3xl font-medium tracking-tight text-[#1F1F1F]">
              {t("host_ops_title", "Property operations & turnover")}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-zinc-500 font-normal leading-relaxed max-w-2xl">
              {t("host_ops_subtitle", "Manage turnover cleaning workflows, track preventative maintenance, and record operational expenses that feed directly into your financial analytics.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setCreatePanel(createPanel === "CLEANING" ? null : "CLEANING")}
              className="rounded-full bg-[#1F1F1F] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
            >
              {createPanel === "CLEANING" ? t("host_ops_close_form", "Close form") : t("host_ops_add_cleaning_action", "Add cleaning task")}
            </button>
            <button
              type="button"
              onClick={() => setCreatePanel(createPanel === "MAINTENANCE" ? null : "MAINTENANCE")}
              className="rounded-full border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-[#1F1F1F] transition hover:bg-zinc-50 cursor-pointer"
            >
              {createPanel === "MAINTENANCE" ? t("host_ops_close_form", "Close form") : t("host_ops_add_maintenance_action", "Add maintenance")}
            </button>
            <Link
              href="/host/earnings/analytics"
              className="text-xs font-medium text-zinc-600 hover:text-[#1F1F1F] underline underline-offset-4 transition"
            >
              {t("host_ops_link_analytics", "Advanced Earnings & Profit")}
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-zinc-200/70 pt-4">
          <label className="block w-full max-w-full min-w-0 text-xs font-medium text-zinc-700 sm:w-auto sm:max-w-sm">
            <span>{t("host_ops_filter_by_prop", "Filter by property:")}</span>
            <select
              aria-label={t("host_ops_filter_prop_aria", "Filter operations by property")}
              value={filterListingId}
              onChange={(event) => void changeFilter(event.target.value)}
              className="mt-1 block w-full max-w-full truncate rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal text-zinc-900 shadow-2xs focus:border-[#1F1F1F] focus:outline-hidden sm:min-w-[260px]"
            >
              <option value="">{t("host_ops_all_listings_count", { count: data.listings.length }, "All authorized listings ({count})")}</option>
              {data.listings.map((listing) => (
                <option key={listing.id} value={listing.id}>
                  {listing.title}
                </option>
              ))}
            </select>
          </label>

          {data.selectedListingId && (
            <button
              type="button"
              onClick={() => void changeFilter("")}
              className="mt-5 text-xs font-medium text-amber-800 hover:underline cursor-pointer"
            >
              {t("host_ops_clear_filter", "Clear filter")}
            </button>
          )}
        </div>
      </header>

      {/* ── Alerts ── */}
      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-normal text-rose-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-rose-600 hover:text-rose-950 font-medium ml-4">
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {success && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-normal text-emerald-800 flex items-center justify-between">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-950 font-medium ml-4">
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* ── 2. Top 5 Operational KPI Cards ── */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard
          label={t("host_ops_kpi_cleaning", "Cleaning tasks")}
          value={data.cleaning.total}
          subtitle={t("host_ops_kpi_in_progress", { count: data.cleaning.inProgress }, "{count} in progress")}
        />
        <MetricCard
          label={t("dashboard_status_completed", "Completed")}
          value={data.cleaning.completed}
          subtitle={
            data.cleaning.averageCompletionHours !== null
              ? t("host_ops_kpi_avg_turnaround", { hours: data.cleaning.averageCompletionHours }, "Avg {hours}h turnaround")
              : t("host_ops_kpi_no_completion", "No completion records")
          }
        />
        <MetricCard
          label={t("host_ops_kpi_pending_sched", "Pending / Scheduled")}
          value={data.cleaning.pending}
          subtitle={t("host_ops_kpi_awaiting_turnover", "Awaiting turnover")}
        />
        <MetricCard
          label={t("host_ops_kpi_overdue", "Overdue cleaning")}
          value={data.cleaning.delayed}
          alert={data.cleaning.delayed > 0}
          subtitle={data.cleaning.delayed > 0 ? t("host_ops_kpi_action_req", "Action required") : t("host_ops_kpi_all_on_time", "All tasks on time")}
        />
        <MetricCard
          label={t("host_ops_kpi_total_cost", "Total recorded expenses")}
          value={money(data.financialSummary.totalAllRecordedExpensesCents ?? data.financialSummary.totalOperationsExpenseCents, currency)}
          subtitle={`Cleaning: ${money(data.financialSummary.recordedCleaningExpensesCents, currency)} · Maint: ${money(data.financialSummary.recordedMaintenanceExpensesCents, currency)}${(data.financialSummary.recordedOtherExpensesCents ?? 0) > 0 ? ` · Other: ${money(data.financialSummary.recordedOtherExpensesCents, currency)}` : ""}${(data.financialSummary.unrecordedTaskCostsCents ?? 0) > 0 ? ` · ${money(data.financialSummary.unrecordedTaskCostsCents, currency)} unposted task cost` : ""}`}
        />
      </section>

      {/* ── 3. Cleaning Tasks Workflow Section ── */}
      <section className={`grid min-w-0 gap-6 items-start ${createPanel === "CLEANING" ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]" : ""}`}>
        {/* Left: Cleaning Tasks List */}
        <div className="min-w-0 rounded-3xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="flex min-w-0 flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-800">{t("host_ops_cleaning_eyebrow", "Turnover workflow")}</p>
              <h2 className="mt-0.5 text-lg font-medium text-zinc-950">{t("host_ops_kpi_cleaning", "Cleaning tasks")}</h2>
            </div>

            {/* Filter Tabs */}
            <div className="flex w-full flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 text-xs sm:w-auto">
              <button
                type="button"
                onClick={() => setCleaningTab("ALL")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  cleaningTab === "ALL" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_all_count", { count: data.cleaning.total }, "All ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setCleaningTab("PENDING")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  cleaningTab === "PENDING" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_pending_count", { count: data.cleaning.pending }, "Pending ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setCleaningTab("IN_PROGRESS")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  cleaningTab === "IN_PROGRESS" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_in_prog_count", { count: data.cleaning.inProgress }, "In Progress ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setCleaningTab("COMPLETED")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  cleaningTab === "COMPLETED" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_completed_count", { count: data.cleaning.completed }, "Completed ({count})")}
              </button>
              {data.cleaning.delayed > 0 && (
                <button
                  type="button"
                  onClick={() => setCleaningTab("OVERDUE")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition text-rose-700 ${
                    cleaningTab === "OVERDUE" ? "bg-rose-50 shadow-2xs" : "hover:text-rose-900"
                  }`}
                >
                  {t("host_ops_tab_overdue_count", { count: data.cleaning.delayed }, "Overdue ({count})")}
                </button>
              )}
            </div>
          </div>

          {/* Task List Items */}
          <div className="mt-4 divide-y divide-zinc-100">
            {filteredCleaningTasks.length > 0 ? (
              filteredCleaningTasks.map((task) => {
                const isOverdue = task.isOverdue;

                return (
                  <div key={task.id} className="flex min-w-0 flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                          className={`size-2 rounded-full shrink-0 ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-500"
                              : task.status === "IN_PROGRESS"
                                ? "bg-blue-500"
                                : task.status === "CANCELLED"
                                  ? "bg-zinc-300"
                                  : isOverdue
                                    ? "bg-rose-500"
                                    : "bg-amber-400"
                          }`}
                        />
                        <p className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-950">{task.title}</p>
                        {isOverdue && (
                          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                            {t("host_ops_badge_overdue", "Overdue")}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-800"
                              : task.status === "IN_PROGRESS"
                                ? "bg-blue-50 text-blue-800"
                                : task.status === "CANCELLED"
                                  ? "bg-zinc-100 text-zinc-600"
                                  : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {formatTaskStatus(task.status)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 font-normal">
                        <span className="break-words">{task.listingTitle}</span>
                        <span>·</span>
                        <span>
                          {task.scheduledFor
                            ? formatStableDateTime(task.scheduledFor)
                            : t("host_ops_no_sched_date", "No scheduled date")}
                        </span>
                        {task.actualExpenseCents !== null && task.actualExpenseCents !== undefined && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-zinc-900">
                              {t("host_ops_cost_prefix", { amount: money(task.actualExpenseCents, task.currency || currency) }, "Cost: {amount}")}
                            </span>
                          </>
                        )}
                      </div>

                      {task.guestName && (
                        <p className="mt-1 text-[11px] text-zinc-500 font-normal">
                          {t("host_ops_linked_stay", { guestName: task.guestName, dates: task.bookingDates ?? "" }, "Linked stay: {guestName} ({dates})")}
                        </p>
                      )}

                      {task.notes && (
                        <p className="mt-1 text-xs text-zinc-600 font-normal italic bg-zinc-50 p-2 rounded-lg">
                          &ldquo;{task.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {task.status !== "COMPLETED" && task.status !== "CANCELLED" && (
                        <>
                          {task.status !== "IN_PROGRESS" && (
                            <button
                              type="button"
                              onClick={() => void updateCleaningStatus(task.id, OperationalTaskStatus.IN_PROGRESS)}
                              disabled={saving !== null}
                              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                            >
                              {t("host_ops_btn_start", "Start")}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCompletionModal({
                                type: "CLEANING",
                                id: task.id,
                                title: task.title,
                                costSAR: task.actualExpenseCents ? (task.actualExpenseCents / 100).toString() : "",
                              })
                            }
                            disabled={saving !== null}
                            className="rounded-lg bg-[#1F1F1F] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition cursor-pointer"
                          >
                            {t("host_ops_btn_complete", "Complete")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateCleaningStatus(task.id, OperationalTaskStatus.CANCELLED)}
                            disabled={saving !== null}
                            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 transition"
                          >
                            {t("host_cancel", "Cancel")}
                          </button>
                        </>
                      )}

                      {task.status === "COMPLETED" && (
                        <button
                          type="button"
                          onClick={() =>
                            setCompletionModal({
                              type: "CLEANING",
                              id: task.id,
                              title: task.title,
                              costSAR: task.actualExpenseCents ? (task.actualExpenseCents / 100).toString() : "",
                            })
                          }
                          disabled={saving !== null}
                          className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                        >
                          {t("host_ops_btn_edit_cost", "Edit cost")}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteCleaningTask(task.id)}
                        disabled={saving !== null}
                        className="rounded-lg p-1.5 text-xs text-zinc-400 hover:text-rose-600 transition"
                        aria-label={t("host_ops_delete_cleaning_aria", "Delete cleaning task")}
                      >
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center text-xs text-zinc-500 font-normal">
                <p>{t("host_ops_cleaning_empty", "No cleaning tasks found in this view.")}</p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {t("host_ops_cleaning_empty_desc", "Completed stays do not automatically complete cleaning tasks. Turnover cleaning is an explicit operational action.")}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Add Cleaning Task Form */}
        {createPanel === "CLEANING" && (
        <form onSubmit={createCleaningTask} className="rounded-3xl border border-zinc-200/80 bg-zinc-50/80 p-5 sm:p-6 shadow-2xs">
          <p className="text-xs font-medium text-amber-800">{t("host_ops_new_turnover_eyebrow", "New turnover task")}</p>
          <h2 className="mt-0.5 text-lg font-medium text-zinc-950">{t("host_ops_add_cleaning_title", "Add cleaning task")}</h2>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_dash_sr_property", "Property")}</label>
              <select
                aria-label={t("host_ops_select_prop_cleaning_aria", "Select property for cleaning task")}
                value={taskListingId}
                onChange={(e) => {
                  setTaskListingId(e.target.value);
                  setCleaningBookingId("");
                }}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              >
                {data.listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>

            {eligibleCheckouts.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-zinc-700">
                  {t("host_ops_link_checkout_label", "Link to checkout stay (optional)")}
                </label>
                <select
                  aria-label={t("host_ops_link_checkout_aria", "Link to checkout stay")}
                  value={cleaningBookingId}
                  onChange={(e) => onSelectCheckout(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
                >
                  <option value="">{t("host_ops_select_res_autopop", "Select a reservation to auto-populate...")}</option>
                  {eligibleCheckouts.map((c) => (
                    <option key={c.bookingId} value={c.bookingId}>
                      {c.listingTitle} · {c.guestName} ({t("host_ops_checkout_prefix", { date: c.checkoutDate }, "Checkout {date}")})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_task_title_label", "Task title *")}</label>
              <input
                value={cleaningTitle}
                onChange={(e) => setCleaningTitle(e.target.value)}
                placeholder={t("host_ops_task_title_ph", "e.g. Turnover clean & linen change")}
                required
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_sched_dt_label", "Scheduled date & time")}</label>
              <input
                type="datetime-local"
                value={cleaningScheduledFor}
                onChange={(e) => setCleaningScheduledFor(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">
                {t("host_ops_actual_cleaning_expense_label", { currency }, "Actual cleaning expense ({currency}) (optional)")}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cleaningCostSAR}
                onChange={(e) => setCleaningCostSAR(e.target.value)}
                placeholder={t("host_ops_cleaning_cost_ph", "e.g. 150")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
              <span className="mt-0.5 text-[10px] text-zinc-400 font-normal block">
                {t("host_ops_actual_cleaning_expense_hint", "Only a recorded actual expense syncs into Dashboard Plus; the guest cleaning fee is unchanged.")}
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_notes_label", "Notes (optional)")}</label>
              <textarea
                value={cleaningNotes}
                onChange={(e) => setCleaningNotes(e.target.value)}
                rows={2}
                placeholder={t("host_ops_cleaning_notes_ph", "Special instructions or supplies needed...")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <button
              type="submit"
              disabled={saving !== null}
              className="mt-2 w-full rounded-full bg-[#1F1F1F] px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
            >
              {saving === "CLEANING"
                ? t("host_ops_creating_task", "Creating task…")
                : t("host_ops_create_cleaning_btn", "Create cleaning task")}
            </button>
          </div>
        </form>
        )}
      </section>

      {/* ── 4. Maintenance Service Records Section ── */}
      <section className={`grid min-w-0 gap-6 items-start ${createPanel === "MAINTENANCE" ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]" : ""}`}>
        {/* Left: Maintenance Records List */}
        <div className="min-w-0 rounded-3xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="flex min-w-0 flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-800">{t("host_ops_maint_eyebrow", "Asset upkeep")}</p>
              <h2 className="mt-0.5 text-lg font-medium text-zinc-950">{t("host_ops_maint_title", "Maintenance & service records")}</h2>
            </div>

            {/* Filter Tabs */}
            <div className="flex w-full flex-wrap items-center gap-1 rounded-xl bg-zinc-100 p-1 text-xs sm:w-auto">
              <button
                type="button"
                onClick={() => setMaintTab("ALL")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  maintTab === "ALL" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_all_count", { count: data.maintenance.total }, "All ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setMaintTab("PENDING")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  maintTab === "PENDING" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_pending_count", { count: data.maintenance.pending }, "Pending ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setMaintTab("IN_PROGRESS")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  maintTab === "IN_PROGRESS" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_in_prog_count", { count: data.maintenance.inProgress }, "In Progress ({count})")}
              </button>
              <button
                type="button"
                onClick={() => setMaintTab("COMPLETED")}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  maintTab === "COMPLETED" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {t("host_ops_tab_completed_count", { count: data.maintenance.completed }, "Completed ({count})")}
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-zinc-100">
            {filteredMaintenanceRecords.length > 0 ? (
              filteredMaintenanceRecords.map((record) => {
                const isOverdue = record.isOverdue;

                return (
                  <div key={record.id} className="flex min-w-0 flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                          className={`size-2 rounded-full shrink-0 ${
                            record.status === "COMPLETED"
                              ? "bg-emerald-500"
                              : record.status === "IN_PROGRESS"
                                ? "bg-blue-500"
                                : record.status === "CANCELLED"
                                  ? "bg-zinc-300"
                                  : isOverdue
                                    ? "bg-rose-500"
                                    : "bg-amber-400"
                          }`}
                        />
                        <p className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-950">{record.title}</p>
                        {record.equipmentReference && (
                          <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                            {record.equipmentReference}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            record.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-800"
                              : record.status === "IN_PROGRESS"
                                ? "bg-blue-50 text-blue-800"
                                : record.status === "CANCELLED"
                                  ? "bg-zinc-100 text-zinc-600"
                                  : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {formatTaskStatus(record.status)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 font-normal">
                        <span className="break-words">{record.listingTitle}</span>
                        <span>·</span>
                        <span>
                          {record.serviceDate
                            ? t("host_ops_service_date_val", { date: formatStableDate(record.serviceDate) }, "Service: {date}")
                            : t("host_ops_service_date_unset", "Service date not set")}
                        </span>
                        {record.nextServiceDate && (
                          <>
                            <span>·</span>
                            <span className={isOverdue ? "text-rose-700 font-medium" : ""}>
                              {t("host_ops_next_service_val", { date: formatStableDate(record.nextServiceDate) }, "Next service: {date}")}
                            </span>
                          </>
                        )}
                        {record.actualExpenseCents !== null && record.actualExpenseCents !== undefined && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-zinc-900">
                              {t("host_ops_cost_prefix", { amount: money(record.actualExpenseCents, record.currency || currency) }, "Cost: {amount}")}
                            </span>
                          </>
                        )}
                        {record.usageReading !== null && record.usageReading !== undefined && (
                          <>
                            <span>·</span>
                            <span>
                              {t("host_ops_meter_val", { reading: record.usageReading, unit: record.usageUnit || t("host_ops_units_fallback", "units") }, "Meter: {reading} {unit}")}
                            </span>
                          </>
                        )}
                      </div>

                      {record.notes && (
                        <p className="mt-1 text-xs text-zinc-600 font-normal italic bg-zinc-50 p-2 rounded-lg">
                          &ldquo;{record.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {record.status !== "COMPLETED" && record.status !== "CANCELLED" && (
                        <>
                          {record.status !== "IN_PROGRESS" && (
                            <button
                              type="button"
                              onClick={() => void updateMaintenanceStatus(record.id, OperationalTaskStatus.IN_PROGRESS)}
                              disabled={saving !== null}
                              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                            >
                              {t("host_ops_btn_start", "Start")}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCompletionModal({
                                type: "MAINTENANCE",
                                id: record.id,
                                title: record.title,
                                costSAR: record.actualExpenseCents ? (record.actualExpenseCents / 100).toString() : "",
                              })
                            }
                            disabled={saving !== null}
                            className="rounded-lg bg-[#1F1F1F] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition cursor-pointer"
                          >
                            {t("host_ops_btn_complete", "Complete")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateMaintenanceStatus(record.id, OperationalTaskStatus.CANCELLED)}
                            disabled={saving !== null}
                            className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 transition"
                          >
                            {t("host_cancel", "Cancel")}
                          </button>
                        </>
                      )}

                      {record.status === "COMPLETED" && (
                        <button
                          type="button"
                          onClick={() =>
                            setCompletionModal({
                              type: "MAINTENANCE",
                              id: record.id,
                              title: record.title,
                              costSAR: record.actualExpenseCents ? (record.actualExpenseCents / 100).toString() : "",
                            })
                          }
                          disabled={saving !== null}
                          className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                        >
                          {t("host_ops_btn_edit_cost", "Edit cost")}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteMaintenanceRecord(record.id)}
                        disabled={saving !== null}
                        className="rounded-lg p-1.5 text-xs text-zinc-400 hover:text-rose-600 transition"
                        aria-label={t("host_ops_delete_maint_aria", "Delete maintenance record")}
                      >
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-10 text-center text-xs text-zinc-500 font-normal">
                <p>{t("host_ops_maint_empty", "No maintenance records found in this view.")}</p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {data.maintenance.message}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Add Maintenance Record Form */}
        {createPanel === "MAINTENANCE" && (
        <form onSubmit={createMaintenanceRecord} className="rounded-3xl border border-zinc-200/80 bg-zinc-50/80 p-5 sm:p-6 shadow-2xs">
          <p className="text-xs font-medium text-amber-800">{t("host_ops_prev_maint_eyebrow", "Preventative maintenance")}</p>
          <h2 className="mt-0.5 text-lg font-medium text-zinc-950">{t("host_ops_add_maint_title", "Add maintenance record")}</h2>

          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_dash_sr_property", "Property")}</label>
              <select
                aria-label={t("host_ops_select_prop_maint_aria", "Select property for maintenance record")}
                value={maintListingId}
                onChange={(e) => setMaintListingId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              >
                {data.listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_service_title_label", "Service title *")}</label>
              <input
                value={maintenanceTitle}
                onChange={(e) => setMaintenanceTitle(e.target.value)}
                placeholder={t("host_ops_service_title_ph", "e.g. AC service & coolant refill")}
                required
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_equip_label", "Equipment / Asset reference")}</label>
              <input
                value={maintenanceEquipment}
                onChange={(e) => setMaintenanceEquipment(e.target.value)}
                placeholder={t("host_ops_equip_ph", "e.g. Living Room AC, Water Heater")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700">{t("host_ops_service_date_label", "Service date")}</label>
                <input
                  type="date"
                  value={maintenanceServiceDate}
                  onChange={(e) => setMaintenanceServiceDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">{t("host_ops_next_service_label", "Next service due")}</label>
                <input
                  type="date"
                  value={maintenanceNextServiceDate}
                  onChange={(e) => setMaintenanceNextServiceDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">
                {t("host_ops_actual_maintenance_expense_label", { currency }, "Actual maintenance expense ({currency}) (optional)")}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={maintenanceCostSAR}
                onChange={(e) => setMaintenanceCostSAR(e.target.value)}
                placeholder={t("host_ops_maint_cost_ph", "e.g. 350")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
              <span className="mt-0.5 text-[10px] text-zinc-400 font-normal block">
                {t("host_ops_actual_maintenance_expense_hint", "Only a recorded actual expense syncs into Dashboard Plus operating expenses.")}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zinc-700">{t("host_ops_meter_label", "Meter / Usage reading")}</label>
                <input
                  type="number"
                  min="0"
                  value={maintenanceUsageReading}
                  onChange={(e) => setMaintenanceUsageReading(e.target.value)}
                  placeholder={t("host_ops_meter_ph", "e.g. 2400")}
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700">{t("host_ops_unit_label", "Unit")}</label>
                <input
                  value={maintenanceUsageUnit}
                  onChange={(e) => setMaintenanceUsageUnit(e.target.value)}
                  placeholder={t("host_ops_unit_ph", "e.g. hours, cycles")}
                  className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">{t("host_ops_notes_label", "Notes (optional)")}</label>
              <textarea
                value={maintenanceNotes}
                onChange={(e) => setMaintenanceNotes(e.target.value)}
                rows={2}
                placeholder={t("host_ops_maint_notes_ph", "Technician details, invoice number, warranty notes...")}
                className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-normal"
              />
            </div>

            <button
              type="submit"
              disabled={saving !== null}
              className="mt-2 w-full rounded-full bg-[#1F1F1F] px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
            >
              {saving === "MAINTENANCE"
                ? t("host_ops_creating_record", "Creating record…")
                : t("host_ops_create_maint_btn", "Create maintenance record")}
            </button>
          </div>
        </form>
        )}
      </section>

      {/* ── Quick Completion / Cost Modal ── */}
      {completionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={submitCompletionWithCost}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white p-5 shadow-xl space-y-4 sm:p-6"
          >
            <div>
              <p className="text-xs font-medium text-amber-800">
                {completionModal.type === "CLEANING"
                  ? t("host_ops_modal_turnover_comp", "Turnover Completion")
                  : t("host_ops_modal_maint_comp", "Maintenance Completion")}
              </p>
              <h3 className="mt-1 text-base font-medium text-zinc-950">{completionModal.title}</h3>
              <p className="mt-1 text-xs text-zinc-500 font-normal">
                {t("host_ops_modal_comp_desc", "Confirm completion and record the actual expense paid. This expense will flow directly into your Dashboard Plus operating costs.")}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700">
                {t("host_ops_modal_expense_label", { currency }, "Actual expense amount ({currency})")}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={completionModal.costSAR}
                onChange={(e) => setCompletionModal({ ...completionModal, costSAR: e.target.value })}
                placeholder={t("host_ops_modal_expense_ph", "e.g. 150 (leave empty or 0 if no direct expense)")}
                className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-normal focus:border-zinc-950 focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompletionModal(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
              >
                {t("host_cancel", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving !== null}
                className="rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
              >
                {saving === "UPDATING"
                  ? t("host_license_btn_saving", "Saving…")
                  : t("host_ops_modal_save_complete", "Save & Complete")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  subtitle,
  alert,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  alert?: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-4 transition ${alert ? "border-rose-200 bg-rose-50/40" : "border-zinc-200 bg-white"}`}>
      <p className="text-xs font-normal text-zinc-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-medium tracking-tight ${alert ? "text-rose-700" : "text-zinc-950"}`}>
        {value}
      </p>
      {subtitle && <p className="mt-1 text-[11px] font-normal text-zinc-400">{subtitle}</p>}
    </div>
  );
}
