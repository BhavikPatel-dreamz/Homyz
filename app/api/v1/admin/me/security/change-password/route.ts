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
import { rotateCurrentSessionCookie } from "@/lib/auth/session-cookie";
import { requireApiRole } from "@/lib/permissions/guards";
import { adminChangePasswordSchema } from "@/lib/validation/admin-security";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** POST /api/v1/admin/me/security/change-password — change password & rotate session. */
export const POST = apiHandler(async (req) => {
  assertSameOrigin(req);
  const actor = await requireApiRole(req, [Role.ADMIN]);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw AppError.badRequest("Invalid JSON request body.");
  }

  const input = adminChangePasswordSchema.parse(body);
  const result = await adminSecurityService.changePassword(
    actor.id,
    input,
    actor.sessionId,
    {
      ip: extractRequestIp(req.headers),
      userAgent: extractUserAgent(req.headers),
      location: extractApproxLocation(req.headers),
    },
  );

  const res = ok({ success: true });
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  await rotateCurrentSessionCookie(req, res, {
    sessionId: result.rotatedSessionId,
    tokenVersion: result.tokenVersion,
  });
  return res;
});

