import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { Role } from "@/generated/prisma/enums";
import { notificationService } from "@/services/notification.service";
import type { AdminNotificationCategory } from "@/lib/notifications/admin-destination";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const VALID_CATEGORIES = new Set<AdminNotificationCategory>([
  "BOOKINGS",
  "HOSTS",
  "LISTINGS",
  "FINANCE",
  "SUPPORT_DISPUTES",
  "MODERATION",
  "CAMPAIGNS",
  "LOYALTY",
  "SYSTEM_SECURITY",
]);

export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const sp = req.nextUrl.searchParams;

  if (sp.get("countOnly") === "true") {
    const unreadCount = await notificationService.getAdminInboxUnreadCount(actor.id);
    const response = ok({ unreadCount });
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const rawStatus = sp.get("status");
  const status = rawStatus === "unread" || rawStatus === "read" ? rawStatus : "all";
  const rawCategory = sp.get("category");
  const category =
    rawCategory && VALID_CATEGORIES.has(rawCategory as AdminNotificationCategory)
      ? (rawCategory as AdminNotificationCategory)
      : "ALL";

  const result = await notificationService.listForAdminInbox(actor.id, {
    status,
    category,
    search: sp.get("search") || undefined,
    page: Number(sp.get("page") || 1),
    limit: Number(sp.get("limit") || 20),
  });

  const response = ok(result);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});

