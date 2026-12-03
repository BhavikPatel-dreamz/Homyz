"use client";

/* eslint-disable @next/next/no-img-element -- Host campaign and property images can be user-hosted or CDN URLs */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { HostInvitationSummaryItem } from "@/services/campaign-eligibility.service";
import {
  AllPropertiesModal,
  CampaignDetailsModal,
  ConfirmCampaignActionModal,
  formatCampaignDateRange,
  getCampaignStatusMeta,
  getPropertyAuthBadge,
} from "./host-promotions-modals";
import { useLanguage } from "@/lib/i18n/language-context";

type PromotionsTab = "ALL" | "PENDING" | "ACTIVE" | "HISTORY";

function isCampaignLiveOrScheduled(inv: HostInvitationSummaryItem): boolean {
  return inv.effectiveStatus === "ACTIVE" || inv.effectiveStatus === "SCHEDULED";
}

function isPendingInvitation(inv: HostInvitationSummaryItem): boolean {
  return (
    isCampaignLiveOrScheduled(inv) &&
    inv.requiresHostAuthorization &&
    (inv.authorizationStatus === "PENDING" ||
      inv.authorizationStatus === "PARTIALLY_ACCEPTED" ||
      inv.authorizationStatus === "RENEWAL_REQUIRED")
  );
}

function isActiveParticipation(inv: HostInvitationSummaryItem): boolean {
  return (
    isCampaignLiveOrScheduled(inv) &&
    (!inv.requiresHostAuthorization ||
      inv.authorizationStatus === "ACCEPTED" ||
      inv.authorizationStatus === "PARTIALLY_ACCEPTED" ||
      inv.authorizedCount > 0)
  );
}

function isHistoryItem(inv: HostInvitationSummaryItem): boolean {
  return (
    !isCampaignLiveOrScheduled(inv) ||
    inv.authorizationStatus === "DECLINED" ||
    inv.authorizationStatus === "WITHDRAWN"
  );
}

