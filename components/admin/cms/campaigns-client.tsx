"use client";

/* eslint-disable @next/next/no-img-element, react-hooks/set-state-in-effect -- Campaign thumbnails can be user-hosted URLs and effect manages fetch state */

import { useState, useEffect, useCallback, useTransition } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { CampaignModal, type CampaignModalItem } from "@/components/admin/cms/campaign-modal";
import { CampaignHomepagePlacementModal } from "@/components/admin/cms/campaign-homepage-placement-modal";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { hasPermission, PERMISSIONS } from "@/lib/permissions/permissions";
import {
  type CampaignEffectiveStatus,
  type CampaignType,
} from "@/lib/cms/campaign-registry";

interface CampaignStats {
  total: number;
  draft: number;
  scheduled: number;
  active: number;
  paused: number;
  expired: number;
}

type DropdownPosition = {
  right: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
};

type ParticipationDetails = {
  campaignId: string;
  campaignName: string;
  requiresHostAuthorization: boolean;
  summary: {
    selectedProperties: number;
    financiallyEligibleProperties: number;
    pendingInvitations: number;
    pendingHosts?: number;
    partiallyAcceptedHosts?: number;
    renewalRequiredHosts?: number;
    acceptedProperties: number;
    pendingProperties?: number;
    declinedProperties: number;
    withdrawnParticipations: number;
  };
  hosts: Array<{
    hostId: string;
    hostName: string;
    status: "PENDING" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "NOT_REQUIRED";
    authorizationStatus?: "PENDING" | "PARTIALLY_ACCEPTED" | "ACCEPTED" | "RENEWAL_REQUIRED" | "DECLINED" | "WITHDRAWN" | "NOT_REQUIRED";
    authorizedCount?: number;
    pendingCount?: number;
    pendingListingIds?: string[];
    invitedListingIds: string[];
    acceptedListingIds: string[];
    declinedListingIds: string[];
    properties: Array<{ id: string; title: string; city: string | null; country: string | null; stageBStatus: string }>;
  }>;
};

