import { NotificationType } from "@/generated/prisma/enums";
import type { NotificationLike } from "@/lib/notifications/host-destination";

export type AdminNotificationCategory =
  | "BOOKINGS"
  | "HOSTS"
  | "LISTINGS"
  | "FINANCE"
  | "SUPPORT_DISPUTES"
  | "MODERATION"
  | "CAMPAIGNS"
  | "LOYALTY"
  | "SYSTEM_SECURITY";

export interface AdminNotificationResolution {
  targetUrl: string;
  category: AdminNotificationCategory;
  categoryLabel: string;
}

const ADMIN_PRIVATE_USER_ONLY_ENTITY_TYPES = new Set([
  "booking",
  "host_booking",
  "conversation",
  "host_conversation",
  "profile_completion",
  "referral_program",
  "host_campaign_invitation",
  "host_campaign_update",
  "superhost_evaluation",
  "guest_favorite_evaluation",
  "pricing_availability_alert",
  "pricing_observation",
  "comparable_price_change",
]);

function cleanId(val: unknown): string | undefined {
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.length > 0 && trimmed.length <= 128 && !trimmed.includes("/") && !trimmed.includes("\\")) {
      return trimmed;
    }
  }
  return undefined;
}

export function isSafeAdminPath(path: string | null | undefined): path is string {
  if (!path || typeof path !== "string") return false;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/admin")) return false;
  if (
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    trimmed.toLowerCase().includes("javascript:") ||
    trimmed.toLowerCase().includes("data:")
  ) {
    return false;
  }
  return trimmed === "/admin" || trimmed.startsWith("/admin/") || trimmed.startsWith("/admin?");
}

function extractIdFromPath(path: string, regex: RegExp): string | undefined {
  if (!path) return undefined;
  const match = path.match(regex);
  return match?.[1] ? cleanId(decodeURIComponent(match[1])) : undefined;
}

