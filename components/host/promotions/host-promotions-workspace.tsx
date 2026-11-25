"use client";

/* eslint-disable @next/next/no-img-element, react-hooks/set-state-in-effect -- Host promotional thumbnails can be user-hosted URLs and initial data load */

import { useState, useEffect, useCallback } from "react";
import type { HostInvitationSummaryItem } from "@/services/campaign-eligibility.service";

export function HostPromotionsWorkspace() {
  const [invitations, setInvitations] = useState<HostInvitationSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<"INVITATIONS" | "ACTIVE">("INVITATIONS");

  // Selection states per invitation: campaignId -> Set of selected listing IDs
  const [selectedListingsMap, setSelectedListingsMap] = useState<Record<string, string[]>>({});
  // Terms acknowledged map per campaign
  const [termsAcknowledgedMap, setTermsAcknowledgedMap] = useState<Record<string, boolean>>({});
  // Submitting states
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const fetchInvitations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/host/campaign-invitations");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to load campaign invitations");
      }
      const items: HostInvitationSummaryItem[] = data.data || [];
      setInvitations(items);

      // Initialize selected listings maps with already accepted listings or all eligible listings
      const initialMap: Record<string, string[]> = {};
      for (const inv of items) {
        initialMap[inv.campaignId] =
          inv.acceptedListingIds && inv.acceptedListingIds.length > 0
            ? inv.acceptedListingIds
            : inv.eligibleProperties.map((p) => p.id);
      }
      setSelectedListingsMap(initialMap);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred while loading campaign invitations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvitations();
  }, [fetchInvitations]);

  const handleToggleListing = (campaignId: string, listingId: string) => {
    const current = selectedListingsMap[campaignId] || [];
    const next = current.includes(listingId)
      ? current.filter((id) => id !== listingId)
      : [...current, listingId];
    setSelectedListingsMap({ ...selectedListingsMap, [campaignId]: next });
  };

  const handleToggleSelectAll = (campaignId: string, allIds: string[]) => {
    const current = selectedListingsMap[campaignId] || [];
    const allSelected = allIds.every((id) => current.includes(id));
    setSelectedListingsMap({
      ...selectedListingsMap,
      [campaignId]: allSelected ? [] : [...allIds],
    });
  };

  const handleRespond = async (
    invitation: HostInvitationSummaryItem,
    action: "ACCEPT" | "DECLINE" | "WITHDRAW"
  ) => {
    setSubmittingId(invitation.campaignId);
    setError(null);
    setActionSuccess(null);

    const selectedIds = selectedListingsMap[invitation.campaignId] || [];
    const termsAcknowledged = Boolean(termsAcknowledgedMap[invitation.campaignId]);

    if (action === "ACCEPT" && invitation.fundingSource !== "HOMYZ" && !termsAcknowledged) {
      setError("Please acknowledge and authorize your promotional discount contribution before accepting.");
      setSubmittingId(null);
      return;
    }

    if (action === "ACCEPT" && selectedIds.length === 0) {
      setError("Please select at least one property to participate in this campaign.");
      setSubmittingId(null);
      return;
    }

    try {
      const res = await fetch(`/api/v1/host/campaign-invitations/${invitation.campaignId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          listingIds: action === "ACCEPT" ? selectedIds : [],
          termsAcknowledged: action === "ACCEPT" ? termsAcknowledged : false,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to submit response");
      }

      setActionSuccess(
        action === "ACCEPT"
          ? `Participation authorized for ${selectedIds.length} properties in "${invitation.publicHeading}".`
          : action === "DECLINE"
          ? `Declined participation in "${invitation.publicHeading}".`
          : `Withdrew participation from "${invitation.publicHeading}".`
      );

      await fetchInvitations();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to submit your campaign response.");
    } finally {
      setSubmittingId(null);
    }
  };

  const pendingCount = invitations.filter((inv) => inv.status === "PENDING" && inv.fundingSource !== "HOMYZ").length;
  const activeCount = invitations.filter((inv) => inv.status === "ACCEPTED").length;

  const displayedInvitations =
    activeTab === "ACTIVE"
      ? invitations.filter((inv) => inv.status === "ACCEPTED")
      : invitations;

  return (
    <div className="space-y-6">
      {/* Top Banner & Title */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-zinc-900">
            Promotions &amp; Campaign Invitations
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Review platform campaigns, authorize promotional partnerships, and boost listing bookings.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchInvitations}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
        >
          <span>{loading ? "Refreshing..." : "↻ Refresh"}</span>
        </button>
      </div>

      {/* Contractual Guarantee Alert */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            🛡️
          </div>
          <div>
            <h4 className="font-medium text-emerald-950">Homyz Contractual Payout Protection</h4>
            <p className="mt-0.5 text-emerald-800 leading-relaxed">
              Your host earnings are strictly protected. Homyz will never apply or deduct any host-funded promotional discount without your explicit authorization. Platform-funded campaigns are 100% absorbed by Homyz at zero cost to you.
            </p>
          </div>
        </div>
      </div>

      {/* Success / Error Banners */}
      {actionSuccess && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
          <span>✓ {actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess(null)} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-rose-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs">
          <span className="text-xs font-medium text-zinc-500">Available Campaigns</span>
          <span className="mt-1 block text-2xl font-medium text-zinc-900">{invitations.length}</span>
          <p className="mt-1 text-[11px] text-zinc-400">Total campaigns matching your properties</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <span className="text-xs font-medium text-amber-800">Pending Decision</span>
          <span className="mt-1 block text-2xl font-medium text-amber-700">{pendingCount}</span>
          <p className="mt-1 text-[11px] text-amber-700">Invitations requiring your authorization</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs">
          <span className="text-xs font-medium text-emerald-800">Active Participations</span>
          <span className="mt-1 block text-2xl font-medium text-emerald-700">{activeCount}</span>
          <p className="mt-1 text-[11px] text-emerald-700">Campaigns currently featuring your listings</p>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-zinc-200 text-sm">
        <button
          type="button"
          onClick={() => setActiveTab("INVITATIONS")}
          className={`px-4 py-2.5 font-medium border-b-2 transition cursor-pointer ${
            activeTab === "INVITATIONS"
              ? "border-zinc-900 text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-700"
          }`}
        >
          All Campaign Invitations ({invitations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("ACTIVE")}
          className={`px-4 py-2.5 font-medium border-b-2 transition cursor-pointer ${
            activeTab === "ACTIVE"
              ? "border-zinc-900 text-zinc-900"
              : "border-transparent text-zinc-500 hover:text-zinc-700"
          }`}
        >
          Active Participations ({activeCount})
        </button>
      </div>

      {/* Invitation Cards List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-64 w-full animate-pulse rounded-2xl bg-zinc-100" />
          ))}
        </div>
      ) : displayedInvitations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-200 bg-white p-12 text-center space-y-2">
          <div className="text-3xl">🎉</div>
          <h3 className="text-sm font-medium text-zinc-900">
            {activeTab === "ACTIVE" ? "No active campaign participations" : "No campaign invitations at this time"}
          </h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            {activeTab === "ACTIVE"
              ? "You haven't authorized any active campaigns yet. Review your invitations tab to join promotions."
              : "When Homyz launches promotions matching your property location or category, invitations will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {displayedInvitations.map((inv) => {
            const isHomyzFunded = inv.fundingSource === "HOMYZ";
            const isPending = inv.status === "PENDING" && !isHomyzFunded;
            const isAccepted = inv.status === "ACCEPTED" || isHomyzFunded;
            const isSubmitting = submittingId === inv.campaignId;

            const selectedListingIds = selectedListingsMap[inv.campaignId] || [];
            const allListingIds = inv.eligibleProperties.map((p) => p.id);
            const isAllSelected = allListingIds.every((id) => selectedListingIds.includes(id));
            const termsAcknowledged = Boolean(termsAcknowledgedMap[inv.campaignId]);

            return (
              <div
                key={inv.campaignId}
                className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs transition hover:border-zinc-300"
              >
                {/* Campaign Header */}
                <div className="p-6 border-b border-zinc-100">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700">
                          {inv.campaignType === "AUTOMATIC_DISCOUNT"
                            ? "Auto Discount"
                            : inv.campaignType === "COUPON"
                            ? "Coupon Campaign"
                            : "Marketing"}
                        </span>
                        {inv.promotionalLabel && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                            {inv.promotionalLabel}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isAccepted
                              ? "bg-emerald-100 text-emerald-800"
                              : inv.status === "DECLINED"
                              ? "bg-rose-100 text-rose-800"
                              : inv.status === "WITHDRAWN"
                              ? "bg-zinc-100 text-zinc-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isAccepted
                            ? "Accepted & Active"
                            : inv.status === "DECLINED"
                            ? "Declined"
                            : inv.status === "WITHDRAWN"
                            ? "Withdrawn"
                            : "Decision Pending"}
                        </span>
                      </div>
                      <h2 className="text-lg font-medium text-zinc-900">{inv.publicHeading}</h2>
                      <p className="text-xs text-zinc-400 mt-0.5">Campaign Name: {inv.campaignName}</p>
                    </div>

                    <div className="text-left sm:text-right">
                      <div className="text-sm font-medium text-zinc-900">{inv.discountSummary}</div>
                      <div className="text-xs text-zinc-500">
                        {inv.startAt ? new Date(inv.startAt).toLocaleDateString() : "Immediate"}{" "}
                        {inv.endAt ? `→ ${new Date(inv.endAt).toLocaleDateString()}` : "(No end date)"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Financial Terms & Breakdown */}
                <div className="bg-zinc-50/70 p-6 space-y-4 border-b border-zinc-100">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Funding Allocation Card */}
                    <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2">
                      <h4 className="text-xs font-medium text-zinc-900 uppercase tracking-wide">
                        Funding Source &amp; Split
                      </h4>
                      {isHomyzFunded ? (
                        <p className="text-xs text-emerald-700 font-medium">
                          100% Platform Funded by Homyz. Your earnings will not be reduced.
                        </p>
                      ) : inv.fundingSource === "HOST" ? (
                        <p className="text-xs text-zinc-800 font-medium">
                          100% Host Funded. You fund the entire promotional discount.
                        </p>
                      ) : (
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between text-zinc-700">
                            <span>Your Contribution:</span>
                            <span className="font-medium text-zinc-900">{inv.hostSharePercent}%</span>
                          </div>
                          <div className="flex justify-between text-zinc-700">
                            <span>Homyz Contribution:</span>
                            <span className="font-medium text-zinc-900">{inv.platformSharePercent}%</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Transparent Calculation Example */}
                    <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1 text-xs text-zinc-600">
                      <h4 className="font-medium text-zinc-900 uppercase tracking-wide text-[11px]">
                        Calculation Example (1,000 SAR Stay)
                      </h4>
                      {isHomyzFunded ? (
                        <p className="text-[11px] leading-relaxed text-zinc-600">
                          On a 1,000 SAR booking with 10% off (100 SAR discount): Homyz absorbs all 100 SAR. Your booking base remains 1,000 SAR.
                        </p>
                      ) : inv.fundingSource === "HOST" ? (
                        <p className="text-[11px] leading-relaxed text-zinc-600">
                          On a 1,000 SAR booking with 10% off (100 SAR discount): You fund 100 SAR. Net booking revenue: 900 SAR.
                        </p>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-zinc-600">
                          On a 1,000 SAR booking with 10% off (100 SAR discount): Homyz pays {inv.platformSharePercent} SAR, you contribute {inv.hostSharePercent} SAR. Net revenue: {1000 - inv.hostSharePercent} SAR.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Eligible Properties Selection */}
                <div className="p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-medium text-zinc-900 uppercase tracking-wide">
                      Participating Listings ({selectedListingIds.length} of {inv.eligibleProperties.length} selected)
                    </h4>
                    {isPending && (
                      <button
                        type="button"
                        onClick={() => handleToggleSelectAll(inv.campaignId, allListingIds)}
                        className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                      >
                        {isAllSelected ? "Deselect All" : "Select All Properties"}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {inv.eligibleProperties.map((property) => {
                      const isSelected = selectedListingIds.includes(property.id);
                      return (
                        <label
                          key={property.id}
                          className={`flex items-center gap-3 rounded-xl border p-3 transition cursor-pointer ${
                            isSelected
                              ? "border-amber-400 bg-amber-50/40"
                              : "border-zinc-200 bg-white hover:border-zinc-300"
                          }`}
                        >
                          {isPending && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleListing(inv.campaignId, property.id)}
                              className="size-4 rounded border-zinc-300 text-amber-600 focus:ring-amber-500"
                            />
                          )}
                          {property.photo ? (
                            <img
                              src={property.photo}
                              alt=""
                              className="size-11 rounded-lg object-cover shrink-0"
                            />
                          ) : (
                            <div className="size-11 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-400 shrink-0">
                              🏠
                            </div>
                          )}
                          <div className="min-w-0 flex-1 text-xs">
                            <p className="font-medium text-zinc-900 truncate">{property.title}</p>
                            <p className="text-[11px] text-zinc-500">
                              {property.city || "—"}, {property.country || "—"} • {property.price} SAR/night
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="bg-zinc-50 px-6 py-4 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  {isPending ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={`terms-${inv.campaignId}`}
                        checked={termsAcknowledged}
                        onChange={(e) =>
                          setTermsAcknowledgedMap({
                            ...termsAcknowledgedMap,
                            [inv.campaignId]: e.target.checked,
                          })
                        }
                        className="size-4 rounded border-zinc-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                      />
                      <label htmlFor={`terms-${inv.campaignId}`} className="text-xs text-zinc-700 cursor-pointer">
                        I confirm and authorize the {inv.hostSharePercent}% host funding contribution for selected properties.
                      </label>
                    </div>
                  ) : isAccepted ? (
                    <div className="text-xs text-emerald-700 flex items-center gap-1.5">
                      <span>✓</span>
                      <span>Your selected properties are authorized and active in this promotion.</span>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-500">
                      Status: {inv.status === "DECLINED" ? "Declined by you" : "Withdrawn by you"}
                    </div>
                  )}

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleRespond(inv, "DECLINE")}
                          className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting || !termsAcknowledged || selectedListingIds.length === 0}
                          onClick={() => handleRespond(inv, "ACCEPT")}
                          className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                        >
                          {isSubmitting ? "Submitting..." : "Accept Invitation"}
                        </button>
                      </>
                    ) : isAccepted && !isHomyzFunded ? (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleRespond(inv, "WITHDRAW")}
                        className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? "Withdrawing..." : "Withdraw Participation"}
                      </button>
                    ) : !isHomyzFunded ? (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleRespond(inv, "ACCEPT")}
                        className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                      >
                        {isSubmitting ? "Submitting..." : "Re-join Campaign"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

