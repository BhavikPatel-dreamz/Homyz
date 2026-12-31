import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** GET /api/v1/admin/me/security — overview & 2FA status for current admin. */
export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const data = await adminSecurityService.getSecurityOverview(actor.id, actor.email);
  const res = ok(data);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
});

