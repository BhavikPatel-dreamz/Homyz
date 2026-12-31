import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { loginHistoryQuerySchema } from "@/lib/validation/admin-security";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** GET /api/v1/admin/me/security/login-history — paginated login history for current admin. */
export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const sp = req.nextUrl.searchParams;
  const query = loginHistoryQuerySchema.parse({
    page: sp.get("page") ?? undefined,
    limit: sp.get("limit") ?? undefined,
    status: sp.get("status") ?? undefined,
    startDate: sp.get("startDate") || undefined,
    endDate: sp.get("endDate") || undefined,
  });

  const result = await adminSecurityService.listLoginHistory(
    actor.id,
    actor.email,
    query,
  );
  const res = ok(result);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
});

