import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** GET /api/v1/admin/me/security/sessions — list own active web & mobile sessions. */
export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const sessions = await adminSecurityService.listActiveSessions(actor.id, actor.sessionId);
  const res = ok(sessions);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
});

