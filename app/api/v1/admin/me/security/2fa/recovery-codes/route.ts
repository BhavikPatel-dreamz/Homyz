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
import { adminRegenerateRecoveryCodesSchema } from "@/lib/validation/admin-security";
import { adminSecurityService } from "@/services/admin-security.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** POST /api/v1/admin/me/security/2fa/recovery-codes — regenerate recovery codes with re-auth. */
export const POST = apiHandler(async (req) => {
  assertSameOrigin(req);
  const actor = await requireApiRole(req, [Role.ADMIN]);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw AppError.badRequest("Invalid JSON request body.");
  }

  const input = adminRegenerateRecoveryCodesSchema.parse(body);
  const result = await adminSecurityService.regenerateRecoveryCodes(
    actor.id,
    input,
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

