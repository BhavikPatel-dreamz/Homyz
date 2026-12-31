import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { assertSameOrigin } from "@/lib/auth/csrf";
import {
  extractApproxLocation,
  extractRequestIp,
  extractUserAgent,
} from "@/lib/auth/device-info";
import { requireApiRole } from "@/lib/permissions/guards";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** POST /api/v1/admin/me/security/sessions/revoke-others — sign out all other devices. */
export const POST = apiHandler(async (req) => {
  assertSameOrigin(req);
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const result = await adminSecurityService.revokeOtherSessions(
    actor.id,
    actor.email,
    actor.sessionId,
    {
      ip: extractRequestIp(req.headers),
      userAgent: extractUserAgent(req.headers),
      location: extractApproxLocation(req.headers),
    },
  );
  const res = ok(result);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
});

