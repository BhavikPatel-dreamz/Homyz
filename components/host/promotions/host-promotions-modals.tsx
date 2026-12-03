"use client";

/* eslint-disable @next/next/no-img-element -- Host property and campaign images may come from configured CDN or user-hosted URLs */

import { useMemo, useState } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import type { HostInvitationSummaryItem } from "@/services/campaign-eligibility.service";
import { useLanguage } from "@/lib/i18n/language-context";

type TranslateFn = ReturnType<typeof useLanguage>["t"];

export function formatCampaignDateRange(
  startAt: string | null,
  endAt: string | null,
  t: TranslateFn,
): string {
  const fmt = (val: string) => {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  if (startAt && endAt) return `${fmt(startAt)} – ${fmt(endAt)}`;
  if (startAt) return t("host_promo_starts_ongoing", { date: fmt(startAt) }, "Starts {date} · Ongoing");
  if (endAt) return t("host_promo_ends_date", { date: fmt(endAt) }, "Ends {date}");
  return t("host_promo_ongoing_campaign", "Ongoing campaign");
}

export function getCampaignStatusMeta(
  inv: HostInvitationSummaryItem,
  t: TranslateFn,
): {
  label: string;
  badgeClass: string;
} {
  if (inv.effectiveStatus === "EXPIRED") {
    return { label: t("host_promo_status_expired", "Expired"), badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200" };
  }
  if (inv.effectiveStatus === "PAUSED") {
    return { label: t("host_promo_status_paused", "Paused"), badgeClass: "bg-amber-50 text-amber-800 border-amber-200" };
  }
  if (inv.effectiveStatus === "UNPUBLISHED") {
    return { label: t("host_promo_status_ended", "Ended"), badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200" };
  }
  if (!inv.requiresHostAuthorization || inv.status === "NOT_REQUIRED") {
    return { label: t("host_promo_status_platform_funded", "Platform-funded"), badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }
  switch (inv.authorizationStatus) {
    case "RENEWAL_REQUIRED":
      return { label: t("host_promo_status_renewal_req", "Renewal Required"), badgeClass: "bg-amber-50 text-amber-800 border-amber-200" };
    case "PARTIALLY_ACCEPTED":
      return { label: t("host_promo_status_partial", "Partially Accepted"), badgeClass: "bg-blue-50 text-blue-800 border-blue-200" };
    case "ACCEPTED":
      return { label: t("host_promo_status_accepted", "Accepted"), badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200" };
    case "DECLINED":
      return { label: t("host_promo_status_declined", "Declined"), badgeClass: "bg-rose-50 text-rose-800 border-rose-200" };
    case "WITHDRAWN":
      return { label: t("host_promo_status_withdrawn", "Withdrawn"), badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200" };
    case "PENDING":
    default:
      return { label: t("host_promo_status_pending_inv", "Pending Invitation"), badgeClass: "bg-amber-50 text-amber-800 border-amber-200" };
  }
}

export function getPropertyAuthBadge(
  authStatus: HostInvitationSummaryItem["eligibleProperties"][number]["authorizationStatus"],
  t: TranslateFn,
): { label: string; badgeClass: string } {
  switch (authStatus) {
    case "ACCEPTED":
      return { label: t("host_promo_prop_authorized", "Authorized"), badgeClass: "bg-emerald-50 text-emerald-800" };
    case "PLATFORM_FUNDED":
      return { label: t("host_promo_prop_included", "Included"), badgeClass: "bg-emerald-50 text-emerald-800" };
    case "DECLINED":
      return { label: t("host_promo_status_declined", "Declined"), badgeClass: "bg-rose-50 text-rose-800" };
    case "WITHDRAWN":
      return { label: t("host_promo_status_withdrawn", "Withdrawn"), badgeClass: "bg-zinc-100 text-zinc-600" };
    case "PENDING":
    default:
      return { label: t("dashboard_status_pending", "Pending"), badgeClass: "bg-amber-50 text-amber-800" };
  }
}

interface CampaignDetailsModalProps {
  invitation: HostInvitationSummaryItem | null;
  onClose: () => void;
  onOpenAllProperties: (inv: HostInvitationSummaryItem) => void;
}

export function CampaignDetailsModal({
  invitation,
  onClose,
  onOpenAllProperties,
}: CampaignDetailsModalProps) {
  const { t } = useLanguage();
  if (!invitation) return null;

  const statusMeta = getCampaignStatusMeta(invitation, t);
  const { earningsPreview, financialConditions } = invitation;

  return (
    <ModalOverlay
      isOpen={Boolean(invitation)}
      onClose={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-details-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-xl"
      >
        {/* Header Image or Banner */}
        <div className="relative h-44 w-full shrink-0 bg-zinc-100">
          {invitation.coverImageUrl ? (
            <img
              src={invitation.coverImageUrl}
              alt={invitation.coverImageAlt || invitation.publicHeading}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200 text-sm font-medium text-zinc-500">
              {t("host_promo_modal_banner_fallback", "Promotional Campaign")}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("host_promo_modal_close_details_aria", "Close campaign details")}
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-white/95 text-sm font-medium text-zinc-800 shadow-sm hover:bg-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
              <span className="inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
                {invitation.campaignType === "COUPON"
                  ? t("host_promo_type_coupon_campaign", "Coupon Campaign")
                  : t("host_promo_type_auto_discount", "Auto Discount")}
              </span>
              {invitation.promotionalLabel && (
                <span className="inline-flex items-center rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
                  {invitation.promotionalLabel}
                </span>
              )}
            </div>

            <h2 id="campaign-details-modal-title" className="mt-3 text-xl font-medium text-zinc-900 sm:text-2xl">
              {invitation.publicHeading}
            </h2>
            {invitation.campaignName && invitation.campaignName !== invitation.publicHeading && (
              <p className="mt-0.5 text-sm font-normal text-zinc-500">{invitation.campaignName}</p>
            )}
            {invitation.subtitle && (
              <p className="mt-2 text-sm font-normal text-zinc-700">{invitation.subtitle}</p>
            )}
            {invitation.description && (
              <p className="mt-3 whitespace-pre-line text-sm font-normal leading-relaxed text-zinc-600">
                {invitation.description}
              </p>
            )}
          </div>

          {/* Key Terms Summary */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-normal text-zinc-500">{t("host_promo_modal_guest_offer", "Guest Offer")}</p>
              <p className="mt-0.5 text-sm font-medium text-zinc-900">{invitation.discountSummary}</p>
            </div>
            <div>
              <p className="text-xs font-normal text-zinc-500">{t("host_promo_modal_campaign_dates", "Campaign Dates")}</p>
              <p className="mt-0.5 text-sm font-medium text-zinc-900">
                {formatCampaignDateRange(invitation.startAt, invitation.endAt, t)}
              </p>
            </div>
            <div>
              <p className="text-xs font-normal text-zinc-500">{t("host_promo_modal_funding_source", "Funding Source")}</p>
              <p className="mt-0.5 text-sm font-medium text-zinc-900">
                {invitation.fundingSource === "HOMYZ"
                  ? t("host_promo_funding_100_homyz", "100% Homyz-funded")
                  : invitation.fundingSource === "HOST"
                  ? t("host_promo_funding_100_host", "100% Host-funded")
                  : t(
                      "host_promo_funding_shared_pct",
                      { platform: invitation.platformSharePercent, host: invitation.hostSharePercent },
                      "Shared ({platform}% Homyz · {host}% Host)",
                    )}
              </p>
            </div>
            <div>
              <p className="text-xs font-normal text-zinc-500">{t("host_promo_modal_eligible_props", "Eligible Properties")}</p>
              <p className="mt-0.5 text-sm font-medium text-zinc-900">
                {invitation.eligibleProperties.length}{" "}
                {invitation.eligibleProperties.length === 1
                  ? t("host_promo_property_singular", "property")
                  : t("host_promo_property_plural", "properties")}
              </p>
            </div>
          </div>

          {/* Financial Conditions & Earnings Preview */}
          <div className="space-y-3 rounded-2xl border border-zinc-200 p-4">
            <h3 className="text-sm font-medium text-zinc-900">{t("host_promo_modal_funding_impact", "Funding & Earnings Impact")}</h3>
            {invitation.fundingSource === "HOMYZ" ? (
              <p className="text-sm font-normal text-emerald-800">
                {t("host_promo_homyz_funded_protected", "100% funded by Homyz. Your contractual earnings are protected.")}
              </p>
            ) : (
              <div className="space-y-2 text-sm font-normal text-zinc-700">
                <div className="flex items-center justify-between">
                  <span>{t("host_promo_modal_sample_subtotal", "Sample Accommodation Subtotal")}</span>
                  <span className="font-medium text-zinc-900">
                    {earningsPreview.currency} {earningsPreview.sampleBookingAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{t("host_promo_modal_total_discount", { summary: invitation.discountSummary }, "Total Guest Discount ({summary})")}</span>
                  <span className="font-medium text-zinc-900">
                    −{earningsPreview.currency} {earningsPreview.totalDiscountAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{t("host_promo_modal_homyz_contrib", { pct: invitation.platformSharePercent }, "Homyz Contribution ({pct}%)")}</span>
                  <span className="font-medium text-emerald-700">
                    {earningsPreview.currency} {earningsPreview.homyzContributionAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{t("host_promo_modal_your_contrib", { pct: invitation.hostSharePercent }, "Your Contribution ({pct}%)")}</span>
                  <span className="font-medium text-zinc-900">
                    {earningsPreview.currency} {earningsPreview.hostContributionAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-200 pt-2">
                  <span className="font-medium text-zinc-900">{t("host_promo_modal_est_base", "Estimated Accommodation Base")}</span>
                  <span className="font-medium text-zinc-900">
                    {earningsPreview.currency} {earningsPreview.estimatedNetAccommodationBase.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {financialConditions.minStayNights && (
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-normal text-zinc-700">
                  {t("host_promo_min_nights_pill", { nights: financialConditions.minStayNights }, "Min. {nights} nights")}
                </span>
              )}
              {financialConditions.minBookingAmount && (
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-normal text-zinc-700">
                  {t("host_promo_min_booking_pill", { currency: financialConditions.currency, amount: financialConditions.minBookingAmount.toLocaleString() }, "Min. booking {currency} {amount}")}
                </span>
              )}
              {financialConditions.maxDiscountPerBooking && (
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-normal text-zinc-700">
                  {t("host_promo_max_discount_pill", { currency: financialConditions.currency, amount: financialConditions.maxDiscountPerBooking.toLocaleString() }, "Max discount {currency} {amount}")}
                </span>
              )}
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-normal text-zinc-700">
                {financialConditions.allowHostDiscountCombinations
                  ? t("host_promo_can_combine", "Can combine with your listing discounts")
                  : t("host_promo_no_stack", "Does not stack with your listing discounts")}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-6 py-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAllProperties(invitation);
            }}
            className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer"
          >
            {t("host_promo_view_all_props", { count: invitation.eligibleProperties.length }, "View All {count} Properties")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 cursor-pointer"
          >
            {t("host_close", "Close")}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

interface AllPropertiesModalProps {
  invitation: HostInvitationSummaryItem | null;
  selectedListingIds: string[];
  canEditSelection: boolean;
  onToggleListing: (campaignId: string, listingId: string) => void;
  onToggleSelectAll: (campaignId: string, allIds: string[]) => void;
  onClose: () => void;
}

export function AllPropertiesModal({
  invitation,
  selectedListingIds,
  canEditSelection,
  onToggleListing,
  onToggleSelectAll,
  onClose,
}: AllPropertiesModalProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");

  const filteredProperties = useMemo(() => {
    if (!invitation) return [];
    const q = search.trim().toLowerCase();
    if (!q) return invitation.eligibleProperties;
    return invitation.eligibleProperties.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.city || "").toLowerCase().includes(q) ||
        (p.country || "").toLowerCase().includes(q),
    );
  }, [invitation, search]);

  if (!invitation) return null;

  const allIds =
    invitation.authorizationStatus === "PARTIALLY_ACCEPTED"
      ? invitation.pendingListingIds
      : invitation.eligibleProperties.map((p) => p.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selectedListingIds.includes(id));

  return (
    <ModalOverlay
      isOpen={Boolean(invitation)}
      onClose={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="all-properties-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-5">
          <div>
            <h2 id="all-properties-modal-title" className="text-lg font-medium text-zinc-900">
              {t("host_promo_modal_part_props", { count: invitation.eligibleProperties.length }, "Participating Properties ({count})")}
            </h2>
            <p className="mt-0.5 text-sm font-normal text-zinc-500">{invitation.publicHeading}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("host_promo_modal_close_props_aria", "Close properties modal")}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-zinc-100 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("host_promo_modal_search_props_ph", "Search your properties by name or city...")}
            className="w-full rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-normal text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-hidden sm:max-w-xs"
          />
          {canEditSelection && (
            <button
              type="button"
              onClick={() => onToggleSelectAll(invitation.campaignId, allIds)}
              className="self-start text-sm font-medium text-zinc-900 underline hover:text-zinc-700 sm:self-auto cursor-pointer"
            >
              {allSelected
                ? t("host_promo_deselect_all", "Deselect All")
                : t("host_promo_select_all_props", "Select All Properties")}
            </button>
          )}
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-6">
          {filteredProperties.length === 0 ? (
            <p className="py-8 text-center text-sm font-normal text-zinc-500">
              {t("host_promo_modal_no_match", "No properties match your search.")}
            </p>
          ) : (
            filteredProperties.map((property) => {
              const isAlreadyAuthorized =
                invitation.authorizationStatus === "PARTIALLY_ACCEPTED" &&
                property.authorizationStatus === "ACCEPTED";
              const isRowEditable = canEditSelection && !isAlreadyAuthorized;
              const isSelected = isAlreadyAuthorized || selectedListingIds.includes(property.id);
              const propBadge = getPropertyAuthBadge(property.authorizationStatus, t);
              return (
                <label
                  key={property.id}
                  className={`flex items-center gap-3.5 rounded-2xl border p-3.5 transition ${
                    isRowEditable ? "cursor-pointer" : ""
                  } ${
                    isRowEditable && isSelected
                      ? "border-amber-500 bg-amber-50/30"
                      : "border-zinc-200 bg-white hover:border-zinc-300"
                  }`}
                >
                  {isRowEditable && (
                    <input
                      type="checkbox"
                      checked={selectedListingIds.includes(property.id)}
                      onChange={() => onToggleListing(invitation.campaignId, property.id)}
                      className="size-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 cursor-pointer"
                    />
                  )}
                  {property.photo ? (
                    <img
                      src={property.photo}
                      alt=""
                      className="size-12 shrink-0 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                      🏠
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900">{property.title}</p>
                    <p className="text-xs font-normal text-zinc-500">
                      {[property.city, property.country].filter(Boolean).join(", ") || t("host_promo_location_unlisted", "Location unlisted")} ·{" "}
                      {t("host_promo_price_per_night", { currency: invitation.financialConditions.currency, price: property.price.toLocaleString() }, "{currency} {price}/night")}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${propBadge.badgeClass}`}>
                    {propBadge.label}
                  </span>
                </label>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-4">
          <span className="text-sm font-normal text-zinc-600">
            {canEditSelection
              ? t("host_promo_selected_of_total", { selected: selectedListingIds.length, total: invitation.eligibleProperties.length }, "{selected} of {total} selected")
              : `${invitation.eligibleProperties.length} ${invitation.eligibleProperties.length === 1 ? t("host_promo_property_singular", "property") : t("host_promo_property_plural", "properties")}`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 cursor-pointer"
          >
            {t("host_promo_done", "Done")}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

interface ConfirmCampaignActionModalProps {
  pendingAction: {
    invitation: HostInvitationSummaryItem;
    action: "DECLINE" | "WITHDRAW";
  } | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmCampaignActionModal({
  pendingAction,
  submitting,
  onCancel,
  onConfirm,
}: ConfirmCampaignActionModalProps) {
  const { t } = useLanguage();
  if (!pendingAction) return null;

  const isDecline = pendingAction.action === "DECLINE";
  const isPartialDecline =
    isDecline && pendingAction.invitation.authorizationStatus === "PARTIALLY_ACCEPTED";
  const isRenewalDecline =
    isDecline && pendingAction.invitation.authorizationStatus === "RENEWAL_REQUIRED";
  const heading = pendingAction.invitation.publicHeading;
  const title = isPartialDecline
    ? t("host_promo_confirm_decline_pending_title", "Decline Pending Properties?")
    : isRenewalDecline
      ? t("host_promo_confirm_decline_terms_title", "Decline Updated Terms?")
      : isDecline
        ? t("host_promo_confirm_decline_inv_title", "Decline Campaign Invitation?")
        : t("host_promo_confirm_withdraw_title", "Withdraw Participation?");
  const description = isPartialDecline
    ? t(
        "host_promo_confirm_decline_pending_desc",
        { heading },
        "Declining the newly added pending properties keeps your already authorized properties active in \"{heading}\" while excluding the unapproved ones.",
      )
    : isRenewalDecline
      ? t(
          "host_promo_confirm_decline_terms_desc",
          { heading },
          "Declining the updated terms for \"{heading}\" removes your properties from this campaign until terms are accepted.",
        )
      : isDecline
        ? t(
            "host_promo_confirm_decline_inv_desc",
            { heading },
            "Declining \"{heading}\" means your properties will not participate in this promotional offer. You can still review or join later while the campaign remains open.",
          )
        : t(
            "host_promo_confirm_withdraw_desc",
            { heading },
            "Withdrawing from \"{heading}\" will immediately remove your properties from future campaign discounts. Existing confirmed bookings remain unaffected.",
          );

  return (
    <ModalOverlay
      isOpen={Boolean(pendingAction)}
      onClose={submitting ? undefined : onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-campaign-action-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"
      >
        <h2 id="confirm-campaign-action-title" className="text-lg font-medium text-zinc-900">
          {title}
        </h2>
        <p className="mt-2.5 text-sm font-normal leading-relaxed text-zinc-600">{description}</p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
          >
            {t("host_cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="rounded-full bg-rose-600 px-5 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? isDecline
                ? t("host_promo_declining", "Declining...")
                : t("host_promo_withdrawing", "Withdrawing...")
              : isPartialDecline
              ? t("host_promo_btn_decline_pending", "Decline Pending")
              : isRenewalDecline
              ? t("host_promo_btn_decline_terms", "Decline Terms")
              : isDecline
              ? t("host_promo_btn_decline_inv", "Decline Invitation")
              : t("host_promo_btn_withdraw", "Withdraw Participation")}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

