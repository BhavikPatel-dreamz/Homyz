import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { AppError } from "@/lib/api/errors";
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

/** DELETE /api/v1/admin/me/security/sessions/[sessionId] — revoke one of own sessions. */
export const DELETE = apiHandler(
  async (req, context: { params: Promise<{ sessionId: string }> }) => {
    assertSameOrigin(req);
    const actor = await requireApiRole(req, [Role.ADMIN]);
    const { sessionId } = await context.params;
    const cleanId = sessionId?.trim();
    if (!cleanId) {
      throw AppError.badRequest("Session ID is required.");
    }

    const result = await adminSecurityService.revokeOwnSession(
      actor.id,
      actor.email,
      cleanId,
      {
        ip: extractRequestIp(req.headers),
        userAgent: extractUserAgent(req.headers),
        location: extractApproxLocation(req.headers),
      },
    );

    const res = ok(result);
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  },
);

