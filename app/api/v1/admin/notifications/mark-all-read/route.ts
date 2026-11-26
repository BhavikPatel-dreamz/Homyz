import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { Role } from "@/generated/prisma/enums";
import { notificationService } from "@/services/notification.service";

export const dynamic = "force-dynamic";

export const POST = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const result = await notificationService.markAdminAllAsRead(actor.id);
  return ok(result);
});

