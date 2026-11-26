import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { Role } from "@/generated/prisma/enums";
import { notificationService } from "@/services/notification.service";

export const dynamic = "force-dynamic";

export const PATCH = apiHandler(async (req, { params }) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const { id } = await params;

  let markAs = true;
  try {
    const body = await req.json();
    if (typeof body?.isRead === "boolean") {
      markAs = body.isRead;
    }
  } catch {
    // default to marking read
  }

  const notification = markAs
    ? await notificationService.markAsRead(actor.id, id)
    : await notificationService.markAsUnread(actor.id, id);

  const unreadCount = await notificationService.getAdminInboxUnreadCount(actor.id);

  return ok({ notification, unreadCount });
});

