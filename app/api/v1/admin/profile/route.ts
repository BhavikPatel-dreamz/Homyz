import type { NextRequest } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { AppError } from "@/lib/api/errors";
import { requireApiRole } from "@/lib/permissions/guards";
import { updateAdminProfileSchema } from "@/lib/validation/admin-profile";
import { adminProfileService } from "@/services/admin-profile.service";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function extractAuditMeta(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const userAgent = req.headers.get("user-agent") || null;
  return { ip, userAgent };
}

/** GET /api/v1/admin/profile — authenticated admin's own profile. */
export const GET = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  const profile = await adminProfileService.getSelfProfile(actor.id);
  const response = ok(profile);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});

/** PATCH /api/v1/admin/profile — update authenticated admin's own allowed fields. */
export const PATCH = apiHandler(async (req) => {
  const actor = await requireApiRole(req, [Role.ADMIN]);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw AppError.badRequest("Invalid JSON request body");
  }
  const input = updateAdminProfileSchema.parse(body);
  const updated = await adminProfileService.updateSelfProfile(
    actor.id,
    input,
    extractAuditMeta(req),
  );
  const response = ok(updated);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
});

