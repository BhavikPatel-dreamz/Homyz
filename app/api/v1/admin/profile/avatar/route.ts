import type { NextRequest } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok, fail } from "@/lib/api/response";
import { AppError, ErrorCode } from "@/lib/api/errors";
import { requireApiRole } from "@/lib/permissions/guards";
import { checkRateLimitAsync } from "@/lib/services/rate-limit";
import { ADMIN_AVATAR_MAX_BYTES } from "@/lib/validation/admin-profile";
import { adminProfileService } from "@/services/admin-profile.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const UPLOAD_RATE_LIMIT = 20;
const UPLOAD_RATE_WINDOW_SECONDS = 10 * 60;

function extractAuditMeta(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const userAgent = req.headers.get("user-agent") || null;
  return { ip, userAgent };
}

/** POST /api/v1/admin/profile/avatar — upload/replace own profile photo. */
export const POST = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);

  const rateLimit = await checkRateLimitAsync(
    `admin-avatar-upload:${actor.id}`,
    UPLOAD_RATE_LIMIT,
    UPLOAD_RATE_WINDOW_SECONDS,
  );
  if (!rateLimit.allowed) {
    const response = fail(
      {
        code: ErrorCode.RATE_LIMITED,
        message: "Too many profile photo uploads. Please wait and try again.",
      },
      429,
    );
    response.headers.set("Retry-After", String(rateLimit.retryAfter));
    return response;
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    throw AppError.badRequest("Expected multipart form data with a file field.");
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw AppError.badRequest("No profile photo was provided.");
  }

  if (file.size <= 0 || file.size > ADMIN_AVATAR_MAX_BYTES) {
    throw new AppError(ErrorCode.VALIDATION, "Profile photo must be between 1 byte and 5 MB.", 413);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const updated = await adminProfileService.updateSelfAvatar(
    actor.id,
    {
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
      buffer,
    },
    extractAuditMeta(req),
  );

  const response = ok(updated);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});

/** DELETE /api/v1/admin/profile/avatar — remove own profile photo. */
export const DELETE = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const updated = await adminProfileService.removeSelfAvatar(
    actor.id,
    extractAuditMeta(req),
  );
  const response = ok(updated);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});
