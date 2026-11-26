import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/permissions/guards";
import { notificationService } from "@/services/notification.service";
import { NotificationType, Role } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const GET = apiHandler(async (req) => {
  const actor = await requireApiAuth(req);
  const searchParams = req.nextUrl.searchParams;

  const isAdmin = actor.role === Role.ADMIN || Boolean(actor.adminRoleSlug);

  if (searchParams.get("countOnly") === "true") {
    const unreadCount = isAdmin
      ? await notificationService.getAdminInboxUnreadCount(actor.id)
      : await notificationService.getUnreadCount(actor.id);
    const response = ok({ unreadCount });
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const rawType = searchParams.get("type");
  const type =
    rawType && Object.values(NotificationType).includes(rawType as NotificationType)
      ? (rawType as NotificationType)
      : undefined;

  const unreadOnly = searchParams.get("unreadOnly") === "true";
  const skip = searchParams.get("skip") ? parseInt(searchParams.get("skip")!, 10) : undefined;
  const take = searchParams.get("take") ? parseInt(searchParams.get("take")!, 10) : undefined;

  if (isAdmin) {
    const limit = take ?? 20;
    const page = skip !== undefined ? Math.floor(skip / limit) + 1 : 1;
    const result = await notificationService.listForAdminInbox(actor.id, {
      status: unreadOnly ? "unread" : "all",
      page,
      limit,
    });
    const response = ok(result);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const result = await notificationService.listForUser(actor.id, {
    type,
    unreadOnly,
    skip,
    take,
  });

  const response = ok(result);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});