export function HostPromotionsWorkspace() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const targetCampaignId = searchParams?.get("campaignId")?.trim() || null;
  const targetInvitationId = searchParams?.get("invitationId")?.trim() || null;

  const [invitations, setInvitations] = useState<HostInvitationSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [deepLinkNotice, setDeepLinkNotice] = useState<{
    tone: "info" | "warning";
    message: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<PromotionsTab>("ALL");
  const [selectedListingsMap, setSelectedListingsMap] = useState<Record<string, string[]>>({});
  const [termsAcknowledgedMap, setTermsAcknowledgedMap] = useState<Record<string, boolean>>({});
  const [expandedFundingMap, setExpandedFundingMap] = useState<Record<string, boolean>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [highlightedCampaignId, setHighlightedCampaignId] = useState<string | null>(null);

  // Modals
  const [detailsModalInvitation, setDetailsModalInvitation] = useState<HostInvitationSummaryItem | null>(null);
  const [propertiesModalCampaignId, setPropertiesModalCampaignId] = useState<string | null>(null);
  const [confirmActionModal, setConfirmActionModal] = useState<{
    invitation: HostInvitationSummaryItem;
    action: "DECLINE" | "WITHDRAW";
  } | null>(null);

  const handledDeepLinkRef = useRef<string | null>(null);

  const fetchInvitations = useCallback(async (options?: { showSpinner?: boolean }) => {
    if (options?.showSpinner) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetch("/api/v1/host/campaign-invitations", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || t("host_promo_err_load", "Failed to load promotions and campaigns."));
      }
      const items: HostInvitationSummaryItem[] = data.data || [];
      setError(null);
      setInvitations(items);

      const initialMap: Record<string, string[]> = {};
      for (const inv of items) {
        if (inv.authorizationStatus === "PARTIALLY_ACCEPTED") {
          initialMap[inv.campaignId] = [...inv.pendingListingIds];
        } else if (
          inv.authorizationStatus === "RENEWAL_REQUIRED" ||
          inv.authorizationStatus === "PENDING"
        ) {
          initialMap[inv.campaignId] =
            inv.pendingListingIds.length > 0
              ? [...inv.pendingListingIds]
              : inv.eligibleProperties.map((p) => p.id);
        } else {
          initialMap[inv.campaignId] =
            inv.acceptedListingIds && inv.acceptedListingIds.length > 0
              ? [...inv.acceptedListingIds]
              : inv.eligibleProperties.map((p) => p.id);
        }
      }
      setSelectedListingsMap(initialMap);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("host_promo_err_load_generic", "An error occurred while loading promotions."));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchInvitations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchInvitations, targetCampaignId, targetInvitationId]);

  // Reset deep-link latch whenever query params change
  useEffect(() => {
    handledDeepLinkRef.current = null;
  }, [targetCampaignId, targetInvitationId]);

  // Resolve deep-linked campaign (?campaignId=...&invitationId=...)
  useEffect(() => {
    if (loading || !targetCampaignId) return;
    const deepLinkKey = `${targetCampaignId}:${targetInvitationId || ""}`;
    if (handledDeepLinkRef.current === deepLinkKey) return;
    handledDeepLinkRef.current = deepLinkKey;

    const match = invitations.find((inv) => inv.campaignId === targetCampaignId);

    if (match) {
      let scrollTimer: number | undefined;
      let highlightTimer: number | undefined;

      const applyTimer = window.setTimeout(() => {
        if (isPendingInvitation(match)) {
          setActiveTab("PENDING");
        } else if (isActiveParticipation(match)) {
          setActiveTab("ACTIVE");
        } else {
          setActiveTab("HISTORY");
        }

        if (targetInvitationId || isPendingInvitation(match)) {
          setExpandedFundingMap((prev) => ({ ...prev, [match.campaignId]: true }));
        }

        if (match.effectiveStatus === "EXPIRED") {
          setDeepLinkNotice({
            tone: "info",
            message: t("host_promo_deeplink_expired", { heading: match.publicHeading }, "Showing \"{heading}\" in Participation History — this campaign has expired."),
          });
        } else if (match.effectiveStatus === "PAUSED") {
          setDeepLinkNotice({
            tone: "warning",
            message: t("host_promo_deeplink_paused", { heading: match.publicHeading }, "\"{heading}\" is currently paused by Homyz."),
          });
        } else if (match.effectiveStatus === "UNPUBLISHED") {
          setDeepLinkNotice({
            tone: "info",
            message: t("host_promo_deeplink_ended", { heading: match.publicHeading }, "\"{heading}\" has ended and is stored in your Participation History."),
          });
        } else {
          setDeepLinkNotice(null);
        }

        setHighlightedCampaignId(match.campaignId);
        scrollTimer = window.setTimeout(() => {
          const el = document.getElementById(`campaign-card-${match.campaignId}`);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 120);

        highlightTimer = window.setTimeout(() => {
          setHighlightedCampaignId((curr) => (curr === match.campaignId ? null : curr));
        }, 4500);
      }, 0);

      return () => {
        window.clearTimeout(applyTimer);
        if (scrollTimer !== undefined) window.clearTimeout(scrollTimer);
        if (highlightTimer !== undefined) window.clearTimeout(highlightTimer);
      };
    }

    // Campaign not in active list: check server-validated resolution for edge cases
    let cancelled = false;
    fetch(`/api/v1/host/campaign-invitations/${encodeURIComponent(targetCampaignId)}`, {
      cache: "no-store",
    })
      .then(async (res) => ({ ok: res.ok, json: await res.json() }))
      .then(({ ok, json }) => {
        if (cancelled) return;
        const resolution = json?.data;
        if (!ok || !resolution) {
          setDeepLinkNotice({
            tone: "warning",
            message: t("host_promo_deeplink_unavailable", "The referenced campaign is no longer available or does not apply to your properties."),
          });
          return;
        }
        setDeepLinkNotice({
          tone: resolution.accessible ? "info" : "warning",
          message:
            resolution.message ||
            t("host_promo_deeplink_unavailable", "The referenced campaign is no longer available or does not apply to your properties."),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setDeepLinkNotice({
            tone: "warning",
            message: t("host_promo_deeplink_resolve_err", "Unable to resolve the referenced campaign right now."),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loading, invitations, targetCampaignId, targetInvitationId, t]);

  const handleToggleListing = useCallback((campaignId: string, listingId: string) => {
    setSelectedListingsMap((prev) => {
      const current = prev[campaignId] || [];
      const next = current.includes(listingId)
        ? current.filter((id) => id !== listingId)
        : [...current, listingId];
      return { ...prev, [campaignId]: next };
    });
  }, []);

  const handleToggleSelectAll = useCallback((campaignId: string, allIds: string[]) => {
    setSelectedListingsMap((prev) => {
      const current = prev[campaignId] || [];
      const allSelected = allIds.every((id) => current.includes(id));
      return { ...prev, [campaignId]: allSelected ? [] : [...allIds] };
    });
  }, []);

  const handleRespond = async (
    invitation: HostInvitationSummaryItem,
    action: "ACCEPT" | "DECLINE" | "WITHDRAW",
  ) => {
    setSubmittingId(invitation.campaignId);
    setError(null);
    setActionSuccess(null);

    const actionableListingIds =
      invitation.authorizationStatus === "PARTIALLY_ACCEPTED"
        ? (selectedListingsMap[invitation.campaignId] || []).filter((id) =>
            invitation.pendingListingIds.includes(id),
          )
        : selectedListingsMap[invitation.campaignId] || [];
    const termsAcknowledged = Boolean(termsAcknowledgedMap[invitation.campaignId]);

    if (action === "ACCEPT" && invitation.requiresHostAuthorization && !termsAcknowledged) {
      setError(t("host_promo_err_terms_ack", "Please review and confirm the funding terms before joining this campaign."));
      setSubmittingId(null);
      return;
    }

    if (action === "ACCEPT" && actionableListingIds.length === 0) {
      setError(t("host_promo_err_select_prop", "Please select at least one property to authorize in this campaign."));
      setSubmittingId(null);
      return;
    }

    const declineListingIds =
      action === "DECLINE" && invitation.authorizationStatus === "PARTIALLY_ACCEPTED"
        ? invitation.pendingListingIds
        : [];

    try {
      const res = await fetch(`/api/v1/host/campaign-invitations/${invitation.campaignId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          listingIds: action === "ACCEPT" ? actionableListingIds : declineListingIds,
          termsAcknowledged: action === "ACCEPT" ? termsAcknowledged : false,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || t("host_promo_err_respond", "Failed to update campaign participation."));
      }

      setActionSuccess(
        action === "ACCEPT"
          ? actionableListingIds.length === 1
            ? t("host_promo_succ_accepted_single", { count: actionableListingIds.length, heading: invitation.publicHeading }, "Authorized {count} property for \"{heading}\".")
            : t("host_promo_succ_accepted_plural", { count: actionableListingIds.length, heading: invitation.publicHeading }, "Authorized {count} properties for \"{heading}\".")
          : action === "DECLINE"
          ? invitation.authorizationStatus === "PARTIALLY_ACCEPTED"
            ? t("host_promo_succ_declined_partial", { heading: invitation.publicHeading }, "Declined pending properties for \"{heading}\". Existing authorized properties remain active.")
            : t("host_promo_succ_declined", { heading: invitation.publicHeading }, "Declined invitation for \"{heading}\".")
          : t("host_promo_succ_withdrew", { heading: invitation.publicHeading }, "Withdrew participation from \"{heading}\"."),
      );
      setConfirmActionModal(null);

      await fetchInvitations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("host_promo_err_respond_generic", "Failed to update your campaign participation."));
    } finally {
      setSubmittingId(null);
    }
  };

  // Counts derived identically for Summary Cards and Tabs
  const counts = useMemo(() => {
    const available = invitations.filter(isCampaignLiveOrScheduled).length;
    const pending = invitations.filter(isPendingInvitation).length;
    const active = invitations.filter(isActiveParticipation).length;
    const history = invitations.filter(isHistoryItem).length;
    return {
      all: invitations.length,
      available,
      pending,
      active,
      history,
    };
  }, [invitations]);

  const displayedInvitations = useMemo(() => {
    switch (activeTab) {
      case "PENDING":
        return invitations.filter(isPendingInvitation);
      case "ACTIVE":
        return invitations.filter(isActiveParticipation);
      case "HISTORY":
        return invitations.filter(isHistoryItem);
      case "ALL":
      default:
        return invitations;
    }
  }, [activeTab, invitations]);

  const propertiesModalInvitation = useMemo(
    () => invitations.find((i) => i.campaignId === propertiesModalCampaignId) || null,
    [invitations, propertiesModalCampaignId],
  );

  const canEditModalProperties = Boolean(
    propertiesModalInvitation &&
      propertiesModalInvitation.requiresHostAuthorization &&
      isCampaignLiveOrScheduled(propertiesModalInvitation) &&
      (propertiesModalInvitation.authorizationStatus !== "ACCEPTED" ||
        propertiesModalInvitation.pendingCount > 0),
  );

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-zinc-900 sm:text-3xl">
            {t("host_promo_title", "Promotions & Campaigns")}
          </h1>
          <p className="mt-1.5 text-sm font-normal text-zinc-600 sm:text-base">
            {t("host_promo_subtitle", "Discover promotional opportunities and manage your campaign participation.")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchInvitations({ showSpinner: true })}
          disabled={loading}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 sm:self-auto cursor-pointer"
        >
          <span>{loading ? t("host_promo_refreshing", "Refreshing...") : t("host_promo_refresh", "↻ Refresh")}</span>
        </button>
      </header>

      {/* Deep-Link / Unavailable Notice Banner */}
      {deepLinkNotice && (
        <div
          role="status"
          className={`flex items-start justify-between gap-4 rounded-2xl border p-4 text-sm ${
            deepLinkNotice.tone === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-zinc-200 bg-zinc-50 text-zinc-800"
          }`}
        >
          <p className="font-normal leading-relaxed">{deepLinkNotice.message}</p>
          <button
            type="button"
            onClick={() => setDeepLinkNotice(null)}
            className="shrink-0 text-sm font-medium underline hover:opacity-80 cursor-pointer"
          >
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* Feedback Alerts */}
      {actionSuccess && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <span className="font-normal">✓ {actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="shrink-0 text-sm font-medium text-emerald-800 underline cursor-pointer"
          >
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <span className="font-normal">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 text-sm font-medium text-rose-800 underline cursor-pointer"
          >
            {t("common_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <section aria-label={t("host_promo_summary_aria", "Campaign summary")} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs">
          <p className="text-sm font-medium text-zinc-600">{t("host_promo_kpi_available", "Available Campaigns")}</p>
          <p className="mt-2 text-2xl font-medium text-zinc-900 sm:text-3xl">{counts.available}</p>
          <p className="mt-1 text-xs font-normal text-zinc-500">
            {t("host_promo_kpi_available_desc", "Active promotions matching your listings")}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs">
          <p className="text-sm font-medium text-zinc-600">{t("host_promo_kpi_pending", "Pending Invitations")}</p>
          <p className="mt-2 text-2xl font-medium text-amber-700 sm:text-3xl">{counts.pending}</p>
          <p className="mt-1 text-xs font-normal text-zinc-500">
            {t("host_promo_kpi_pending_desc", "Awaiting your review and confirmation")}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs">
          <p className="text-sm font-medium text-zinc-600">{t("host_promo_kpi_active", "Active Participations")}</p>
          <p className="mt-2 text-2xl font-medium text-emerald-700 sm:text-3xl">{counts.active}</p>
          <p className="mt-1 text-xs font-normal text-zinc-500">
            {t("host_promo_kpi_active_desc", "Campaigns currently running on your properties")}
          </p>
        </div>
      </section>

      {/* Tabs Navigation */}
      <div
        role="tablist"
        aria-label={t("host_promo_tabs_aria", "Campaign views")}
        className="flex gap-1 overflow-x-auto border-b border-zinc-200"
      >
        {(
          [
            { id: "ALL" as const, label: t("host_promo_tab_all", "All Campaigns"), count: counts.all },
            { id: "PENDING" as const, label: t("host_promo_kpi_pending", "Pending Invitations"), count: counts.pending },
            { id: "ACTIVE" as const, label: t("host_promo_kpi_active", "Active Participations"), count: counts.active },
            { id: "HISTORY" as const, label: t("host_promo_tab_history", "Participation History"), count: counts.history },
          ] as const
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition cursor-pointer ${
                isSelected
                  ? "border-zinc-900 text-zinc-900"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Campaign List */}
      {loading ? (
        <div className="space-y-5" aria-label={t("host_promo_loading_aria", "Loading campaigns")} role="status">
          {[1, 2].map((n) => (
            <div key={n} className="h-64 w-full animate-pulse rounded-2xl bg-zinc-100" />
          ))}
        </div>
      ) : displayedInvitations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/40 px-6 py-14 text-center">
          <h3 className="text-base font-medium text-zinc-900">
            {activeTab === "PENDING"
              ? t("host_promo_empty_pending_title", "No pending invitations")
              : activeTab === "ACTIVE"
              ? t("host_promo_empty_active_title", "No active campaign participations")
              : activeTab === "HISTORY"
              ? t("host_promo_empty_history_title", "No past campaign history yet")
              : t("host_promo_empty_all_title", "No promotional campaigns available right now")}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm font-normal text-zinc-500">
            {activeTab === "PENDING"
              ? t("host_promo_empty_pending_desc", "You are all caught up on campaign invitations requiring your response.")
              : activeTab === "ACTIVE"
              ? t("host_promo_empty_active_desc", "Join pending invitations or wait for upcoming platform promotions matching your listings.")
              : activeTab === "HISTORY"
              ? t("host_promo_empty_history_desc", "Completed, expired, declined, or withdrawn campaigns will appear here.")
              : t("host_promo_empty_all_desc", "When Homyz launches promotions eligible for your listings, they will appear here.")}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {displayedInvitations.map((inv) => {
            const isLiveOrScheduled = isCampaignLiveOrScheduled(inv);
            const isHomyzFunded = !inv.requiresHostAuthorization || inv.fundingSource === "HOMYZ";
            const isPending = isPendingInvitation(inv);
            const isPartiallyAccepted = inv.authorizationStatus === "PARTIALLY_ACCEPTED";
            const isRenewalRequired = inv.authorizationStatus === "RENEWAL_REQUIRED";
            const isFullyAccepted = inv.authorizationStatus === "ACCEPTED";
            const isEditableSelection =
              isLiveOrScheduled && inv.requiresHostAuthorization && !isFullyAccepted;
            const isSubmitting = submittingId === inv.campaignId;
            const isHighlighted = highlightedCampaignId === inv.campaignId;

            const statusMeta = getCampaignStatusMeta(inv, t);
            const selectedListingIds = selectedListingsMap[inv.campaignId] || [];
            const allListingIds = inv.eligibleProperties.map((p) => p.id);
            const actionableListingIds = isPartiallyAccepted
              ? inv.pendingListingIds
              : allListingIds;
            const selectedActionableIds = isPartiallyAccepted
              ? selectedListingIds.filter((id) => inv.pendingListingIds.includes(id))
              : selectedListingIds;
            const isAllSelected =
              actionableListingIds.length > 0 &&
              actionableListingIds.every((id) => selectedActionableIds.includes(id));
            const termsAcknowledged = Boolean(termsAcknowledgedMap[inv.campaignId]);
            const isFundingExpanded = Boolean(expandedFundingMap[inv.campaignId]);

            const previewProperties = inv.eligibleProperties.slice(0, 3);
            const hasMoreProperties = inv.eligibleProperties.length > 3;

            const fundingLabel =
              inv.fundingSource === "HOMYZ"
                ? t("host_promo_funding_homyz_short", "Homyz-funded")
                : inv.fundingSource === "HOST"
                ? t("host_promo_funding_host_short", "Host-funded")
                : t("host_promo_funding_shared_short", "Shared-funded");

            return (
              <article
                key={inv.campaignId}
                id={`campaign-card-${inv.campaignId}`}
                className={`overflow-hidden rounded-2xl border bg-white transition-all duration-300 ${
                  isHighlighted
                    ? "border-zinc-900 ring-2 ring-zinc-900/20 shadow-md"
                    : "border-zinc-200 shadow-2xs hover:border-zinc-300"
                }`}
              >
                {/* Card Top Overview */}
                <div className="flex flex-col gap-5 border-b border-zinc-100 p-5 sm:p-6 md:flex-row">
                  {/* Cover Image */}
                  <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-zinc-100 md:h-40 md:w-60 md:aspect-auto">
                    {inv.coverImageUrl ? (
                      <img
                        src={inv.coverImageUrl}
                        alt={inv.coverImageAlt || inv.publicHeading}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 text-xs font-medium text-zinc-500">
                        {inv.campaignType === "COUPON"
                          ? t("host_promo_card_coupon_fallback", "Coupon Promotion")
                          : t("host_promo_card_campaign_fallback", "Homyz Campaign")}
                      </div>
                    )}
                  </div>

                  {/* Primary Metadata */}
                  <div className="flex flex-1 flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                          {inv.campaignType === "COUPON"
                            ? t("host_promo_type_coupon_short", "Coupon")
                            : t("host_promo_type_auto_discount", "Auto Discount")}
                        </span>
                        {inv.promotionalLabel && (
                          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                            {inv.promotionalLabel}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2.5 text-lg font-medium text-zinc-900 sm:text-xl">
                        {inv.publicHeading}
                      </h2>
                      {inv.subtitle && (
                        <p className="mt-1 line-clamp-2 text-sm font-normal text-zinc-600">
                          {inv.subtitle}
                        </p>
                      )}
                    </div>

                    {/* Key Campaign Facts */}
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 border-t border-zinc-100 pt-3 sm:grid-cols-4">
                      <div>
                        <span className="block text-xs font-normal text-zinc-500">{t("host_promo_fact_discount", "Discount")}</span>
                        <span className="text-sm font-medium text-zinc-900">{inv.discountSummary}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-normal text-zinc-500">{t("host_promo_fact_funding", "Funding")}</span>
                        <span className="text-sm font-medium text-zinc-900">{fundingLabel}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-normal text-zinc-500">{t("host_promo_fact_properties", "Properties")}</span>
                        <span className="text-sm font-medium text-zinc-900">
                          {inv.eligibleProperties.length}{" "}
                          {inv.eligibleProperties.length === 1
                            ? t("host_listings_count_single", "listing")
                            : t("host_listings_count_multiple", "listings")}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-normal text-zinc-500">{t("host_promo_fact_validity", "Validity")}</span>
                        <span className="text-sm font-medium text-zinc-900">
                          {formatCampaignDateRange(inv.startAt, inv.endAt, t)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Funding & Earnings Summary */}
                <div className="border-b border-zinc-100 bg-zinc-50/50 px-5 py-4 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    {isHomyzFunded ? (
                      <p className="text-sm font-medium text-emerald-800">
                        {t("host_promo_homyz_funded_protected", "100% funded by Homyz. Your contractual earnings are protected.")}
                      </p>
                    ) : inv.fundingSource === "HOST" ? (
                      <div className="text-sm font-normal text-zinc-700">
                        <span className="font-medium text-zinc-900">
                          {t("host_promo_guest_discount_label", { summary: inv.discountSummary }, "Guest discount: {summary}")}
                        </span>{" "}
                        · {t("host_promo_funded_by_you", "Funded 100% by you")}
                        {inv.financialConditions.minStayNights
                          ? ` · ${t("host_promo_min_nights_pill", { nights: inv.financialConditions.minStayNights }, "Min. {nights} nights")}`
                          : ""}
                      </div>
                    ) : (
                      <div className="text-sm font-normal text-zinc-700">
                        <span className="font-medium text-zinc-900">
                          {t("host_promo_guest_discount_label", { summary: inv.discountSummary }, "Guest discount: {summary}")}
                        </span>{" "}
                        · {t("host_promo_shared_split_line", { platform: inv.platformSharePercent, host: inv.hostSharePercent }, "{platform}% Homyz · {host}% Host · Sample base:")}{" "}
                        <span className="font-medium text-zinc-900">
                          {inv.earningsPreview.currency}{" "}
                          {inv.earningsPreview.estimatedNetAccommodationBase.toLocaleString()}
                        </span>{" "}
                        {t("host_promo_on_amount", { currency: inv.earningsPreview.currency, amount: inv.earningsPreview.sampleBookingAmount.toLocaleString() }, "on {currency} {amount}")}
                      </div>
                    )}

                    <button
                      type="button"
                      aria-expanded={isFundingExpanded}
                      onClick={() =>
                        setExpandedFundingMap((prev) => ({
                          ...prev,
                          [inv.campaignId]: !prev[inv.campaignId],
                        }))
                      }
                      className="self-start shrink-0 text-sm font-medium text-zinc-800 underline hover:text-zinc-600 sm:self-auto cursor-pointer"
                    >
                      {isFundingExpanded
                        ? t("host_promo_hide_funding", "Hide Funding Details")
                        : t("host_promo_view_funding", "View Funding Details")}
                    </button>
                  </div>

                  {isFundingExpanded && (
                    <div className="mt-4 grid grid-cols-1 gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:grid-cols-2">
                      <div className="space-y-2 text-sm font-normal text-zinc-700">
                        <h3 className="text-sm font-medium text-zinc-900">
                          {t("host_promo_est_earnings_impact", "Estimated Earnings Impact")}
                        </h3>
                        {isHomyzFunded ? (
                          <p className="text-sm font-normal leading-relaxed text-zinc-600">
                            {t(
                              "host_promo_homyz_covers_full",
                              {
                                currency: inv.earningsPreview.currency,
                                sample: inv.earningsPreview.sampleBookingAmount.toLocaleString(),
                                discount: inv.earningsPreview.totalDiscountAmount.toLocaleString(),
                              },
                              "On a {currency} {sample} booking, Homyz covers the full {currency} {discount} discount. Your accommodation base remains {currency} {sample}.",
                            )}
                          </p>
                        ) : (
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-zinc-600">{t("host_promo_sample_stay", "Sample accommodation stay")}</span>
                              <span className="font-medium text-zinc-900">
                                {inv.earningsPreview.currency}{" "}
                                {inv.earningsPreview.sampleBookingAmount.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-zinc-600">
                                {t("host_promo_homyz_share", { pct: inv.platformSharePercent }, "Homyz share ({pct}%)")}
                              </span>
                              <span className="font-medium text-emerald-700">
                                {inv.earningsPreview.currency}{" "}
                                {inv.earningsPreview.homyzContributionAmount.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-zinc-600">
                                {t("host_promo_host_share", { pct: inv.hostSharePercent }, "Host share ({pct}%)")}
                              </span>
                              <span className="font-medium text-zinc-900">
                                {inv.earningsPreview.currency}{" "}
                                {inv.earningsPreview.hostContributionAmount.toLocaleString()}
                              </span>
                            </div>
                            <div className="flex justify-between border-t border-zinc-100 pt-1.5">
                              <span className="font-medium text-zinc-900">
                                {t("host_promo_est_base_lower", "Estimated accommodation base")}
                              </span>
                              <span className="font-medium text-zinc-900">
                                {inv.earningsPreview.currency}{" "}
                                {inv.earningsPreview.estimatedNetAccommodationBase.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 text-sm font-normal text-zinc-700">
                        <h3 className="text-sm font-medium text-zinc-900">{t("host_promo_conditions_title", "Campaign Conditions")}</h3>
                        <ul className="space-y-1 text-sm text-zinc-600">
                          <li>
                            • {t("host_promo_cond_min_stay", "Minimum stay:")}{" "}
                            {inv.financialConditions.minStayNights
                              ? t("host_insights_stats_nights_val", { count: inv.financialConditions.minStayNights }, "{count} nights")
                              : t("host_promo_cond_no_min_stay", "No minimum stay")}
                          </li>
                          <li>
                            • {t("host_promo_cond_min_booking", "Minimum booking:")}{" "}
                            {inv.financialConditions.minBookingAmount
                              ? `${inv.financialConditions.currency} ${inv.financialConditions.minBookingAmount.toLocaleString()}`
                              : t("host_promo_cond_no_min_amount", "No minimum amount")}
                          </li>
                          {inv.financialConditions.maxDiscountPerBooking && (
                            <li>
                              • {t("host_promo_cond_max_cap", "Maximum discount cap:")} {inv.financialConditions.currency}{" "}
                              {inv.financialConditions.maxDiscountPerBooking.toLocaleString()}
                            </li>
                          )}
                          <li>
                            • {t("host_promo_cond_stacking", "Discount stacking:")}{" "}
                            {inv.financialConditions.allowHostDiscountCombinations
                              ? t("host_promo_cond_combines", "Combines with your listing discounts")
                              : t("host_promo_cond_no_combine", "Does not combine with your listing discounts")}
                          </li>
                        </ul>
                      </div>
                    </div>
                  )}
                </div>

                {/* Participating Properties Preview (max 3 shown initially) */}
                <div className="space-y-3 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-zinc-900">
                      {t("host_promo_part_props_heading", "Participating Properties")}{" "}
                      <span className="font-normal text-zinc-500">
                        (
                        {isPartiallyAccepted
                          ? t(
                              "host_promo_partial_counts",
                              {
                                authorized: inv.authorizedCount,
                                pending: inv.pendingCount,
                                selected: selectedActionableIds.length,
                              },
                              "{authorized} authorized · {pending} pending ({selected} selected)",
                            )
                          : isEditableSelection
                          ? t(
                              "host_promo_selected_of_total",
                              { selected: selectedActionableIds.length, total: actionableListingIds.length },
                              "{selected} of {total} selected",
                            )
                          : t("host_promo_applicable_count", { count: inv.eligibleProperties.length }, "{count} applicable")}
                        )
                      </span>
                    </h3>

                    <div className="flex items-center gap-4">
                      {isEditableSelection && actionableListingIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleToggleSelectAll(inv.campaignId, actionableListingIds)}
                          className="text-sm font-medium text-zinc-800 underline hover:text-zinc-600 cursor-pointer"
                        >
                          {isAllSelected
                            ? t("host_promo_deselect_all", "Deselect All")
                            : t("host_promo_select_all_pending", "Select All Pending")}
                        </button>
                      )}
                      {hasMoreProperties && (
                        <button
                          type="button"
                          onClick={() => setPropertiesModalCampaignId(inv.campaignId)}
                          className="text-sm font-medium text-zinc-900 underline hover:text-zinc-700 cursor-pointer"
                        >
                          {t("host_promo_view_all_props", { count: inv.eligibleProperties.length }, "View All {count} Properties")}
                        </button>
                      )}
                    </div>
                  </div>

                  {inv.eligibleProperties.length === 0 ? (
                    <p className="text-sm font-normal text-zinc-500">
                      {t("host_promo_no_active_matched", "No active properties currently matched this campaign.")}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {previewProperties.map((property) => {
                        const isAlreadyAuthorized =
                          isPartiallyAccepted && property.authorizationStatus === "ACCEPTED";
                        const isPropertyEditable = isEditableSelection && !isAlreadyAuthorized;
                        const isSelected = selectedActionableIds.includes(property.id);
                        const propBadge = getPropertyAuthBadge(property.authorizationStatus, t);

                        return (
                          <label
                            key={property.id}
                            className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                              isPropertyEditable ? "cursor-pointer" : ""
                            } ${
                              isAlreadyAuthorized
                                ? "border-emerald-200 bg-emerald-50/30"
                                : isPropertyEditable && isSelected
                                  ? "border-amber-500 bg-amber-50/30"
                                  : "border-zinc-200 bg-white"
                            }`}
                          >
                            {isPropertyEditable && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleListing(inv.campaignId, property.id)}
                                className="size-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 cursor-pointer"
                              />
                            )}
                            {property.photo ? (
                              <img
                                src={property.photo}
                                alt=""
                                className="size-12 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-400">
                                🏠
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-zinc-900">
                                {property.title}
                              </p>
                              <p className="truncate text-xs font-normal text-zinc-500">
                                {[property.city, property.country].filter(Boolean).join(", ") ||
                                  t("host_promo_location_unlisted", "Location unlisted")}
                              </p>
                              <span
                                className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${propBadge.badgeClass}`}
                              >
                                {propBadge.label}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {hasMoreProperties && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setPropertiesModalCampaignId(inv.campaignId)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                      >
                        {t("host_promo_view_all_props", { count: inv.eligibleProperties.length }, "View All {count} Properties")}
                      </button>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="flex flex-col gap-4 border-t border-zinc-100 bg-zinc-50/80 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Terms acknowledgment or clear status */}
                  <div className="flex-1">
                    {!isLiveOrScheduled ? (
                      <p className="text-sm font-normal text-zinc-600">
                        {inv.effectiveStatus === "EXPIRED"
                          ? t("host_promo_ended_msg", "This campaign has ended.")
                          : inv.effectiveStatus === "PAUSED"
                          ? t("host_promo_paused_msg", "This campaign is temporarily paused.")
                          : t("host_promo_inactive_msg", "This campaign is no longer active.")}
                      </p>
                    ) : isHomyzFunded ? (
                      <p className="text-sm font-normal text-emerald-800">
                        {t("host_promo_auto_active_msg", "Active automatically under platform funding — no action needed.")}
                      </p>
                    ) : isEditableSelection ? (
                      <div className="space-y-2">
                        {isRenewalRequired && (
                          <p className="text-xs font-medium text-amber-800">
                            {t("host_promo_renewal_notice", "Campaign financial terms or schedule changed. Review and accept the updated terms to keep your properties participating.")}
                          </p>
                        )}
                        {isPartiallyAccepted && (
                          <p className="text-xs font-medium text-emerald-800">
                            ✓{" "}
                            {t(
                              "host_promo_partial_notice",
                              {
                                authCount: inv.authorizedCount,
                                authPhrase:
                                  inv.authorizedCount === 1
                                    ? t("host_promo_prop_is", "property is")
                                    : t("host_promo_props_are", "properties are"),
                                pendingCount: inv.pendingCount,
                                pendingPhrase:
                                  inv.pendingCount === 1
                                    ? t("host_promo_prop_awaits", "property awaits")
                                    : t("host_promo_props_await", "properties await"),
                              },
                              "{authCount} {authPhrase} already authorized · {pendingCount} newly added {pendingPhrase} approval.",
                            )}
                          </p>
                        )}
                        <label
                          htmlFor={`terms-${inv.campaignId}`}
                          className="flex items-start gap-2.5 text-sm font-normal text-zinc-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            id={`terms-${inv.campaignId}`}
                            checked={termsAcknowledged}
                            onChange={(e) =>
                              setTermsAcknowledgedMap((prev) => ({
                                ...prev,
                                [inv.campaignId]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 size-4 shrink-0 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 cursor-pointer"
                          />
                          <span>
                            {isPartiallyAccepted
                              ? selectedActionableIds.length === 1
                                ? t("host_promo_ack_pending_single", { pct: inv.hostSharePercent, count: selectedActionableIds.length }, "I confirm and authorize the {pct}% host funding contribution for the {count} selected pending property.")
                                : t("host_promo_ack_pending_plural", { pct: inv.hostSharePercent, count: selectedActionableIds.length }, "I confirm and authorize the {pct}% host funding contribution for the {count} selected pending properties.")
                              : selectedActionableIds.length === 1
                              ? t("host_promo_ack_single", { pct: inv.hostSharePercent, count: selectedActionableIds.length }, "I confirm and authorize the {pct}% host funding contribution for the {count} selected property.")
                              : t("host_promo_ack_plural", { pct: inv.hostSharePercent, count: selectedActionableIds.length }, "I confirm and authorize the {pct}% host funding contribution for the {count} selected properties.")}
                          </span>
                        </label>
                      </div>
                    ) : (
                      <p className="text-sm font-normal text-emerald-800">
                        ✓{" "}
                        {inv.authorizedCount === 1
                          ? t("host_promo_authorized_single", { count: inv.authorizedCount }, "Authorized for {count} property.")
                          : t("host_promo_authorized_plural", { count: inv.authorizedCount }, "Authorized for {count} properties.")}
                      </p>
                    )}
                  </div>

                  {/* Right: Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailsModalInvitation(inv)}
                      className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                    >
                      {t("host_promo_btn_view_details", "View Campaign Details")}
                    </button>

                    {isLiveOrScheduled && inv.requiresHostAuthorization && (
                      <>
                        {isPending && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              setConfirmActionModal({ invitation: inv, action: "DECLINE" })
                            }
                            className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
                          >
                            {isPartiallyAccepted
                              ? t("host_promo_btn_decline_pending", "Decline Pending")
                              : isRenewalRequired
                                ? t("host_promo_btn_decline_updated", "Decline Updated Terms")
                                : t("host_promo_btn_decline_inv", "Decline Invitation")}
                          </button>
                        )}

                        {isEditableSelection && (
                          <button
                            type="button"
                            disabled={
                              isSubmitting || !termsAcknowledged || selectedActionableIds.length === 0
                            }
                            onClick={() => void handleRespond(inv, "ACCEPT")}
                            className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                          >
                            {isSubmitting
                              ? t("host_promo_submitting", "Submitting...")
                              : isPartiallyAccepted
                                ? t("host_promo_btn_approve_pending", "Approve Pending Properties")
                                : isRenewalRequired
                                  ? t("host_promo_btn_accept_updated", "Accept Updated Terms")
                                  : t("host_promo_btn_accept_join", "Accept & Join")}
                          </button>
                        )}

                        {inv.authorizedCount > 0 && inv.authorizationStatus !== "WITHDRAWN" && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              setConfirmActionModal({ invitation: inv, action: "WITHDRAW" })
                            }
                            className="rounded-full border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          >
                            {t("host_promo_btn_withdraw", "Withdraw Participation")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <CampaignDetailsModal
        invitation={detailsModalInvitation}
        onClose={() => setDetailsModalInvitation(null)}
        onOpenAllProperties={(inv) => setPropertiesModalCampaignId(inv.campaignId)}
      />

      <AllPropertiesModal
        invitation={propertiesModalInvitation}
        selectedListingIds={
          propertiesModalInvitation
            ? selectedListingsMap[propertiesModalInvitation.campaignId] || []
            : []
        }
        canEditSelection={canEditModalProperties}
        onToggleListing={handleToggleListing}
        onToggleSelectAll={handleToggleSelectAll}
        onClose={() => setPropertiesModalCampaignId(null)}
      />

      <ConfirmCampaignActionModal
        pendingAction={confirmActionModal}
        submitting={Boolean(
          confirmActionModal && submittingId === confirmActionModal.invitation.campaignId,
        )}
        onCancel={() => setConfirmActionModal(null)}
        onConfirm={() => {
          if (confirmActionModal) {
            void handleRespond(confirmActionModal.invitation, confirmActionModal.action);
          }
        }}
      />
    </div>
  );
}