export function CampaignsClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const canCreate = hasPermission(session?.user, PERMISSIONS.CMS_CREATE);
  const canEdit = hasPermission(session?.user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(session?.user, PERMISSIONS.CMS_PUBLISH);
  const canUnpublish = hasPermission(session?.user, PERMISSIONS.CMS_UNPUBLISH);
  const canViewAnalytics = hasPermission(session?.user, PERMISSIONS.CMS_VIEW);

  const [items, setItems] = useState<CampaignModalItem[]>([]);
  const [stats, setStats] = useState<CampaignStats>({
    total: 0,
    draft: 0,
    scheduled: 0,
    active: 0,
    paused: 0,
    expired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<CampaignModalItem | null>(null);
  const [modalInitialTab, setModalInitialTab] = useState(0);

  // Action Dropdown open ID
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition | null>(null);
  const [actionLoading, setActionLoading] = useState<{ id: string; action: string } | null>(null);
  const [deleteConfirmCampaign, setDeleteConfirmCampaign] = useState<CampaignModalItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [participationCampaign, setParticipationCampaign] = useState<CampaignModalItem | null>(null);
  const [participationDetails, setParticipationDetails] = useState<ParticipationDetails | null>(null);
  const [participationLoading, setParticipationLoading] = useState(false);
  const [participationSending, setParticipationSending] = useState<"SEND" | "REMIND" | null>(null);
  const [placementCampaign, setPlacementCampaign] = useState<CampaignModalItem | null>(null);
  const [placementId, setPlacementId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });
      if (search.trim()) params.set("search", search.trim());
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const res = await fetch(`/api/v1/admin/cms/campaigns?${params}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error?.message || data?.message || "Failed to load campaigns.");
      }

      setItems(data.data.items || []);
      setStats(data.data.stats || { total: 0, draft: 0, scheduled: 0, active: 0, paused: 0, expired: 0 });
      setTotalPages(data.data.totalPages || 1);
      setTotalCount(data.data.total || 0);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An error occurred while loading campaigns.";
      setError(message);
      toast.error(message, { title: "Campaigns failed to load" });
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  // A portal is used for row menus because the horizontally scrollable table
  // deliberately clips overflow. Close an open menu when its anchor can move.
  useEffect(() => {
    if (!activeDropdownId) return;
    const closeDropdown = () => setActiveDropdownId(null);
    window.addEventListener("resize", closeDropdown);
    window.addEventListener("scroll", closeDropdown, true);
    return () => {
      window.removeEventListener("resize", closeDropdown);
      window.removeEventListener("scroll", closeDropdown, true);
    };
  }, [activeDropdownId]);

  const toggleActionsDropdown = (campaignId: string, button: HTMLButtonElement) => {
    if (activeDropdownId === campaignId) {
      setActiveDropdownId(null);
      setDropdownPosition(null);
      return;
    }

    const anchor = button.getBoundingClientRect();
    const spaceAbove = anchor.top;
    const spaceBelow = window.innerHeight - anchor.bottom;
    const opensUpward = spaceBelow < 320 && spaceAbove > spaceBelow;
    const availableHeight = Math.max(96, (opensUpward ? spaceAbove : spaceBelow) - 8);

    setDropdownPosition({
      right: Math.max(8, window.innerWidth - anchor.right),
      ...(opensUpward
        ? { bottom: Math.max(8, window.innerHeight - anchor.top + 4) }
        : { top: Math.max(8, anchor.bottom + 4) }),
      maxHeight: availableHeight,
    });
    setActiveDropdownId(campaignId);
  };

  // Execute row actions
  const handleAction = async (id: string, actionName: "publish" | "unpublish" | "pause" | "resume" | "duplicate") => {
    setActiveDropdownId(null);
    setActionLoading({ id, action: actionName });
    setNotice(null);
    setError(null);

    try {
      const res = await fetch(`/api/v1/admin/cms/campaigns/${id}/${actionName}`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        const msg = data?.error?.details && Array.isArray(data.error.details)
          ? data.error.details.map((d: { path?: string; message: string }) => `${d.path ? `${d.path}: ` : ""}${d.message}`).join("; ")
          : data?.error?.message || data?.message || `Failed to ${actionName} campaign.`;
        throw new Error(msg);
      }

      const actionLabels: Record<string, string> = {
        publish: "published",
        unpublish: "unpublished",
        pause: "paused",
        resume: "resumed",
        duplicate: "duplicated as a new draft",
      };

      const message = `Campaign successfully ${actionLabels[actionName] || actionName}.`;
      setNotice(message);
      toast.success(message, { title: "Campaign updated" });
      startTransition(() => {
        fetchCampaigns();
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to execute ${actionName}.`;
      setError(message);
      toast.error(message, { title: "Campaign action failed" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteCampaign = async () => {
    if (!deleteConfirmCampaign) return;
    setIsDeleting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/cms/campaigns/${deleteConfirmCampaign.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.details && Array.isArray(data.error.details)
          ? data.error.details.map((d: { path?: string; message: string }) => `${d.path ? `${d.path}: ` : ""}${d.message}`).join("; ")
          : data?.error?.message || "Failed to delete campaign.";
        throw new Error(msg);
      }
      const message = data?.data?.message || `Campaign "${deleteConfirmCampaign.campaignName}" deleted successfully.`;
      setNotice(message);
      toast.success(message, { title: "Campaign removed" });
      setDeleteConfirmCampaign(null);
      startTransition(() => {
        fetchCampaigns();
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to delete campaign.";
      setError(message);
      toast.error(message, { title: "Campaign delete failed" });
    } finally {
      setIsDeleting(false);
    }
  };

  const openCreateModal = () => {
    setSelectedCampaign(null);
    setModalInitialTab(0);
    setModalOpen(true);
  };

  const openEditModal = (campaign: CampaignModalItem) => {
    setSelectedCampaign(campaign);
    setModalInitialTab(0);
    setModalOpen(true);
  };

  const openPreviewModal = (campaign: CampaignModalItem) => {
    setSelectedCampaign(campaign);
    setModalInitialTab(5); // Tab 5 is Preview & Review
    setModalOpen(true);
  };

  const openHomepagePlacement = (campaign: CampaignModalItem, existingPlacementId?: string | null) => {
    setActiveDropdownId(null);
    setPlacementCampaign(campaign);
    setPlacementId(existingPlacementId || null);
  };

  const viewAnalytics = () => {
    setActiveDropdownId(null);
    router.push("/admin/cms/campaigns/analytics");
  };

  const openParticipation = async (campaign: CampaignModalItem) => {
    setActiveDropdownId(null);
    setParticipationCampaign(campaign);
    setParticipationDetails(null);
    setParticipationLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/campaigns/${campaign.id}/participation`);
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || "Failed to load host participation.");
      setParticipationDetails(data.data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load host participation.";
      setError(message);
      toast.error(message, { title: "Campaign participation failed" });
    } finally {
      setParticipationLoading(false);
    }
  };

  const sendParticipationInvitations = async (resend: boolean) => {
    if (!participationCampaign) return;
    setParticipationSending(resend ? "REMIND" : "SEND");
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/campaigns/${participationCampaign.id}/participation/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resend }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || "Failed to send invitations.");
      const result = data.data as {
        invitationsCreated?: number;
        remindersSent?: number;
        missingInvitationsCount?: number;
        skippedRecentReminderCount?: number;
        message?: string;
      } | undefined;
      const message =
        result?.message ||
        (resend ? "Pending host invitation reminders were sent." : "Pending host invitations were sent.");
      setNotice(message);
      const sentSomething = (result?.invitationsCreated || 0) > 0 || (result?.remindersSent || 0) > 0;
      if (sentSomething) {
        toast.success(message, { title: resend ? "Reminders sent" : "Campaign invitations sent" });
      } else {
        toast.info(message, { title: resend ? "No reminders sent" : "No new invitations" });
      }
      await openParticipation(participationCampaign);
      fetchCampaigns();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send invitations.";
      setError(message);
      toast.error(message, { title: "Campaign invitation failed" });
    } finally {
      setParticipationSending(null);
    }
  };

  const getStatusBadge = (status: CampaignEffectiveStatus) => {
    switch (status) {
      case "ACTIVE":
        return <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Active</span>;
      case "SCHEDULED":
        return <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Scheduled</span>;
      case "PAUSED":
        return <span className="inline-flex items-center rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">Paused</span>;
      case "EXPIRED":
        return <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">Expired</span>;
      case "UNPUBLISHED":
        return <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">Unpublished</span>;
      case "DRAFT":
      default:
        return <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">Draft</span>;
    }
  };

  const getFinancialReadinessBadge = (readiness?: string) => {
    switch (readiness) {
      case "READY":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Ready
          </span>
        );
      case "AWAITING_HOST_AUTHORIZATION":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-600/20">
            <span className="size-1.5 rounded-full bg-amber-500" />
            Awaiting Host Auth
          </span>
        );
      case "NO_ELIGIBLE_PROPERTIES":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-600/20">
            <span className="size-1.5 rounded-full bg-rose-500" />
            No Properties
          </span>
        );
      case "INTEGRATION_PENDING":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-blue-600/20">
            <span className="size-1.5 rounded-full bg-blue-500" />
            Pending
          </span>
        );
      case "NOT_APPLICABLE":
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 ring-1 ring-zinc-400/20">
            N/A
          </span>
        );
    }
  };

  const getTypeBadge = (type: CampaignType) => {
    switch (type) {
      case "MARKETING":
        return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">Marketing</span>;
      case "AUTOMATIC_DISCOUNT":
        return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Auto Discount</span>;
      case "COUPON":
        return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">Coupon</span>;
    }
  };

  const getHomepagePlacementBadge = (campaign: CampaignModalItem) => {
    const placement = campaign.homepagePlacement;
    if (!placement || placement.status === "NOT_ADDED") {
      return <span className="inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">Not Added</span>;
    }
    if (placement.status === "DRAFT") {
      return <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">Draft Placement</span>;
    }
    if (placement.status === "HIDDEN") {
      return <span className="inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">Hidden</span>;
    }
    if (campaign.effectiveStatus === "PAUSED") {
      return <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">Campaign Paused</span>;
    }
    if (campaign.effectiveStatus === "EXPIRED") {
      return <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-700">Campaign Expired</span>;
    }
    if (campaign.effectiveStatus === "UNPUBLISHED" || campaign.effectiveStatus === "DRAFT") {
      return <span className="inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">Campaign Unpublished</span>;
    }
    if (campaign.effectiveStatus === "SCHEDULED") {
      return <span className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">Scheduled</span>;
    }
    if (campaign.audience?.audienceType && campaign.audience.audienceType !== "ALL") {
      return <span className="inline-flex rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-700">Audience Restricted</span>;
    }
    if (campaign.financialReadiness === "AWAITING_HOST_AUTHORIZATION" || campaign.financialReadiness === "NO_ELIGIBLE_PROPERTIES") {
      return <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">Awaiting Eligibility</span>;
    }
    return <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Published Placement</span>;
  };

  return (
    <div className="mx-auto w-full max-w-[1680px] space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-zinc-900 tracking-tight">
            Promotions &amp; Campaigns
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Create, manage and publish marketing promotions, automated discounts, and coupons.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-zinc-800 transition"
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            Create Campaign
          </button>
        )}
      </div>

      {/* Feedback Banners */}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <svg className="size-5 text-emerald-600 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span>{notice}</span>
          </div>
          <button onClick={() => setNotice(null)} className="text-xs text-emerald-700 hover:text-emerald-900">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <svg className="size-5 text-rose-600 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span>{error}</span>
          </div>
          <button onClick={() => fetchCampaigns()} className="text-xs text-rose-700 underline hover:text-rose-900">
            Retry
          </button>
        </div>
      )}

      {/* Actual Summary Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Total Campaigns</span>
          <span className="mt-1 text-2xl font-medium text-zinc-900 block">{stats.total}</span>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Draft</span>
          <span className="mt-1 text-2xl font-medium text-zinc-700 block">{stats.draft}</span>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Scheduled</span>
          <span className="mt-1 text-2xl font-medium text-amber-700 block">{stats.scheduled}</span>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Active</span>
          <span className="mt-1 text-2xl font-medium text-emerald-700 block">{stats.active}</span>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Paused</span>
          <span className="mt-1 text-2xl font-medium text-orange-700 block">{stats.paused}</span>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <span className="text-xs text-zinc-500 font-medium block">Expired</span>
          <span className="mt-1 text-2xl font-medium text-rose-700 block">{stats.expired}</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <svg className="absolute left-3 top-2.5 size-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search campaigns by name, heading, or slug..."
            className="w-full rounded-lg border border-zinc-200 pl-9 pr-4 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none"
          >
            <option value="ALL">All Campaign Types</option>
            <option value="MARKETING">Marketing</option>
            <option value="AUTOMATIC_DISCOUNT">Automatic Discount</option>
            <option value="COUPON">Coupon</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="EXPIRED">Expired</option>
            <option value="UNPUBLISHED">Unpublished</option>
          </select>

          {(search || typeFilter !== "ALL" || statusFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("ALL");
                setStatusFilter("ALL");
                setPage(1);
              }}
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Campaign Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1280px] text-left text-sm text-zinc-600">
            <thead className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3.5 min-w-[230px]">Campaign</th>
                <th className="px-4 py-3.5 min-w-[170px]">Type &amp; Properties</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Audience</th>
                <th className="px-4 py-3.5 min-w-[165px]">Offer &amp; Funding</th>
                <th className="px-4 py-3.5 min-w-[140px]">Host Participation</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Readiness</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Homepage</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Status &amp; Schedule</th>
                <th className="px-5 py-3.5 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {loading ? (
                // Skeleton loading state
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="size-10 rounded-lg bg-zinc-200 shrink-0" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-4 w-32 rounded bg-zinc-200" />
                          <div className="h-3 w-20 rounded bg-zinc-100" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4"><div className="h-5 w-16 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-20 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-24 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-28 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-5 w-14 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-20 rounded bg-zinc-200" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-16 rounded bg-zinc-200" /></td>
                    <td className="px-5 py-4 text-right"><div className="inline-block h-8 w-16 rounded bg-zinc-200" /></td>
                  </tr>
                ))
              ) : items.length === 0 ? (
                // Empty state
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center">
                    <div className="mx-auto max-w-sm space-y-3">
                      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                        <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                      </div>
                      <p className="text-sm font-medium text-zinc-900">No campaigns found</p>
                      <p className="text-xs text-zinc-500">
                        {search || typeFilter !== "ALL" || statusFilter !== "ALL"
                          ? "Try clearing filters to see existing campaigns."
                          : "Get started by creating your first promotional or marketing campaign."}
                      </p>
                      {canCreate && !search && typeFilter === "ALL" && statusFilter === "ALL" && (
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition"
                        >
                          Create Campaign
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((campaign) => (
                  <tr key={campaign.id} className="hover:bg-zinc-50/50 transition">
                    {/* Cover & Name */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-zinc-100 border border-zinc-200">
                          {campaign.coverImageUrl ? (
                            <img
                              src={campaign.coverImageUrl}
                              alt={campaign.coverImageAlt || campaign.campaignName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-zinc-400">
                              <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-zinc-900 text-sm">
                            {campaign.campaignName}
                          </p>
                          <p className="text-xs text-zinc-400 font-mono truncate">
                            /{campaign.slug}
                          </p>
                          {campaign.promotionalLabel && (
                            <span className="inline-block mt-0.5 rounded bg-zinc-100 px-1.5 py-0.2 text-[10px] text-zinc-600 font-medium">
                              {campaign.promotionalLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Type & Properties */}
                    <td className="px-4 py-4 text-xs">
                      <div>
                        {getTypeBadge(campaign.campaignType)}
                        <p className="mt-1 font-medium text-zinc-800 text-[11px]">
                          {campaign.selectionSummary || "Automatic"}
                        </p>
                      </div>
                    </td>

                    {/* Audience */}
                    <td className="px-4 py-4 text-xs text-zinc-700">
                      <span className="font-medium text-zinc-800">
                        {campaign.audienceSummary || "All Guests"}
                      </span>
                    </td>

                    {/* Discount & Funding */}
                    <td className="px-4 py-4 text-xs text-zinc-800">
                      <div>
                        <span className="font-medium">{campaign.discountSummary}</span>
                        {campaign.couponCode && (
                          <div className="mt-0.5 font-mono text-[11px] text-purple-700">
                            CODE: {campaign.couponCode}
                          </div>
                        )}
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {campaign.fundingSource
                            ? campaign.fundingSource === "SHARED"
                              ? `Shared (${campaign.offer?.platformSharePercent ?? 50}% / ${campaign.offer?.hostSharePercent ?? 50}%)`
                              : campaign.fundingSource === "HOMYZ"
                              ? "Homyz-funded"
                              : "Host-funded"
                            : "—"}
                        </p>
                      </div>
                    </td>

                    {/* Host Participation */}
                    <td className="px-4 py-4 text-xs">
                      <span className="inline-block font-medium text-zinc-800">
                        {campaign.hostParticipationSummary || "—"}
                      </span>
                    </td>

                    {/* Financial Readiness */}
                    <td className="px-4 py-4 whitespace-nowrap">
                      {getFinancialReadinessBadge(campaign.financialReadiness)}
                    </td>

                    {/* Homepage placement is separate from campaign publication. */}
                    <td className="px-4 py-4 text-xs whitespace-nowrap">
                      <div className="space-y-1">
                        {getHomepagePlacementBadge(campaign)}
                        {campaign.homepagePlacement?.styles[0] && (
                          <p className="max-w-32 truncate text-[10px] text-zinc-500">
                            {campaign.homepagePlacement.styles[0].replaceAll("CAMPAIGN_", "").replaceAll("_", " ")}
                          </p>
                        )}
                      </div>
                    </td>

                    {/* Status & Schedule */}
                    <td className="px-4 py-4 text-xs whitespace-nowrap">
                      <div>
                        {getStatusBadge(campaign.effectiveStatus as CampaignEffectiveStatus)}
                        <div className="mt-1 text-[11px] text-zinc-500">
                          {campaign.schedule?.startImmediately ? (
                            <span>Immediate {campaign.schedule.endAt ? `→ ${new Date(campaign.schedule.endAt).toLocaleDateString()}` : ""}</span>
                          ) : campaign.schedule?.startAt ? (
                            <span>
                              {new Date(campaign.schedule.startAt).toLocaleDateString()}
                              {campaign.schedule.endAt ? ` → ${new Date(campaign.schedule.endAt).toLocaleDateString()}` : ""}
                            </span>
                          ) : (
                            <span className="text-zinc-400">Upon publish</span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="relative inline-flex items-center gap-1.5">
                        {actionLoading?.id === campaign.id ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 animate-pulse">
                            <span className="size-2 rounded-full bg-amber-500 animate-ping" />
                            Processing...
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(campaign)}
                              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => openPreviewModal(campaign)}
                              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
                            >
                              Preview
                            </button>

                            {/* Dropdown Toggle */}
                            <button
                              type="button"
                              onClick={(event) => toggleActionsDropdown(campaign.id, event.currentTarget)}
                              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-50 transition"
                              aria-expanded={activeDropdownId === campaign.id}
                              aria-label={`More actions for ${campaign.campaignName}`}
                            >
                              <svg className="size-4" fill="currentColor" viewBox="0 0 20 20">
                                <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                              </svg>
                            </button>
                          </>
                        )}

                        {/* Actions Dropdown Menu */}
                        {activeDropdownId === campaign.id && dropdownPosition && createPortal(
                          <div
                            className="fixed z-[100] w-44 overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 text-left shadow-lg"
                            style={dropdownPosition}
                            onMouseLeave={() => {
                              setActiveDropdownId(null);
                              setDropdownPosition(null);
                            }}
                          >
                            {/* Duplicate */}
                            {canCreate && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => handleAction(campaign.id, "duplicate")}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                                Duplicate Draft
                              </button>
                            )}

                            {canEdit && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => openHomepagePlacement(campaign, campaign.homepagePlacement?.placementIds[0])}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4M5 4h14v6H5z" />
                                </svg>
                                {campaign.homepagePlacement?.status && campaign.homepagePlacement.status !== "NOT_ADDED" ? "Manage Homepage Placement" : "Add to Homepage"}
                              </button>
                            )}

                            {canViewAnalytics && (
                              <button
                                type="button"
                                onClick={viewAnalytics}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-zinc-700 hover:bg-zinc-50"
                              >
                                <svg className="size-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 19V5m0 14h16M8 16v-4m4 4V8m4 8v-6" /></svg>
                                View Analytics
                              </button>
                            )}

                            {canEdit && campaign.publicationState === "PUBLISHED" && campaign.campaignType !== "MARKETING" && campaign.fundingSource !== "HOMYZ" && (
                              <button
                                type="button"
                                onClick={() => openParticipation(campaign)}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-amber-800 hover:bg-amber-50"
                              >
                                <svg className="size-3.5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m18-10a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></svg>
                                Manage Host Participation
                              </button>
                            )}

                            {/* Publish (if Draft or Unpublished) */}
                            {canPublish && (campaign.publicationState === "DRAFT" || campaign.publicationState === "UNPUBLISHED") && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => handleAction(campaign.id, "publish")}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                                </svg>
                                Publish Campaign
                              </button>
                            )}

                            {/* Pause (if Published and not Paused) */}
                            {canEdit && campaign.publicationState === "PUBLISHED" && !campaign.paused && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => handleAction(campaign.id, "pause")}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-orange-700 hover:bg-orange-50 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 9v6m4-6v6" />
                                </svg>
                                Pause Campaign
                              </button>
                            )}

                            {/* Resume (if Published and Paused) */}
                            {canEdit && campaign.publicationState === "PUBLISHED" && campaign.paused && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => handleAction(campaign.id, "resume")}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                                </svg>
                                Resume Campaign
                              </button>
                            )}

                            {/* Unpublish */}
                            {canUnpublish && campaign.publicationState === "PUBLISHED" && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => handleAction(campaign.id, "unpublish")}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50 border-t border-zinc-100 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                                </svg>
                                Unpublish
                              </button>
                            )}

                            {/* Delete Campaign */}
                            {canEdit && (
                              <button
                                type="button"
                                disabled={Boolean(actionLoading)}
                                onClick={() => {
                                  setActiveDropdownId(null);
                                  setDeleteConfirmCampaign(campaign);
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 border-t border-zinc-100 disabled:opacity-50"
                              >
                                <svg className="size-3.5 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                Delete Campaign
                              </button>
                            )}
                          </div>,
                          document.body,
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Server-side Pagination Bar */}
        {!loading && items.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200 px-5 py-3 text-xs text-zinc-500">
            <span>
              Showing page <span className="font-medium text-zinc-800">{page}</span> of{" "}
              <span className="font-medium text-zinc-800">{totalPages}</span> (Total {totalCount} campaigns)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 transition"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 transition"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Shared Create / Edit Modal */}
      {modalOpen && (
        <CampaignModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          campaign={selectedCampaign}
          initialTab={modalInitialTab}
          onSaved={() => {
            fetchCampaigns();
          }}
        />
      )}

      <CampaignHomepagePlacementModal
        isOpen={Boolean(placementCampaign)}
        campaign={placementCampaign}
        initialPlacementId={placementId}
        canPublish={canPublish}
        onClose={() => {
          setPlacementCampaign(null);
          setPlacementId(null);
        }}
        onChanged={(message) => {
          setNotice(message);
          toast.success(message, { title: "Homepage placement updated" });
          fetchCampaigns();
        }}
      />

      {/* Delete Confirmation Modal */}
      {deleteConfirmCampaign && (
        <ModalOverlay
          isOpen={Boolean(deleteConfirmCampaign)}
          onClose={() => !isDeleting && setDeleteConfirmCampaign(null)}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
        >
          <div className="relative mx-auto flex w-full max-w-md flex-col rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-black/5 dark:bg-zinc-900">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                  Delete Campaign
                </h3>
                <p className="text-xs text-zinc-500">
                  This will remove the campaign from the admin portal.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-300">
              <span className="font-medium text-zinc-900 dark:text-zinc-100 block mb-1">
                {deleteConfirmCampaign.campaignName}
              </span>
              <span className="text-zinc-500 block">
                Slug: {deleteConfirmCampaign.slug} • Type: {deleteConfirmCampaign.campaignType}
              </span>
            </div>

            <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">
              Are you sure you want to delete this campaign? If the campaign is currently published, it will be immediately removed from public display. Historical booking, discount, and payout records will remain preserved.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmCampaign(null)}
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition cursor-pointer dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteCampaign}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
              >
                {isDeleting ? "Deleting..." : "Delete Campaign"}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {participationCampaign && (
        <ModalOverlay
          isOpen
          onClose={() => !participationSending && setParticipationCampaign(null)}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
        >
          <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-200 p-5">
              <div>
                <h2 className="text-base font-medium text-zinc-900">Host Participation</h2>
                <p className="mt-1 text-xs text-zinc-500">{participationCampaign.campaignName}</p>
              </div>
              <button type="button" onClick={() => setParticipationCampaign(null)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" aria-label="Close host participation">×</button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {participationLoading ? <div className="h-44 animate-pulse rounded-xl bg-zinc-100" /> : participationDetails ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      ["Selected", participationDetails.summary.selectedProperties],
                      ["Financially eligible", participationDetails.summary.financiallyEligibleProperties],
                      ["Awaiting hosts", participationDetails.summary.pendingInvitations],
                      ["Authorized properties", participationDetails.summary.acceptedProperties],
                      ["Pending properties", participationDetails.summary.pendingProperties ?? 0],
                      ["Declined properties", participationDetails.summary.declinedProperties],
                    ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3"><p className="text-[11px] text-zinc-500">{label}</p><p className="mt-1 text-lg font-medium text-zinc-900">{value}</p></div>)}
                  </div>
                  <p className="mt-4 text-xs text-zinc-600">Only Hosts can accept financial terms. Pending, declined, and withdrawn properties remain excluded from the campaign until individually authorized.</p>
                  <div className="mt-4 space-y-3">
                    {participationDetails.hosts.map((host) => {
                      const authState = host.authorizationStatus || host.status;
                      const badgeClass =
                        authState === "ACCEPTED"
                          ? "bg-emerald-50 text-emerald-700"
                          : authState === "PARTIALLY_ACCEPTED"
                            ? "bg-blue-50 text-blue-700"
                            : authState === "PENDING" || authState === "RENEWAL_REQUIRED"
                              ? "bg-amber-50 text-amber-800"
                              : authState === "DECLINED"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-zinc-100 text-zinc-700";
                      const authorizedCount = host.authorizedCount ?? host.acceptedListingIds.length;
                      const pendingCount = host.pendingCount ?? (host.pendingListingIds?.length || 0);
                      return (
                        <div key={host.hostId} className="rounded-xl border border-zinc-200 p-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium text-zinc-900">{host.hostName}</p>
                              <p className="text-[11px] text-zinc-500">
                                {authorizedCount}/{host.properties.length} authorized
                                {pendingCount > 0 ? ` · ${pendingCount} pending` : ""}
                              </p>
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${badgeClass}`}>
                              {authState.replaceAll("_", " ")}
                            </span>
                          </div>
                          <ul className="mt-2 space-y-1 text-xs text-zinc-600">
                            {host.properties.map((property) => (
                              <li key={property.id}>
                                {property.title} <span className="text-zinc-400">• {property.stageBStatus.replaceAll("_", " ")}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : <p className="text-sm text-rose-700">Host participation could not be loaded.</p>}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 p-4">
              <button type="button" onClick={() => sendParticipationInvitations(false)} disabled={participationLoading || Boolean(participationSending)} className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{participationSending === "SEND" ? "Sending…" : "Send pending invitations"}</button>
              <button type="button" onClick={() => sendParticipationInvitations(true)} disabled={participationLoading || Boolean(participationSending)} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 disabled:opacity-50">{participationSending === "REMIND" ? "Sending…" : "Resend pending reminders"}</button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