function extractQueryParam(path: string, param: string): string | undefined {
  if (!path || !path.includes("?")) return undefined;
  try {
    const query = path.slice(path.indexOf("?") + 1);
    const val = new URLSearchParams(query).get(param);
    return val ? cleanId(val) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Determines whether a stored notification row belongs in an Admin inbox
 * rather than being a guest or host personal notification on a dual-role account.
 */
export function isAdminScopedNotification(notification: {
  entityType?: string | null;
  link?: string | null;
  metadata?: unknown;
}): boolean {
  const metadata =
    notification.metadata && typeof notification.metadata === "object"
      ? (notification.metadata as Record<string, unknown>)
      : {};
  const role = String(metadata.recipientRole || metadata.role || "").toLowerCase();
  const entityType = String(notification.entityType || "").toLowerCase();
  const link = typeof notification.link === "string" ? notification.link.trim() : "";

  if (role === "guest" || role === "traveller" || role === "host") {
    return false;
  }
  if (ADMIN_PRIVATE_USER_ONLY_ENTITY_TYPES.has(entityType)) {
    return false;
  }
  if (link.startsWith("/host/") || link.startsWith("/profile/") || link.startsWith("/bookings/") || link.startsWith("/messages")) {
    return false;
  }
  if (role === "admin" || entityType.startsWith("admin") || entityType === "dispute-case-created-admin" || link.startsWith("/admin")) {
    return true;
  }
  if (
    entityType.startsWith("moderation-") ||
    entityType.startsWith("outbox:") ||
    entityType.startsWith("dispute-")
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves exact Admin destination route (`/admin/*`), category, and display label
 * from notification type, entityType, entityId, stored link, and metadata.
 */
export function resolveAdminNotificationDestination(
  notification: NotificationLike,
): AdminNotificationResolution {
  const metadata = (notification.metadata as Record<string, unknown>) || {};
  const entityType = String(notification.entityType || "").toLowerCase();
  const rawType = String(notification.type || "").toUpperCase();
  const rawLink = typeof notification.link === "string" ? notification.link.trim() : "";
  const title = String(notification.title || "").toLowerCase();
  const message = String(notification.message || "").toLowerCase();

  const entityId = cleanId(notification.entityId);
  const bookingId =
    cleanId(metadata.bookingId) ||
    extractQueryParam(rawLink, "bookingId") ||
    (entityType.includes("booking") ? entityId : undefined);
  const paymentId =
    cleanId(metadata.paymentId) ||
    extractIdFromPath(rawLink, /\/admin\/bookings\/payments\/([^/?#]+)/) ||
    (entityType.includes("payment") ? entityId : undefined);
  const refundId =
    cleanId(metadata.refundId) ||
    extractIdFromPath(rawLink, /\/admin\/bookings\/refunds\/([^/?#]+)/) ||
    (entityType.includes("refund") ? entityId : undefined);
  const payoutId =
    cleanId(metadata.payoutId) ||
    (entityType.includes("payout") ? entityId : undefined);
  const hostId =
    cleanId(metadata.hostId) ||
    extractIdFromPath(rawLink, /\/admin\/hosts\/([^/?#]+)/) ||
    (entityType.includes("host") ? entityId : undefined);
  const listingId =
    cleanId(metadata.listingId) ||
    extractIdFromPath(rawLink, /\/admin\/listings\/([^/?#]+)/) ||
    ((entityType.includes("listing") && !entityType.includes("report")) ||
    entityType.includes("license")
      ? entityId
      : undefined);
  const disputeId =
    cleanId(metadata.disputeId) ||
    extractIdFromPath(rawLink, /\/admin\/bookings\/disputes\/([^/?#]+)/) ||
    (entityType.startsWith("dispute") ? entityId : undefined);
  const supportCaseId =
    cleanId(metadata.supportCaseId) ||
    cleanId(metadata.caseId) ||
    extractIdFromPath(rawLink, /\/admin\/support\/([^/?#]+)/) ||
    (entityType.includes("support") || String(metadata.entityType || "").toUpperCase() === "SUPPORT_CASE"
      ? entityId
      : undefined);
  const moderationCaseId =
    cleanId(metadata.moderationCaseId) ||
    extractIdFromPath(rawLink, /\/admin\/moderation\/cases\/([^/?#]+)/) ||
    (entityType.startsWith("moderation") ? entityId : undefined);
  const campaignId =
    cleanId(metadata.campaignId) ||
    (entityType.includes("campaign") ? entityId : undefined);
  const campaignName =
    typeof metadata.campaignName === "string" ? metadata.campaignName.trim() : undefined;

  const isLicenseEvent =
    entityType.includes("license") ||
    entityType.includes("regulation") ||
    title.includes("license") ||
    rawLink.includes("section=regulations");

  // 1. Saudi License Verification -> exact listing regulations section
  if (isLicenseEvent) {
    return {
      targetUrl: listingId
        ? `/admin/listings/${encodeURIComponent(listingId)}?section=regulations`
        : "/admin/listings",
      category: "LISTINGS",
      categoryLabel: "License Verification",
    };
  }

  // 2. Reported listings / Review moderation / Moderation cases
  if (
    entityType.includes("reported_listing") ||
    entityType.includes("reported-listing") ||
    title.includes("reported listing")
  ) {
    return {
      targetUrl: moderationCaseId
        ? `/admin/moderation/cases/${encodeURIComponent(moderationCaseId)}`
        : "/admin/moderation/reported-listings",
      category: "MODERATION",
      categoryLabel: "Reported Listing",
    };
  }

  if (
    entityType.includes("review_moderation") ||
    entityType.includes("review-dispute") ||
    (title.includes("review") && (title.includes("report") || title.includes("moderat") || title.includes("flag")))
  ) {
    return {
      targetUrl: moderationCaseId
        ? `/admin/moderation/cases/${encodeURIComponent(moderationCaseId)}`
        : "/admin/moderation/reviews",
      category: "MODERATION",
      categoryLabel: "Review Moderation",
    };
  }

  if (moderationCaseId || entityType.includes("moderation") || rawLink.startsWith("/admin/moderation")) {
    return {
      targetUrl: moderationCaseId
        ? `/admin/moderation/cases/${encodeURIComponent(moderationCaseId)}`
        : isSafeAdminPath(rawLink)
          ? rawLink
          : "/admin/moderation/cases",
      category: "MODERATION",
      categoryLabel: "Moderation",
    };
  }

  // 3. Disputes -> exact dispute detail page
  if (disputeId || entityType.startsWith("dispute") || rawLink.startsWith("/admin/bookings/disputes")) {
    return {
      targetUrl: disputeId
        ? `/admin/bookings/disputes/${encodeURIComponent(disputeId)}`
        : "/admin/bookings/disputes",
      category: "SUPPORT_DISPUTES",
      categoryLabel: "Booking Dispute",
    };
  }

  // 4. Support & Resolution requests -> exact support case page
  if (
    supportCaseId ||
    entityType.includes("support") ||
    entityType.includes("resolution") ||
    rawLink.startsWith("/admin/support")
  ) {
    return {
      targetUrl: supportCaseId
        ? `/admin/support/${encodeURIComponent(supportCaseId)}`
        : "/admin/support",
      category: "SUPPORT_DISPUTES",
      categoryLabel: "Support",
    };
  }

  // 5. Payments, Refunds, Payouts
  if (refundId || entityType.includes("refund") || title.includes("refund") || rawLink.startsWith("/admin/bookings/refunds")) {
    return {
      targetUrl: refundId
        ? `/admin/bookings/refunds/${encodeURIComponent(refundId)}`
        : "/admin/bookings/refunds",
      category: "FINANCE",
      categoryLabel: "Refunds",
    };
  }

  if (paymentId || entityType.includes("payment") || title.includes("payment") || rawLink.startsWith("/admin/bookings/payments")) {
    return {
      targetUrl: paymentId
        ? `/admin/bookings/payments/${encodeURIComponent(paymentId)}`
        : "/admin/bookings/payments",
      category: "FINANCE",
      categoryLabel: "Payments",
    };
  }

  if (payoutId || entityType.includes("payout") || title.includes("payout") || rawLink.startsWith("/admin/bookings/payouts")) {
    const ref = bookingId || payoutId;
    return {
      targetUrl: ref
        ? `/admin/bookings/payouts?search=${encodeURIComponent(ref)}`
        : "/admin/bookings/payouts",
      category: "FINANCE",
      categoryLabel: "Host Payouts",
    };
  }

  // 6. Bookings & Cancellations
  if (
    entityType.includes("cancel") ||
    String(metadata.status || "").toUpperCase() === "CANCELLED" ||
    title.includes("cancel") ||
    rawLink.startsWith("/admin/bookings/cancellations")
  ) {
    return {
      targetUrl: bookingId
        ? `/admin/bookings/cancellations?search=${encodeURIComponent(bookingId)}`
        : "/admin/bookings/cancellations",
      category: "BOOKINGS",
      categoryLabel: "Cancellation",
    };
  }

  if (bookingId || entityType.includes("booking") || rawType === NotificationType.BOOKING || rawLink.startsWith("/admin/bookings")) {
    return {
      targetUrl: bookingId
        ? `/admin/bookings/all?search=${encodeURIComponent(bookingId)}&bookingId=${encodeURIComponent(bookingId)}`
        : isSafeAdminPath(rawLink)
          ? rawLink
          : "/admin/bookings/all",
      category: "BOOKINGS",
      categoryLabel: "Bookings",
    };
  }

  // 7. Hosts & Registrations
  if (
    hostId ||
    entityType.includes("host") ||
    title.includes("host registration") ||
    title.includes("new host") ||
    rawLink.startsWith("/admin/hosts")
  ) {
    return {
      targetUrl: hostId
        ? `/admin/hosts/${encodeURIComponent(hostId)}`
        : isSafeAdminPath(rawLink)
          ? rawLink
          : "/admin/hosts",
      category: "HOSTS",
      categoryLabel: "Hosts",
    };
  }

  // 8. Listings & Approvals
  if (
    listingId ||
    entityType.includes("listing") ||
    title.includes("listing") ||
    rawLink.startsWith("/admin/listings")
  ) {
    const needsReview =
      entityType.includes("approval") ||
      entityType.includes("submit") ||
      title.includes("review") ||
      title.includes("approval") ||
      message.includes("submitted");
    return {
      targetUrl: listingId
        ? needsReview
          ? `/admin/listings/${encodeURIComponent(listingId)}?section=admin-review`
          : `/admin/listings/${encodeURIComponent(listingId)}`
        : "/admin/listings",
      category: "LISTINGS",
      categoryLabel: "Listings",
    };
  }

  // 9. Campaigns & Promotions
  if (
    campaignId ||
    entityType.includes("campaign") ||
    rawType === NotificationType.PROMOTION ||
    rawLink.startsWith("/admin/cms/campaigns")
  ) {
    return {
      targetUrl: "/admin/cms/campaigns",
      category: "CAMPAIGNS",
      categoryLabel: campaignName ? "Campaigns" : "Promotions & Campaigns",
    };
  }

  // 10. Loyalty, Referral Credits & Travel Stamps
  if (entityType.includes("referral") || title.includes("referral") || rawLink.startsWith("/admin/referrals")) {
    return {
      targetUrl: "/admin/referrals",
      category: "LOYALTY",
      categoryLabel: "Referral Credits",
    };
  }

  if (entityType.includes("stamp") || title.includes("travel stamp") || rawLink.startsWith("/admin/travel-stamps")) {
    return {
      targetUrl: "/admin/travel-stamps",
      category: "LOYALTY",
      categoryLabel: "Travel Stamps",
    };
  }

  if (
    entityType.includes("loyalty") ||
    entityType.includes("stayelite") ||
    entityType.includes("achievement") ||
    rawLink.startsWith("/admin/loyalty")
  ) {
    return {
      targetUrl: isSafeAdminPath(rawLink) ? rawLink : "/admin/loyalty",
      category: "LOYALTY",
      categoryLabel: "StayElite Loyalty",
    };
  }

  // 11. Security & Audit Logs
  if (
    entityType.includes("security") ||
    title.includes("security") ||
    title.includes("failed login") ||
    rawLink.startsWith("/admin/security")
  ) {
    return {
      targetUrl: "/admin/security",
      category: "SYSTEM_SECURITY",
      categoryLabel: "Security",
    };
  }

  if (
    entityType.includes("audit") ||
    title.includes("audit") ||
    rawLink.startsWith("/admin/activity-logs")
  ) {
    return {
      targetUrl: "/admin/activity-logs",
      category: "SYSTEM_SECURITY",
      categoryLabel: "Audit Logs",
    };
  }

  // 12. Valid /admin/* stored link or safe admin fallback
  return {
    targetUrl: isSafeAdminPath(rawLink) ? rawLink : "/admin/notifications",
    category: "SYSTEM_SECURITY",
    categoryLabel: "System",
  };
}

