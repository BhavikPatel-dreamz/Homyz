import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NotificationType } from "../generated/prisma/enums";
import {
  isAdminScopedNotification,
  isSafeAdminPath,
  resolveAdminNotificationDestination,
} from "../lib/notifications/admin-destination";
import {
  resolveNotificationDestination,
  resolveNotificationRoute,
} from "../lib/notifications/host-destination";

describe("Admin notification dynamic routing and isolation", () => {
  it("resolves exact /admin/* destinations for all administrative event categories", () => {
    const cases: Array<{
      name: string;
      input: Parameters<typeof resolveAdminNotificationDestination>[0];
      expectedUrl: string;
      expectedCategory: string;
    }> = [
      {
        name: "New booking",
        input: {
          type: NotificationType.BOOKING,
          entityType: "admin_booking",
          entityId: "bk_123",
          title: "New Booking Confirmed: Riyadh Villa",
        },
        expectedUrl: "/admin/bookings/all?search=bk_123&bookingId=bk_123",
        expectedCategory: "BOOKINGS",
      },
      {
        name: "Booking cancellation",
        input: {
          type: NotificationType.BOOKING,
          entityType: "admin_booking_cancelled",
          entityId: "bk_cancel_1",
          title: "Booking Cancelled by Guest",
        },
        expectedUrl: "/admin/bookings/cancellations?search=bk_cancel_1",
        expectedCategory: "BOOKINGS",
      },
      {
        name: "New host registration",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_host_registered",
          entityId: "usr_host_1",
          title: "New Host Application",
        },
        expectedUrl: "/admin/hosts/usr_host_1",
        expectedCategory: "HOSTS",
      },
      {
        name: "Listing approval",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_listing_approval",
          entityId: "lst_55",
          title: "Listing Pending Approval",
        },
        expectedUrl: "/admin/listings/lst_55?section=admin-review",
        expectedCategory: "LISTINGS",
      },
      {
        name: "Saudi license verification",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_license_verification",
          entityId: "lst_sa_9",
          title: "Saudi License Verification Needs Review",
        },
        expectedUrl: "/admin/listings/lst_sa_9?section=regulations",
        expectedCategory: "LISTINGS",
      },
      {
        name: "Reported listing",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_reported_listing",
          entityId: "mod_case_1",
          title: "Reported Listing (MOD-123)",
          metadata: { moderationCaseId: "mod_case_1" },
        },
        expectedUrl: "/admin/moderation/cases/mod_case_1",
        expectedCategory: "MODERATION",
      },
      {
        name: "Review moderation",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_review_moderation",
          title: "Flagged Review requires attention",
        },
        expectedUrl: "/admin/moderation/reviews",
        expectedCategory: "MODERATION",
      },
      {
        name: "Payment issue",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_payment_failed",
          entityId: "pay_77",
          title: "Payment Failed",
        },
        expectedUrl: "/admin/bookings/payments/pay_77",
        expectedCategory: "FINANCE",
      },
      {
        name: "Refund request",
        input: {
          type: NotificationType.BOOKING,
          entityType: "admin_refund_request",
          entityId: "ref_88",
          title: "New Refund Request",
        },
        expectedUrl: "/admin/bookings/refunds/ref_88",
        expectedCategory: "FINANCE",
      },
      {
        name: "Host payout",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_payout_failed",
          entityId: "bk_payout_9",
          title: "Host Payout Failed",
        },
        expectedUrl: "/admin/bookings/payouts?search=bk_payout_9",
        expectedCategory: "FINANCE",
      },
      {
        name: "Support request",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "outbox:GUEST_SUPPORT_CASE_CREATED",
          entityId: "sup_42",
          link: "/admin/support/sup_42",
          metadata: { entityType: "SUPPORT_CASE", entityId: "sup_42" },
        },
        expectedUrl: "/admin/support/sup_42",
        expectedCategory: "SUPPORT_DISPUTES",
      },
      {
        name: "Booking dispute",
        input: {
          type: NotificationType.BOOKING,
          entityType: "dispute-case-created-admin",
          entityId: "disp_19",
          metadata: { disputeId: "disp_19", bookingId: "bk_19", recipientRole: "ADMIN" },
        },
        expectedUrl: "/admin/bookings/disputes/disp_19",
        expectedCategory: "SUPPORT_DISPUTES",
      },
      {
        name: "Campaign event",
        input: {
          type: NotificationType.PROMOTION,
          entityType: "admin_campaign",
          entityId: "cmp_1",
          title: "Campaign Ready for Publish",
        },
        expectedUrl: "/admin/cms/campaigns",
        expectedCategory: "CAMPAIGNS",
      },
      {
        name: "Security alert",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_security_alert",
          title: "Repeated failed logins detected",
        },
        expectedUrl: "/admin/security",
        expectedCategory: "SYSTEM_SECURITY",
      },
      {
        name: "Loyalty & Referral Credits",
        input: {
          type: NotificationType.SYSTEM,
          entityType: "admin_referral_pending",
          title: "Referral credit pending approval",
        },
        expectedUrl: "/admin/referrals",
        expectedCategory: "LOYALTY",
      },
    ];

    for (const tc of cases) {
      const resolved = resolveAdminNotificationDestination(tc.input);
      assert.equal(resolved.targetUrl, tc.expectedUrl, `${tc.name} URL mismatch`);
      assert.equal(resolved.category, tc.expectedCategory, `${tc.name} category mismatch`);
      assert.equal(isSafeAdminPath(resolved.targetUrl), true, `${tc.name} must stay inside /admin/*`);
    }
  });

  it("blocks external URL injection and guest/host redirects in admin mode", () => {
    const evilInputs = [
      { link: "https://evil.com/phish", title: "Alert" },
      { link: "//evil.com/phish", title: "Alert" },
      { link: "javascript:alert(1)", title: "Alert" },
      { link: "/profile/tab/notifications", title: "Old fallback" },
      { link: "/host/today", title: "Host fallback" },
    ];

    for (const input of evilInputs) {
      const resolved = resolveAdminNotificationDestination({
        ...input,
        type: NotificationType.SYSTEM,
        metadata: { recipientRole: "ADMIN" },
      });
      assert.equal(isSafeAdminPath(resolved.targetUrl), true);
      assert.equal(resolved.targetUrl.startsWith("/admin"), true);

      const viaUnified = resolveNotificationDestination(
        { ...input, type: NotificationType.SYSTEM, metadata: { recipientRole: "ADMIN" } },
        { mode: "admin" },
      );
      assert.equal(viaUnified.startsWith("/admin"), true);

      const route = resolveNotificationRoute(
        { ...input, type: NotificationType.SYSTEM, metadata: { recipientRole: "ADMIN" } },
        { currentMode: "admin" },
      );
      assert.equal(route.context, "ADMIN");
      assert.equal(route.targetUrl.startsWith("/admin"), true);
    }
  });

  it("isolates admin inbox from guest and host private notifications", () => {
    assert.equal(
      isAdminScopedNotification({ entityType: "booking", link: "/profile/tab/upcoming", metadata: { role: "guest" } }),
      false,
    );
    assert.equal(
      isAdminScopedNotification({ entityType: "host_booking", link: "/host/bookings/123", metadata: { role: "host" } }),
      false,
    );
    assert.equal(
      isAdminScopedNotification({ entityType: "host_campaign_invitation", link: "/host/promotions" }),
      false,
    );
    assert.equal(
      isAdminScopedNotification({ entityType: "profile_completion", link: "/profile/tab/profile_management/profile_information" }),
      false,
    );
    assert.equal(
      isAdminScopedNotification({ entityType: "admin_booking", link: "/admin/bookings/all", metadata: { recipientRole: "ADMIN" } }),
      true,
    );
    assert.equal(
      isAdminScopedNotification({ entityType: "dispute-case-created-admin", link: "/admin/bookings/disputes/d1" }),
      true,
    );
  });
});

